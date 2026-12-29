import * as THREE from 'three'
import { seeded } from './sky.js'

// Tapered ribbons share one draw call. Distance drives the slipstream, time since
// the last gate drives the one-shot spray. Leave the steering area unobstructed.
export function createRush(scene) {
  const random = seeded(813)
  const seeds = []
  for (let i = 0; i < 268; i++) seeds.push(random(), random(), random(), random())
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4))
  geo.instanceCount = seeds.length / 4
  const uniforms = {
    distanceRun: { value: 0 },
    intensity: { value: 0 },
    stage: { value: 0 },
    pulse: { value: 0 },
    gold: { value: 0 },
    horizon: { value: 0 },
    aspect: { value: 1 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      attribute vec4 seed;
      uniform float distanceRun, intensity, pulse, stage, gold, horizon, aspect;
      varying vec2 local;
      varying vec4 tint;
      void main(){
        local=uv;
        bool burst=gl_InstanceID>=158;
        float angle=seed.x*6.2831853;
        vec2 axis=vec2(cos(angle),sin(angle));
        float phase=fract(seed.y+distanceRun*(.035+.028*seed.z));
        float age=1.-pulse;
        float r=.28+phase*phase*1.17;
        float len=(.07+seed.w*.38)*(.22+intensity)*r;
        float width=.005+seed.z*seed.z*.012;
        float strength=intensity*(.26+.52*seed.z)*smoothstep(.29,.72,r);
        vec3 color=mix(vec3(.05,.75,1.),vec3(.95,.19,1.),step(.69,seed.w)*stage);
        if(burst){
          r=.21+seed.y*.23+age*(.8+seed.w*1.5);
          len=(.024+seed.z*seed.z*.22)*(.6+pulse);
          width=.009+seed.w*.018;
          strength=pulse*(1.-smoothstep(.3,1.,age))*(.75+.45*seed.w);
          color=mix(vec3(.34,1.,1.),vec3(1.,.54+seed.y*.4,.15),gold);
        }
        vec2 normal=vec2(-axis.y,axis.x*aspect);
        vec2 point=axis*(r+uv.x*len)+normal*(uv.y-.5)*width/aspect;
        point.y+=horizon*(1.-min(r,1.));
        gl_Position=vec4(point,0.,1.);
        tint=vec4(color,strength);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying vec4 tint;
      void main(){
        float d=abs(local.y-.5)*2.;
        float fade=smoothstep(0.,.72,local.x)*(1.-smoothstep(.82,1.,local.x));
        float core=1.-smoothstep(.03,.34,d);
        gl_FragColor=vec4(tint.rgb+core*.27,tint.a*fade*(core+.34*(1.-d)));
      }`,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  scene.add(mesh)
  return uniforms
}
