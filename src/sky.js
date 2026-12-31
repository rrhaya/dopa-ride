import * as THREE from 'three'

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Paint the distant sky once per viewport. Everything in front uses the 3D camera.
export function sky(aspect, menu, night, lift = 0) {
  const canvas = document.createElement('canvas')
  const h = (canvas.height = 1200)
  const w = (canvas.width = Math.min(4096, Math.round(h * aspect)))
  const ctx = canvas.getContext('2d')
  const rand = seeded(52)
  const cx = w * (menu ? 0.699 : 0.5)
  const cy = h * (0.373 - lift)
  const radius = Math.min(h * 0.157, w * 0.215)
  function fill(gradient, stops) {
    stops.forEach(([at, color]) => gradient.addColorStop(at, color))
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
  }
  fill(
    ctx.createLinearGradient(0, 0, 0, h),
    night
      ? [
          [0, '#02061f'],
          [0.22, '#092365'],
          [0.4, '#076fc4'],
          [0.5, '#8aeaff'],
          [0.8, '#161c41'],
        ]
      : [
          [0, '#060725'],
          [0.16, '#241056'],
          [0.295, '#68239e'],
          [0.395, '#da499e'],
          [0.475, '#ff946c'],
          [0.55, '#a54ba8'],
          [0.8, '#130e34'],
        ],
  )
  fill(
    ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 2.35),
    night
      ? [
          [0, '#56faff'],
          [0.43, '#3ffffa99'],
          [0.8, '#803bfa55'],
          [1, '#356cff00'],
        ]
      : [
          [0, '#ffb553'],
          [0.38, '#ff634794'],
          [0.7, '#ff468938'],
          [1, '#ff207500'],
        ],
  )
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < w * 0.65; i++) {
    const x = rand() * w,
      y = rand() * 470,
      r = rand() ** 4 * 1.5 + 0.5
    ctx.fillStyle = 'rgba(157,193,255,' + rand() * 0.76 + ')'
    ctx.fillRect(x, y, r, r)
    if (r > 1.94) {
      ctx.fillRect(x - 3, y, 8, 0.8)
      ctx.fillRect(x, y - 4, 0.8, 10)
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = rand() * w,
      y = 20 + rand() * 360
    const length = 40 + rand() * 230
    const streak = ctx.createLinearGradient(x, y, x + length, y - 0.38 * length)
    streak.addColorStop(0, '#ae89ff9c')
    streak.addColorStop(1, '#9866ff00')
    ctx.fillStyle = streak
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + length, y - 0.38 * length)
    ctx.lineTo(x, y + 1.5)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  if (night) {
    ctx.shadowColor = '#89ffff'
    ctx.shadowBlur = 50
    ctx.fillStyle = '#bdfdff'
    ctx.fill()
    ctx.shadowBlur = 14
    ctx.fillStyle = '#080c32'
    ctx.beginPath()
    ctx.arc(cx + radius * 0.025, cy + radius * 0.035, radius * 0.95, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.clip()
    const sun = ctx.createLinearGradient(0, cy - radius, 0, cy + radius)
    sun.addColorStop(0, '#fffbb1')
    sun.addColorStop(0.37, '#ffbb54')
    sun.addColorStop(0.72, '#ff4464')
    sun.addColorStop(1, '#ff1986')
    ctx.fillStyle = sun
    ctx.fillRect(cx - radius, cy - radius - 1, radius * 2, radius * 0.76)
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(
        cx - radius,
        cy + (i * 0.11 - 0.235) * radius,
        radius * 2,
        radius * (0.104 - i * 0.008),
      )
    }
  }
  ctx.restore()
  for (let i = 0; i < 95; i++) {
    const x = rand() * w,
      y = 300 + rand() * 275,
      size = rand() ** 2 * 240
    if (Math.abs(x - cx) < radius * 1.25) continue
    ctx.fillStyle = 'rgba(255,133,185,' + rand() * 0.24 + ')'
    ctx.beginPath()
    ctx.moveTo(x - size, y)
    ctx.lineTo(x, y - rand() * 6)
    ctx.lineTo(x + size, y)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
