import './style.css'
import { compareTime } from './results.js'
import {
  newRace,
  step,
  FINISH,
  courses,
  ringX,
  STEP,
  EDGE,
  TOP_SPEED,
  RING_RADIUS,
  RADIUS,
} from './race.js'
import { bindTouch, vibrate } from './touch.js'
import { createView } from './view.js'
import { enable, effect, roll } from './audio.js'

const $ = (id) => document.getElementById(id)
const canvas = $('world')
const draw = createView(canvas)
const keys = new Set()
let mode = 'menu',
  race = newRace(),
  aim = null
const releaseTouch = bindTouch(canvas, {
  position: () => aim ?? race.x,
  aim: (x) => {
    aim = x
  },
  jump: () => {
    race.buffer = 0.12
  },
})
let selected = 0,
  sound = true
try {
  sound = localStorage.getItem('rift-rush:sound') !== 'off'
} catch {
  /* Storage may be disabled. */
}

const bests = courses.map(({ key }) => {
  try {
    return Number(localStorage.getItem(key)) || 0
  } catch {
    return 0
  }
})
const buttons = document.querySelectorAll('#courses button')
function selectCourse(index) {
  selected = index
  race = newRace(courses[index])
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === selected))
  $('description').textContent = selected
    ? '左右に動くリングを先読みしよう。'
    : 'リングの中心を狙って連続加速。'
  showOptions()
}
buttons.forEach((button, i) => (button.onclick = () => selectCourse(i)))
function showOptions() {
  const best = bests[selected]
  $('sound').setAttribute('aria-pressed', sound)
  $('best').textContent = best ? best.toFixed(2) : '--.--'
}
showOptions()
function toggleSound() {
  sound = !sound
  enable(sound)
  showOptions()
  if (sound) effect('ring')
  try {
    localStorage.setItem('rift-rush:sound', sound ? 'on' : 'off')
  } catch {}
}

let last = performance.now(),
  accumulator = 0
function change(value) {
  document.activeElement.blur()
  releaseTouch()
  keys.clear()
  race.buffer = 0
  aim = null
  mode = document.body.dataset.mode = value
  last = performance.now()
  accumulator = 0
  if (mode !== 'race') roll(0, 0)
  if (mode === 'menu') race = newRace(courses[selected])
  if (mode === 'paused') {
    $('status').textContent = '一時停止'
    $('headline').textContent = 'PAUSED'
    $('again').textContent = '再開する'
  }
}

function start() {
  enable(sound)
  if (mode !== 'paused') {
    race = newRace(courses[selected])
    effect('start')
    for (const el of [$('flash'), $('notice')]) el.getAnimations().forEach((a) => a.cancel())
    $('notice').textContent = ''
  }
  change('race')
}

function finish() {
  change('finished')
  effect('finish')
  const best = bests[selected]
  const record = !best || race.time < best
  if (record) {
    bests[selected] = race.time
    try {
      localStorage.setItem(race.course.key, race.time)
    } catch {}
    showOptions()
  }
  $('status').textContent = race.course.name + (record ? '  //  NEW BEST TIME' : '  //  FINISH')
  $('headline').textContent = race.time.toFixed(2) + ' s'
  $('comparison').textContent = compareTime(race.time, best)
  $('rings').textContent = race.rings + ' / ' + race.course.gates.length
  $('perfect').textContent = race.perfect
  $('longest').textContent = race.longest
  $('hits').textContent = race.hits
  $('again').textContent = 'リトライ'
}

$('start').onclick = $('resume').onclick = start
$('back').onclick = () => change('menu')
$('sound').onclick = toggleSound
$('pause').onclick = () => change('paused')
function pauseRace() {
  if (mode === 'race') change('paused')
}
window.addEventListener('blur', pauseRace)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseRace()
})
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (document.body.classList.contains('touch')) pauseRace()
})
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  if (mode === 'menu' && ['ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2'].includes(e.code)) {
    selectCourse(e.code === 'ArrowLeft' || e.code === 'Digit1' ? 0 : 1)
  }
  if (e.code === 'KeyM') toggleSound()
  if (e.code === 'KeyR' && mode !== 'menu') {
    if (mode === 'paused') change('menu')
    start()
  }
  if (e.code === 'Escape') {
    if (mode === 'race') change('paused')
    else if (mode === 'paused') start()
  }
  if (e.code === 'Space') {
    e.preventDefault()
    if (mode === 'race') race.buffer = 0.12
    else start()
  }
  if (mode === 'race' && ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    aim = null
    keys.add(e.code)
  }
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
canvas.addEventListener('mousemove', (e) => {
  if (mode === 'race' && !e.sourceCapabilities?.firesTouchEvents && !keys.size && e.movementX) {
    aim = EDGE * ((2 * e.clientX) / innerWidth - 1)
  }
})
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0 && mode === 'race' && !e.sourceCapabilities?.firesTouchEvents) race.buffer = 0.12
})

function feedback(event) {
  effect(event, race.combo)
  vibrate(event)
  if (event === 'land' || event === 'jump') return
  const hit = event === 'hit',
    miss = event === 'miss'
  const notice = $('notice')
  const perfect = event === 'perfect'
  const milestone = race.combo === 3 || race.combo === 8
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  notice.dataset.chain = milestone ? race.combo + ' CHAIN' : ''
  if (race.combo && !reduced) {
    $('chain').animate([{ scale: 1.38 }, { scale: 1 }], { duration: 280, easing: 'ease-out' })
  }
  notice.textContent = hit ? 'CRASH' : miss ? 'MISS' : perfect ? 'PERFECT!' : 'BOOST!'
  notice.style.color = hit ? '#ff704b' : miss ? '#ffe4c4' : perfect ? '#fff48c' : '#50fff2'
  notice.getAnimations().forEach((a) => a.cancel())
  notice.animate(
    [
      { opacity: 1, scale: 1.15 },
      { opacity: 1, scale: 1, offset: 0.28 },
      { opacity: 0, scale: 0.96 },
    ],
    { duration: milestone ? 840 : 680, fill: 'forwards' },
  )
  if (!miss && !reduced) {
    const color = hit ? '#ff154fd8' : race.combo >= 8 ? '#e03bffb8' : '#16fbffb0'
    $('flash').style.background = 'radial-gradient(ellipse, transparent 40%, ' + color + ')'
    $('flash').animate([{ opacity: milestone || hit ? 1 : 0.78 }, { opacity: 0 }], {
      duration: milestone ? 630 : 440,
      easing: 'ease-out',
    })
  }
}

const guideKey = 'rift-rush:guide-v1'
let guideDone = false
try {
  guideDone = localStorage.getItem(guideKey) === 'done'
} catch {
  // Keep completion in memory if storage is blocked.
}

function firstRunTip(touch, highRing) {
  if (guideDone) return ''
  if (race.next >= 5) {
    guideDone = true
    try {
      localStorage.setItem(guideKey, 'done')
    } catch {}
    return ''
  }
  if (highRing) return touch ? '高いリングは上フリックでジャンプ' : '高いリングは SPACE でジャンプ'
  if (race.next === 0) return touch ? '左右にスライドしてリングを狙おう' : 'A / D かマウスでリングを狙おう'
  if (race.next === 1) return '中心を通ると PERFECT！ さらに加速'
  if (race.next === 4) return 'ミスや衝突でチェインが途切れるよ'
  return 'リングを連続で通るとチェイン！'
}

function updateHud() {
  $('time').textContent = race.time.toFixed(2)
  $('remain').textContent = Math.ceil(FINISH - race.z) + ' M'
  $('progress').style.transform = 'scaleX(' + race.z / FINISH + ')'
  $('speed').textContent = Math.round(race.speed * 3.6)
  $('meter').style.transform = 'scaleX(' + race.speed / TOP_SPEED + ')'
  $('chain').textContent = race.combo
  $('hud').dataset.stage = race.combo >= 8 ? 'hot' : race.combo >= 3 ? 'fast' : 'base'
  const gate = race.course.gates[race.next]
  $('target').hidden = !gate
  if (gate) {
    $('target').style.left = 50 + (50 * ringX(gate, race.time)) / EDGE + '%'
    $('target').style.width = (100 * (RING_RADIUS - RADIUS)) / EDGE + '%'
  }
  $('ball').style.left = 50 + (50 * race.x) / EDGE + '%'
  $('ball').style.transform = 'translate(-50%, -50%) rotate(' + race.z / RADIUS + 'rad)'
  const highRing = gate?.y > 3
  const jump = highRing && gate.z - race.z < race.speed * 0.69 && race.y === 0
  const touch = document.body.classList.contains('touch')
  const guide = firstRunTip(touch, highRing)
  const tip = $('tip')
  $('ball').classList.toggle('airborne', touch && race.y > 0)
  tip.classList.toggle('jump-cue', jump)
  tip.classList.toggle('guiding', Boolean(guide))
  const controls = touch
    ? 'どこでも左右にスライド　↑ 上フリックでジャンプ'
    : 'A / D で移動　　SPACE でジャンプ　　R でリトライ'
  const cue = touch ? '↑ 上フリック！' : 'SPACE　ジャンプ！'
  const message = jump ? cue : guide || controls
  if (tip.textContent !== message) tip.textContent = message
  tip.style.opacity = jump || guide || race.time < (touch ? 3.2 : 4) ? 1 : 0
}

function frame(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (mode === 'race') {
    accumulator += dt
    const steer =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    while (accumulator >= STEP && race.z < FINISH) {
      step(race, { steer, aim }, feedback)
      accumulator -= STEP
    }
    updateHud()
    const gate = race.course.gates[race.next]
    const approach = gate ? Math.max(0, 1 - (gate.z - race.z) / (race.speed * 0.34)) : 0
    roll(race.speed, race.y, race.vx, approach)
    if (race.z >= FINISH) finish()
  }
  draw(race, mode === 'menu', now / 1000, dt)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
