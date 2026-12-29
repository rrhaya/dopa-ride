import * as THREE from 'three'
import { seeded } from './sky.js'

const vertex = `
varying vec3 p;
void main() {
  p = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`
const common = `
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float line(float v, float w) {
  float a = max(.0001,fwidth(v)*.55);
  return 1.-smoothstep(w-a,w+a,abs(v));
}
float modDist(float v, float size) {
  return abs(mod(v+size*.5, size)-size*.5);
}
`

export function makeCity(scene) {
  const rand = seeded(451)
  const mat = new THREE.ShaderMaterial({
    uniforms: { distanceRun: { value: 0 } },
    vertexShader: `
      uniform float distanceRun;
      varying vec2 wall;
      varying vec3 attr;
      varying float depth;
      void main() {
        vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
        float d = instanceMatrix[3].z;
        p.z += -d - mod(-d-distanceRun+25.,420.) + 25.;
        depth = -p.z;
        wall = vec2((abs(normal.x)>.5 ? p.z+distanceRun : p.x), p.y);
        wall.y = (position.y-.5)*instanceMatrix[1].y;
        attr = vec3(instanceMatrix[3].x, abs(normal.x), normal.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader:
      common +
      `
      varying vec2 wall;
      varying vec3 attr;
      varying float depth;
      void main(){
        float id = fract(abs(attr.x)*19.7);
        vec3 neon = id < .47 ? vec3(.05,.72,1.) : (id < .84 ? vec3(1.,.075,.58) : vec3(.57,.26,1.));
        float lit = .45*attr.y + id*.4;
        vec3 col = mix(vec3(.022,.025,.104),vec3(.145,.075,.32),lit);
        vec2 pos = wall * vec2(.64+id*.6, .74);
        vec2 cell = floor(pos);
        float n = hash(cell + floor(id*51.));
        float row = hash(vec2(cell.y,id));
        vec2 f = abs(fract(pos)-.5);
        float window = line(f.x,.36)*line(f.y,.22);
        float fade = 1.-smoothstep(90.,250.,depth);
        float b = step(.64,n)*(.24+n*.44)*step(.25,row);
        col += window * b * mix(neon, vec3(.54,.63,1.), n*.72) * fade * .9;
        float top = wall.y+.48;
        col += neon * (line(top,.105)*.86 + .39*exp(-abs(top)*1.8))*step(.38,id);
        if (id > .73) {
          float strip = modDist(wall.x, 6.0);
          col += neon * (line(strip,.108)+.32*exp(-strip*2.)) * .78;
        } else if (id < .2) {
          col += neon * line(modDist(wall.y,5.),.13)*.75;
        }
        float fog = smoothstep(5.,270.,depth);
        vec3 haze = mix(vec3(.35,.13,.59),vec3(.99,.42,.59),smoothstep(95.,330.,depth));
        col = mix(col,haze,fog*.98);
        gl_FragColor=vec4(col,1.);
      }
    `,
  })
  const buildings = []
  for (const sign of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      for (let d = 0; d < 420; ) {
        const x = sign * (17 + row * 18 + rand() * 8)
        const w = 6 + rand() * 10
        const h = (4 + rand() ** 2 * 37) * (0.42 + row * 0.29)
        const length = rand() * 9 + 6
        const z = -d
        buildings.push([x, h, z, w, length])
        if (rand() < 0.55) {
          buildings.push([x + 0.12, h + rand() * 4, z, w * 0.65, length * 0.72])
          buildings.push([x + 0.33, h + rand() * 8 + 4, z, 0.23, 0.23])
        }
        d += length + 1 + rand() * 6
      }
    }
  }
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, buildings.length)
  buildings.forEach(([x, h, z, w, l], i) =>
    city.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h + 50, l).setPosition(x, (h - 50) / 2, z)),
  )
  city.frustumCulled = false
  scene.add(city)
  return mat.uniforms
}

export function makeRoad(scene) {
  const geo = new THREE.PlaneGeometry(16.6, 340)
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, 0, -165)
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      distanceRun: { value: 0 },
      gate: { value: new THREE.Vector2() },
      wall: { value: new THREE.Vector4() },
      boost: { value: 0 },
      stage: { value: 0 },
      pulse: { value: 0 },
      player: { value: 0 },
    },
    vertexShader: vertex,
    fragmentShader:
      common +
      `
    varying vec3 p;
    uniform float distanceRun, boost, stage, pulse, player;
    uniform vec2 gate;
    uniform vec4 wall;
    void main() {
      float d = -p.z;
      float z = d + distanceRun;
      float x = abs(p.x);
      float side = 8.25-x;
      vec3 blue = vec3(.04,.58,1.);
      vec3 pink = vec3(1.,.035,.58);
      vec3 mint = vec3(.03,1.,.91);
      float grain = hash(floor(vec2(p.x*65.,z*61.)));
      float ripple = hash(floor(vec2(p.x*2.,z*26.)));
      float sheen = .72+.16*grain+.18*ripple;
      vec3 col = mix(vec3(.031,.039,.123),vec3(.136,.088,.271),smoothstep(0.,46.,d));
      col += vec3(.17,.07,.21)*exp(-.27*x)*smoothstep(0.,23.,d);
      col += pink*(.26*exp(-side*.64) + .065*exp(-abs(x-4.)*.69));
      col += blue*.31*exp(-abs(x-6.4)*1.44);
      col *= sheen;
      float joint = modDist(z,5.);
      float seam = modDist(x,2.);
      col *= 1.-.48*(line(joint,.034)+line(seam,.024));
      col += vec3(.13,.17,.31)*(line(joint-.07,.015)+line(seam-.05,.012));
      col += vec3(.22,.36,.72) * line(x-2.5,.053)*step(2.,mod(z,6.));
      col += blue * (.86*line(x-6.93,.057)+.37*exp(-abs(x-6.93)*5.));
      col += pink * (line(side-.24,.085)+.4*exp(-side*2.));
      col += vec3(.6,.58,1.)*line(side-.24,.035);
      col += pink*line(side-.71,.22)*step(.56,fract(z*.56+side*.72));
      float gx = abs(p.x-gate.x);
      float gz = gate.y - d;
      float shadow = smoothstep(-2.,1.,gz)*(1.-smoothstep(2.,16.,gz));
      col += mint * shadow * (.54*exp(-gx*.66)+.24*exp(-abs(gx-1.8)*2.))*sheen;
      float arrow = modDist(gz-gx*.63,2.75);
      col += mint * line(arrow,.33)*line(gx,1.12)*step(2.,gz)*step(gz,11.);
      float wx = min(abs(p.x-wall.x),abs(p.x-wall.y));
      float wz = wall.w - d;
      float redGlow = exp(-max(0.,wx-wall.z*.45)*1.9)*exp(-abs(wz)*.25);
      col += vec3(.75,.037,.062)*redGlow*sheen*sheen;
      vec3 light = mix(mint,vec3(.78,.25,1.),stage);
      col += light * (boost*.55 + stage*.25) * exp(-side*.45);
      float dx=abs(p.x-player);
      float lane=abs(dx-1.62);
      float wave=abs(d+dx*.72-1.-(1.-pulse)*37.);
      col += light*pulse*sheen*(.52*exp(-wave*.52)+.45*exp(-lane*2.6));
      col += (light+vec3(.27))*pulse*line(lane,.045)*(1.-smoothstep(2.,22.,d));
      gl_FragColor=vec4(mix(col,vec3(.99,.45,.65),smoothstep(55.,300.,d)),1.);
    }`,
  })
  scene.add(new THREE.Mesh(geo, mat))
  return mat.uniforms
}

// Instancing keeps the number of draw calls independent of rail length.
export function rails(scene) {
  const boxes = []
  for (const s of [-1, 1]) {
    const add = (x, y, z, w, h, l, c) => boxes.push([s * x, y, z, w, h, l, c])
    add(8.34, 0.26, -156, 0.36, 0.62, 340, '#100d2e')
    add(8.13, 0.38, -156, 0.08, 0.086, 340, '#ff2391')
    add(8.13, 0.43, -156, 0.08, 0.025, 340, '#ffd9ff')
    add(8.32, 1, -156, 0.23, 0.12, 340, '#4e41b6')
    add(8.23, 1.04, -156, 0.08, 0.052, 340, '#37dfff')
    for (let i = 0; i < 32; i++) {
      const z = -i * 10
      add(8.37, 0.68, z, 0.45, 1.43, 0.38, '#110d34')
      add(8.11, 0.78, z, 0.06, 1.04, 0.18, '#868dff')
      add(8.08, 0.41, z, 0.07, 0.12, 4.9, '#fff4fa')
      add(8.08, 0.57, z, 0.07, 0.09, 4.9, '#ff2988')
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    boxes.length,
  )
  boxes.forEach(([x, y, z, w, h, d, color], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
    mesh.setColorAt(i, new THREE.Color(color))
  })
  scene.add(mesh)
  return mesh
}

// Two stretches of overhead beams provide close reference points at high speed.
export function overpasses(scene) {
  const boxes = []
  const add = (...args) => boxes.push(args)
  for (const start of [398, 1118]) {
    for (let z = start; z < start + 224; z += 14) {
      const neon = start === 398 ? '#ff53d8' : '#25efff'
      add(0, 8.5, -z, 19, 1, 3, '#181035')
      add(0, 8.35, -z + 1.52, 18, 0.1, 0.1, neon)
      add(0, 7.98, -z, 14, 0.06, 0.42, neon)
      for (const s of [-1, 1]) {
        add(s * 8.96, 4, -z, 1, 9, 2.7, '#171130')
        add(s * 8.43, 4, -z, 0.1, 7, 0.28, neon)
        add(s * 6.6, 8.5, -z + 1.51, 3, 0.56, 0.05, '#55399c')
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    boxes.length,
  )
  boxes.forEach(([x, y, z, w, h, d, c], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
    mesh.setColorAt(i, new THREE.Color(c))
  })
  scene.add(mesh)
  return mesh
}
