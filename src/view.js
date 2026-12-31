import * as THREE from 'three'
import { courses, ringX, HEIGHT, FINISH, RING_RADIUS } from './race.js'
import { sky } from './sky.js'
import { createRush } from './rush.js'
import { makeCity, makeRoad, rails, overpasses } from './world.js'

const vertex = `
  varying vec2 v;
  void main(){
    v=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

function makeRing(sliding = false) {
  const group = new THREE.Group()
  const frame = new THREE.Mesh(
    new THREE.TorusGeometry(RING_RADIUS + 0.14, 0.164, 10, 96),
    new THREE.MeshBasicMaterial({ color: 0x112044 }),
  )
  group.add(frame)
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 6.6),
    new THREE.ShaderMaterial({
      uniforms: { clock: { value: 0 }, sliding: { value: sliding } },
      transparent: true,
      depthWrite: false,
      vertexShader: vertex,
      fragmentShader: `
      varying vec2 v;
      uniform float clock;
      uniform bool sliding;
      void main(){
        vec2 p = (v-.5)*6.6;
        float a = atan(p.y,p.x);
        float r = length(p);
        float d = abs(r-2.062);
        float aa = fwidth(r)*.55;
        float halo = exp(-d*3.5);
        float lit = 1.-smoothstep(.074-aa,.074+aa,d);
        vec3 c = mix(vec3(.0,.83,1.),vec3(.12,1.,.92),halo);
        float opacity = max(.8*halo,lit);
        c += vec3(.75,.3,.28)*(1.-smoothstep(.02,.07,d));
        float shell = abs(r-2.23);
        if (shell<.12 && cos(a*12.)>-.88) {
          c = vec3(.014,.12,.22)+vec3(.02,.27,.32)*abs(sin(a*3.));
          if (shell<.038 || (shell<.083 && cos(12.*a)>.84)) c=vec3(.14,1.,.93);
          opacity=1.;
        }
        if (abs(r-2.41)<.024 && cos(8.*a + clock*3.)>.14) {
          c=vec3(.21,1.,1.); opacity=.98;
        }
        if (abs(r-1.85)<.012) { c=vec3(.2,1.,.94); opacity=.68; }
        float flare=pow(max(0.,cos(a*3.-clock*2.2)),12.)*exp(-d*3.8);
        c+=vec3(.73,.33,.18)*flare;
        opacity+=flare*.58;
        if(sliding){
          float tip = abs(abs(p.x)+abs(p.y)*.78-2.94);
          if (tip<.11 && abs(p.y)<.5) {
            c=vec3(.94,1.,.53); opacity=1.;
          }
          if (abs(r-2.41)<.028) {c=vec3(.88,1.,.26); opacity=1.;}
        }
        gl_FragColor=vec4(c,min(1.,opacity));
      }`,
    }),
  )
  face.position.z = 0.17
  group.add(face)
  return group
}

function makeBlock({ x, w, h }) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.48),
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: `
      varying vec2 v;
      void main() {
        vec2 edge = min(v,1.-v);
        float e=min(edge.x, edge.y);
        float stripe = smoothstep(.47,.53,fract((v.x-v.y*.64)*5.));
        vec3 c = mix(vec3(.21,.016,.105),vec3(.6,.033,.162),stripe);
        c+=vec3(1.,.09,.03)*.63*exp(-e*10.);
        if(e<.033) c=vec3(1.,.21,.13);
        if(e<.011) c=vec3(1.,.83,.59);
        if(edge.y<.109 && edge.x>.06 && edge.y>.079) c=vec3(1.,.59,.31);
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
  mesh.position.set(x, h / 2, 0)
  return mesh
}

function makeFinish() {
  const group = new THREE.Group()
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: `
    varying vec2 v;
    void main(){
      float square=mod(floor(v.x*32.)+floor(v.y*3.),2.);
      gl_FragColor=vec4(mix(vec3(.02,.02,.1),vec3(.86,1.,1.),square),1.);
    }`,
  })
  for (const x of [-8, 8]) {
    const pole = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 7, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    )
    pole.position.set(x, 3.5, 0)
    group.add(pole)
  }
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.5), mat)
  banner.position.y = 6.25
  group.add(banner)
  return group
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(68, 1, 0.055, 450)
  const road = makeRoad(scene)
  const city = makeCity(scene)
  const fence = rails(scene)
  const arches = overpasses(scene)
  const trails = createRush(scene)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const finish = makeFinish()
  const template = makeRing()
  const moving = makeRing(true)
  const layouts = new Map(
    courses.map((course) => {
      const layer = new THREE.Group()
      course.gates.forEach((gate) => {
        const group = new THREE.Group()
        const ring = (gate.travel ? moving : template).clone()
        ring.position.set(gate.x, gate.y, 0)
        group.add(ring, ...gate.blocks.map(makeBlock))
        layer.add(group)
      })
      scene.add(layer)
      return [course, layer]
    }),
  )
  const demo = template.clone()
  const slidingDemo = moving.clone()
  const demoWall = makeBlock({ x: 6.32, w: 3.1, h: 2.7 })
  scene.add(demo, slidingDemo, demoWall, finish)
  let wasMenu,
    previousCourse,
    width,
    height,
    roll = 0,
    bounce = 0,
    airborne = false
  let wasPortraitTouch = false
  function render(r, menu, t, dt) {
    const night = r.course === courses[1]
    const gates = r.course.gates
    // Keep the sky, camera and speed lines aligned in tall race viewports.
    const portraitTouch = innerHeight >= innerWidth && document.body.classList.contains('touch')
    const lift = portraitTouch && !menu ? Math.min(0.085, (1 - innerWidth / innerHeight) * 0.16) : 0
    if (
      r.course !== previousCourse ||
      width !== innerWidth ||
      height !== innerHeight ||
      portraitTouch !== wasPortraitTouch ||
      menu !== wasMenu
    ) {
      width = innerWidth
      height = innerHeight
      wasMenu = menu
      wasPortraitTouch = portraitTouch
      previousCourse = r.course
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(3200000 / (width * height))))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      scene.background?.dispose()
      scene.background = sky(camera.aspect, menu && camera.aspect > 1, night, lift)
    }
    const wide = camera.aspect > 1
    // Keep the horizon above the thumb area. Widen the narrowest phone views
    // enough to see the neighbouring lanes while approaching a gate.
    const extraFov = portraitTouch && !menu ? Math.max(0, (0.65 - camera.aspect) * 42) : 0
    const speed = (r.speed - 32) / 23
    const motion = !menu && !reduced.matches
    const stage = r.combo >= 8 ? 1 : r.combo >= 3 ? 0.5 : 0
    const pulse = motion ? Math.max(0, 1 - (0.85 - r.boost) / 0.47) : 0
    const kick = pulse * Math.min(1, (1 - pulse) * 10)
    const tilt = !motion ? 0 : -0.004 * r.vx
    roll += (tilt - roll) * (1 - Math.exp(-dt * 9))
    if (airborne && r.y === 0 && !menu) bounce = 0.145
    airborne = r.y > 0
    bounce *= Math.exp(-dt * 15)
    const shake = motion ? r.impact * r.impact : 0
    const distance = menu ? 0 : r.z
    camera.position.set(
      menu ? (wide ? -0.68 : 0) : r.x + shake * Math.sin(t * 112),
      menu
        ? 2.82 + 0.045 * Math.sin(t * 0.9)
        : HEIGHT + r.y + shake * Math.cos(t * 120) - bounce + 0.012 * Math.sin(r.z * 1.1),
      0,
    )
    camera.rotation.set(menu ? -0.052 : -0.044 - r.y * 0.052, 0, roll)
    camera.fov =
      (menu ? 64 : 68 + speed * 8 + (motion ? 3 * r.boost + kick * (5 + 2 * stage) : 0)) +
      (wide ? 0 : 12) + extraFov
    camera.setViewOffset(width, height, menu && wide ? -width * 0.106 : 0, height * lift, width, height)
    demo.visible = menu && !night
    demoWall.visible = menu && !portraitTouch
    slidingDemo.visible = menu && night
    demo.position.set(wide ? 0.66 : 0, 2.07, -10.6)
    slidingDemo.position.copy(demo.position)
    if (!reduced.matches) slidingDemo.position.x += 0.38 * Math.sin(t * 1.6) - 0.34
    demoWall.position.z = -13.7
    city.distanceRun.value = road.distanceRun.value = distance
    fence.position.z = distance % 10
    arches.position.z = distance
    trails.distanceRun.value = distance
    trails.intensity.value = motion ? 0.11 + Math.max(0, speed) * 0.41 + stage * 0.24 + kick * 0.54 : 0
    trails.pulse.value = pulse
    trails.gold.value = r.centered ? 1 : 0
    trails.stage.value = stage
    trails.aspect.value = camera.aspect
    trails.horizon.value = 2 * lift - camera.rotation.x / Math.tan((camera.fov * Math.PI) / 360)
    road.stage.value = stage
    road.pulse.value = kick
    road.player.value = r.x
    finish.position.z = distance - FINISH
    finish.visible = !menu && finish.position.z > -180
    layouts.forEach((layer, course) => (layer.visible = !menu && course === r.course))
    layouts.get(r.course).children.forEach((group, i) => {
      const z = gates[i].z - distance
      group.visible = !menu && i >= r.next && z < 162 && z > 0.12
      if (group.visible) {
        group.position.z = -z
        group.children[0].position.x = ringX(gates[i], r.time)
      }
    })
    const next = gates[r.next]
    road.gate.value.set(
      menu ? (night ? slidingDemo : demo).position.x : next ? ringX(next, r.time) : 0,
      menu ? 10.6 : next ? next.z - distance : -50,
    )
    road.boost.value = r.boost
    const blocks = menu ? (portraitTouch ? [] : [{ x: 6.32, w: 3.1 }]) : next?.blocks
    road.wall.value.set(
      blocks?.[0]?.x ?? 90,
      blocks?.[1]?.x ?? 90,
      blocks?.[0]?.w ?? 0,
      menu ? 13.7 : road.gate.value.y,
    )
    template.children[1].material.uniforms.clock.value = reduced.matches ? 0 : menu ? t : r.time
    moving.children[1].material.uniforms.clock.value = template.children[1].material.uniforms.clock.value
    renderer.render(scene, camera)
  }
  return render
}
