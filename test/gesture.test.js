import assert from 'node:assert/strict'
import test from 'node:test'
import { trackStroke } from '../src/touch.js'

test('taps and sideways slides with vertical drift never jump, including reversals', () => {
  const move = trackStroke(90, 500)
  assert.deepEqual(move(90, 500, 0), { dx: 0, jump: false })
  assert.deepEqual(move(160, 470, 30), { dx: 70, jump: false })
  assert.deepEqual(move(90, 450, 60), { dx: -70, jump: false })
  assert.deepEqual(move(50, 425, 90), { dx: -40, jump: false })
})

test('22px rise and 0.65 slope are inclusive on both diagonals', () => {
  for (const sign of [-1, 1]) {
    assert.equal(trackStroke(0, 0)(sign * 40, -25, 0).jump, false)
    assert.equal(trackStroke(0, 0)(sign * 40, -26, 0).jump, true)
  }
  const move = trackStroke(0, 0)
  assert.equal(move(0, -21, 10).jump, false)
  assert.equal(move(0, -22, 20).jump, true)
})

test('a recent flick after steering jumps once and keeps steering until the thumb resets', () => {
  const move = trackStroke(0, 200)
  assert.equal(move(100, 200, 0).jump, false)
  assert.deepEqual(move(80, 176, 20), { dx: -20, jump: true })
  assert.deepEqual(move(40, 135, 40), { dx: -40, jump: false })
  assert.equal(move(40, 148, 50).jump, false)
  assert.equal(move(40, 110, 60).jump, false)
  assert.equal(move(40, 124, 70).jump, false)
  assert.equal(move(40, 102, 90).jump, true)
  assert.equal(move(40, 80, 251).jump, true)
})

test('160ms window excludes slow drift and allows a flick after a long hold', () => {
  const move = trackStroke(10, 300)
  assert.equal(move(10, 290, 0).jump, false)
  assert.equal(move(10, 278, 160).jump, true)
  const slow = trackStroke(10, 300)
  assert.equal(slow(10, 290, 0).jump, false)
  assert.equal(slow(10, 278, 161).jump, false)
  assert.equal(slow(10, 266, 310).jump, true)
  const drift = trackStroke(10, 300)
  for (let i = 0; i < 12; i++) assert.equal(drift(10, 300 - i * 11, i * 110).jump, false)
  assert.equal(drift(10, 150, 3000).jump, true)
})
