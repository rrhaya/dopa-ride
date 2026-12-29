import { EDGE } from './race.js'

// Travel from the centre to one edge fits under a resting thumb.
export function dragRange(width) {
  return Math.min(100, width * 0.19)
}

export function bindTouch(canvas, controls) {
  const body = document.body
  const pad = document.getElementById('steer-pad')
  const jump = document.getElementById('jump-pad')
  let steerId = null,
    jumpId = null,
    lastX = 0,
    goal = 0
  if (matchMedia('(pointer: coarse)').matches) body.classList.add('touch')

  function release(id) {
    if (steerId === id) {
      steerId = null
      pad.classList.remove('pressed')
    }
    if (jumpId === id) {
      jumpId = null
      jump.classList.remove('pressed')
    }
  }

  // Assign roles once. Crossing the midpoint or lifting one finger never swaps them.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || body.dataset.mode !== 'race') return
    e.preventDefault()
    body.classList.add('touch')
    if (e.clientX < innerWidth / 2) {
      if (steerId !== null) return
      steerId = e.pointerId
      lastX = e.clientX
      goal = controls.position()
      pad.classList.add('pressed')
    } else {
      if (jumpId !== null) return
      jumpId = e.pointerId
      jump.classList.add('pressed')
      controls.jump()
    }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== steerId) return
    const dx = e.clientX - lastX
    lastX = e.clientX
    goal = Math.max(-EDGE, Math.min(EDGE, goal + (dx * EDGE) / dragRange(innerWidth)))
    controls.aim(goal)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, (e) => release(e.pointerId))
  }
  return () => {
    for (const id of [steerId, jumpId]) {
      if (id === null) continue
      release(id)
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
  }
}

export function vibrate(event) {
  if (!document.body.classList.contains('touch') || !navigator.vibrate) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (event === 'hit') navigator.vibrate(44)
  if (event === 'perfect' || event === 'ring') navigator.vibrate(event === 'perfect' ? 16 : 9)
}
