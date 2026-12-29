import assert from 'node:assert/strict'
import test from 'node:test'
import {
  courses,
  ringX,
  gates,
  newRace,
  step,
  FINISH,
  STEP,
  EDGE,
  BASE_SPEED,
  TOP_SPEED,
} from '../src/race.js'

function drive({ course = courses[0], offset = 0, jump = true, idle = false, keys = false } = {}) {
  const r = newRace(course)
  while (r.z < FINISH && r.time < 90) {
    const gate = course.gates[r.next]
    const aim = idle ? 0 : (gate ? ringX(gate, r.time) : 0) + offset
    const delta = aim - r.x
    const eta = gate ? (gate.z - r.z) / r.speed : 1
    if (!idle && jump && gate?.y > 3 && eta < 0.4 && !r.y) r.buffer = 0.12
    step(r, keys ? { steer: eta < 0.73 && Math.abs(delta) > 0.6 ? Math.sign(delta) : 0 } : { aim })
    assert.ok(r.speed <= TOP_SPEED && r.speed > 0 && Math.abs(r.x) <= EDGE && r.y >= 0)
  }
  assert.equal(r.z, FINISH)
  return r
}

test('keyboard and mouse can clear every gate in one chain', () => {
  for (const keys of [false, true]) {
    const r = drive({ keys })
    assert.equal(r.hits, 0)
    assert.equal(r.longest, gates.length)
    assert.ok(r.time > 30 && r.time < 40)
  }
})
test('centering pays off, skipping jumps costs speed, idle still finishes', () => {
  const clean = drive(),
    edge = drive({ offset: 0.85 }),
    flat = drive({ jump: false }),
    idle = drive({ idle: true })
  assert.equal(clean.perfect, gates.length)
  assert.equal(edge.perfect, 0)
  assert.equal(edge.rings, gates.length)
  assert.equal(flat.hits, gates.filter((g) => g.y > 3).length)
  assert.ok(
    clean.time + 2 < edge.time && edge.time < flat.time && flat.time < idle.time && idle.time < 60,
  )
  console.log(
    'seconds (center, edge, no jump, idle):',
    ...[clean, edge, flat, idle].map((r) => r.time.toFixed(2)),
  )
})
test('impact breaks the chain and is applied once, then speed recovers', () => {
  const r = { ...newRace(), z: gates[3].z - 0.01, next: 3, combo: 3 }
  step(r, { steer: 0 })
  assert.equal(r.combo, 0)
  assert.ok(r.speed < BASE_SPEED)
  for (let i = 0; i < 1.2 / STEP; i++) step(r, { steer: 0 })
  assert.equal(r.hits, 1)
  assert.equal(r.speed, BASE_SPEED)
})
test('jump input buffers close to landing but cannot double jump', () => {
  const r = { ...newRace(), buffer: 0.12 }
  let jumps = 0
  for (let i = 0; i < 1 / STEP; i++) {
    if (i === 30 || i === 89) r.buffer = 0.12
    step(r, { steer: 0 }, (event) => {
      if (event === 'jump') jumps++
    })
    if (i === 65) assert.equal(jumps, 1)
  }
  assert.equal(jumps, 2)
})
test('finish freezes the timer and score', () => {
  const r = drive(),
    snapshot = { ...r }
  step(r, { steer: 1 })
  assert.deepEqual(r, snapshot)
})

test('Eclipse sliding gates can be tracked with either input and reward following their motion', () => {
  const course = courses[1]
  for (const keys of [false, true]) {
    const r = drive({ course, keys })
    assert.equal(r.hits, 0)
    assert.equal(r.longest, course.gates.length)
  }
  const gate = course.gates[1]
  const r = { ...newRace(course), next: 1, x: gate.x, z: gate.z - 0.01 }
  assert.ok(Math.abs(ringX(gate, r.time) - gate.x) > 1.15)
  step(r, { steer: 0 })
  assert.equal(r.rings, 0)
})
