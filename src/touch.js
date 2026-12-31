import { EDGE } from './race.js'

// Travel from the centre to one edge fits under a resting thumb.
export function dragRange(width) {
  return Math.min(100, width * 0.19)
}

// Judge only the recent stroke, so a thumb already steering can flick without lifting.
// Coordinates are CSS pixels, independent of the physical display density.
export function trackStroke(startX, startY) {
  const windowMs = 160
  let lastX = startX
  let lastY = startY
  let lastTime = -Infinity
  let segments = []
  let locked = false
  let peak = startY
  return (x, y, time) => {
    const dx = x - lastX
    const up = lastY - y
    const rested = time - lastTime > windowMs
    const since = rested ? time : lastTime
    lastX = x
    lastY = y
    lastTime = time

    // Require a new stroke after jumping, even if the finger stays down.
    if (locked) {
      peak = Math.min(peak, y)
      if (!rested && y - peak < 14) return { dx, jump: false }
      locked = false
    }
    segments = segments.filter(part => time - part.since <= windowMs)
    segments.push({ dx, up, since })
    let rise = 0
    let lateral = 0
    for (let i = segments.length - 1; i >= 0; i--) {
      rise += segments[i].up
      lateral += Math.abs(segments[i].dx)
      if (rise >= 22 && rise >= lateral * 0.65) {
        locked = true
        peak = y
        segments.length = 0
        break
      }
    }
    return { dx, jump: locked }
  }
}

export function bindTouch(canvas, controls) {
  const fingers = new Map()
  let steerId = null
  let goal = 0
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch')

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || document.body.dataset.mode !== 'race') return
    e.preventDefault()
    document.body.classList.add('touch')
    if (fingers.size >= 2) return
    if (steerId === null) {
      steerId = e.pointerId
      goal = controls.position()
    }
    fingers.set(e.pointerId, trackStroke(e.clientX, e.clientY))
    canvas.setPointerCapture(e.pointerId)
  })

  function move(e) {
    const stroke = fingers.get(e.pointerId)
    if (!stroke) return
    const { dx, jump } = stroke(e.clientX, e.clientY, e.timeStamp)
    if (e.pointerId === steerId && dx) {
      goal = Math.max(-EDGE, Math.min(EDGE, goal + (dx * EDGE) / dragRange(innerWidth)))
      controls.aim(goal)
    }
    if (jump) controls.jump()
  }
  canvas.addEventListener('pointermove', move)
  // Short flicks can deliver their final displacement only at pointerup.
  canvas.addEventListener('pointerup', move)
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, (e) => {
      fingers.delete(e.pointerId)
      if (e.pointerId === steerId) steerId = fingers.keys().next().value ?? null
    })
  }
  return () => {
    for (const id of fingers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    fingers.clear()
    steerId = null
  }
}

export function vibrate(event) {
  if (!document.body.classList.contains('touch') || !navigator.vibrate) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (event === 'hit') navigator.vibrate(44)
  if (event === 'perfect' || event === 'ring') navigator.vibrate(event === 'perfect' ? 16 : 9)
}
