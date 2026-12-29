// Distances in metres, time in seconds. A gate and its hazards share one plane.
export const STEP = 1 / 120
export const EDGE = 7.25
export const FINISH = 1740
export const TOP_SPEED = 55
export const BASE_SPEED = 32
export const RADIUS = 0.9
export const RING_RADIUS = 2.05
export const HEIGHT = 1.55
export const PERFECT = 0.65
export const HURDLE = 1.05

// Left/right positions, then the obstacle type. A low hurdle guards a high ring.
const pattern = [
  [0],
  [-3.9, 'right'],
  [0, 'left'],
  [3.9, 'middle'],
  [2, 'jump'],
  [-2, 'right'],
  [-4, 'middle'],
  [0, 'both'],
  [4, 'left'],
  [4, 'jump'],
  [0, 'right'],
  [-4, 'middle'],
  [-1, 'jump'],
  [3.8, 'middle'],
  [0, 'both'],
  [-4, 'middle'],
  [-4, 'jump'],
  [0, 'left'],
  [4, 'middle'],
  [1, 'jump'],
  [-3.9, 'middle'],
  [0, 'both'],
  [4, 'middle'],
  [4, 'jump'],
  [0, 'right'],
  [-4, 'middle'],
  [0, 'jump'],
  [4, 'middle'],
  [0, 'both'],
]
// Eclipse introduces sliding gates gradually. The third value is travel either side in metres.
const eclipse = [
  [0],
  [2.5, 'left', 1.8],
  [4, 'jump'],
  [0, null, 2.6],
  [-4, 'middle'],
  [-3, 'right', 1.6],
  [0, 'jump'],
  [3.9, 'middle'],
  [2, 'left', 1.9],
  [-2, 'right', 2.2],
  [-4, 'jump'],
  [0, 'both'],
  [3, 'left', 2],
  [4, 'middle'],
  [0, null, 2.9],
  [-3, 'jump'],
  [-4, 'middle'],
  [-2.6, 'right', 2],
  [1.8, 'left', 1.9],
  [4, 'jump'],
  [0, null, 2.6],
  [-4, 'middle'],
  [-2, 'jump'],
  [0, null, 2.9],
  [4, 'middle'],
  [3.2, 'left', 1.8],
  [0, 'jump'],
  [-2, 'right', 2],
  [0, 'both'],
]
const walls = {
  right: [[4.2, 4.5]],
  left: [[-4.2, 4.5]],
  middle: [[0, 3.3]],
  both: [
    [-5.3, 4.9],
    [5.3, 4.9],
  ],
}
function layout(rows) {
  return rows.map(([x, type, travel = 0], i) => ({
    travel,
    x,
    z: 60 + i * 58,
    y: type === 'jump' ? HEIGHT + 2 : HEIGHT,
    blocks:
      type === 'jump'
        ? [{ x, w: 6, h: HURDLE }]
        : (walls[type] || []).map(([x, w]) => ({ x, w, h: 4.6 })),
  }))
}

export const gates = layout(pattern)
export const courses = [
  { name: 'SUNSET', gates, key: 'rift-rush:best:v1' },
  { name: 'ECLIPSE', gates: layout(eclipse), key: 'rift-rush:best:eclipse:v1' },
]

// Use simulation time for the mesh, guide, and collision plane, including after a pause.
export function ringX(gate, time) {
  return gate.travel ? gate.x + gate.travel * Math.sin(1.55 * time + gate.z * 0.12) : gate.x
}

export function newRace(course = courses[0]) {
  return {
    course,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    speed: BASE_SPEED,
    time: 0,
    next: 0,
    hits: 0,
    rings: 0,
    perfect: 0,
    centered: false,
    combo: 0,
    longest: 0,
    boost: 0,
    impact: 0,
    buffer: 0,
  }
}

export function step(r, input, emit = () => {}) {
  if (r.z >= FINISH) return
  const dt = STEP
  const target =
    input.aim == null ? input.steer * 13 : Math.max(-15, Math.min(15, (input.aim - r.x) * 12))
  r.vx += (target - r.vx) * (1 - Math.exp(-dt * (target ? 13 : 17)))
  r.x += dt * r.vx
  if (Math.abs(r.x) > EDGE) {
    r.x = Math.sign(r.x) * EDGE
    r.vx = 0
  }
  if (r.buffer > 0 && r.y === 0) {
    r.vy = 11.2
    r.buffer = 0
    emit('jump')
  }
  r.buffer = Math.max(0, r.buffer - dt)
  r.vy -= 28 * dt
  r.y += dt * r.vy
  if (r.y <= 0) {
    if (r.vy < -5) emit('land')
    r.y = r.vy = 0
  }
  r.boost = Math.max(0, r.boost - dt)
  r.impact = Math.max(0, r.impact - dt)
  if (r.speed < BASE_SPEED) r.speed = Math.min(BASE_SPEED, r.speed + 12 * dt)
  else {
    const drag = 1.4 + (r.speed - BASE_SPEED) * 0.24
    r.speed = Math.max(BASE_SPEED, r.speed - drag * dt)
  }
  r.time += Math.min(dt, (FINISH - r.z) / r.speed)
  r.z = Math.min(FINISH, r.z + r.speed * dt)
  const gate = r.course.gates[r.next]
  if (!gate || r.z < gate.z) return
  r.next++
  const offset = Math.hypot(r.x - ringX(gate, r.time), r.y + HEIGHT - gate.y)
  if (gate.blocks.some((b) => Math.abs(r.x - b.x) < b.w / 2 + RADIUS && r.y < b.h)) {
    r.hits++
    r.combo = r.boost = 0
    r.speed = Math.max(20, r.speed * 0.55)
    r.impact = 0.48
    emit('hit')
  } else if (offset <= RING_RADIUS - RADIUS) {
    r.rings++
    r.combo++
    r.longest = Math.max(r.longest, r.combo)
    const perfect = offset <= PERFECT
    r.centered = perfect
    if (perfect) r.perfect++
    const gain = 4.8 + (perfect ? 2 : 0) + Math.min(1.8, r.combo * 0.15)
    r.speed = Math.min(TOP_SPEED, r.speed + gain)
    r.boost = 0.85
    emit(perfect ? 'perfect' : 'ring')
  } else {
    r.combo = 0
    emit('miss')
  }
}
