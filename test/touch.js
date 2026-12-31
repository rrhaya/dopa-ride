import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { dragRange } from '../src/touch.js'
import { EDGE, FINISH, gates } from '../src/race.js'

const base = '/dopa-ride/'
const live = process.argv.includes('--live')
const server = live
  ? null
  : await preview({ base, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const url = live ? 'https://rrhaya.github.io/dopa-ride/' : server.resolvedUrls.local[0]
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height },
      deviceScaleFactor: 1,
    })
    const errors = []
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status())
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    assert.ok(await page.locator('.touch-help').isVisible())
    assert.ok(!(await page.locator('kbd').first().isVisible()))
    const input = await page.context().newCDPSession(page)
    const portrait = width < height
    const y = height * 0.68
    const finger = (id, x, at = y) => ({ id, x, y: at })
    // The compositor may coalesce pointer movement after CDP acknowledges dispatch.
    // Only start the next physics frame once the canvas actually received the move.
    const touch = async (type, ...touchPoints) => {
      if (type === 'touchMove') {
        await page.evaluate(() => {
          window.moved = false
          document.querySelector('#world').addEventListener(
            'pointermove',
            () => {
              window.moved = true
            },
            { once: true },
          )
        })
      }
      await input.send('Input.dispatchTouchEvent', { type, touchPoints })
      if (type === 'touchMove') await page.waitForFunction(() => window.moved)
    }
    const thumb = (x, at) => finger(1, width * 0.53 + (x * dragRange(width)) / EDGE, at)
    const airborne = () => page.locator('#ball.airborne').count()
    const tap = (id) => page.locator('#' + id).tap()
    const waitMode = (mode) =>
      page.locator('body[data-mode="' + mode + '"]').waitFor({ state: 'attached' })
    const position = () => page.locator('#ball').evaluate((el) => parseFloat(el.style.left))
    const waitChain = (n) =>
      page.waitForFunction(
        (expected) => Number(document.querySelector('#chain').textContent) === expected,
        n,
      )
    await tap('start')
    await waitMode('race')
    for (const id of ['alignment', 'tip', 'pause']) {
      const box = await page.locator('#' + id).boundingBox()
      assert.ok(
        box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
        id,
      )
    }

    // The right side above the midline used to be jump-only.
    const upper = (offset) => finger(1, width * 0.64 + offset, height * 0.25)
    await touch('touchStart', upper(0))
    await touch('touchMove', upper(dragRange(width) / 2))
    await page.waitForFunction(() => parseFloat(document.querySelector('#ball').style.left) > 66)
    assert.equal(await airborne(), 0)
    await touch('touchCancel')
    // Cancellation must free steering immediately, before pause clears all input.
    const middle = (offset) => finger(1, width / 2 + offset, height / 2)
    await touch('touchStart', middle(0))
    await touch('touchMove', middle(-dragRange(width)))
    await page.waitForFunction(() => parseFloat(document.querySelector('#ball').style.left) < 40)
    await touch('touchEnd')
    await tap('pause')
    await waitMode('paused')
    await tap('resume')
    await waitMode('race')
    await page.waitForTimeout(200)
    const before = await position()
    await touch('touchStart', finger(1, width / 2, height / 2))
    await page.waitForTimeout(110)
    assert.ok(Math.abs((await position()) - before) < 3, 're-grab moved the ball')
    await touch('touchEnd')
    await tap('pause')
    await tap('back')
    await waitMode('menu')
    if (portrait) {
      await page.locator('#courses button').last().tap()
      await tap('start')
      await waitChain(1)
      await page.setViewportSize({ width: height, height: width })
      await waitMode('paused')
      await tap('resume')
      await waitMode('race')
      await page.setViewportSize({ width, height })
      await waitMode('paused')
    }

    // Drive the built game via the visible controls. Fixed clock increments give
    // slow renderers the same timing window as a phone.
    const start = Date.now()
    await page.clock.install({ time: start })
    await page.clock.pauseAt(start + 1000)
    await page.reload()
    await tap('start')
    await waitMode('race')
    const advanceTo = async (metersLeft) => {
      for (let i = 0; i < 50; i++) {
        await page.clock.fastForward(80)
        if (Number.parseInt(await page.locator('#remain').textContent()) <= metersLeft) return
      }
      throw new Error('Race stopped before ' + metersLeft + ' m remaining')
    }
    // A tap and a shallow diagonal on opposite halves must not jump.
    await touch('touchStart', finger(1, width * 0.8))
    await touch('touchEnd')
    await page.clock.fastForward(80)
    assert.equal(await airborne(), 0)
    await touch('touchStart', finger(1, width * 0.2))
    await touch('touchMove', finger(1, width * 0.2 + 48, y - 24))
    await page.clock.fastForward(80)
    assert.equal(await airborne(), 0)
    assert.ok((await position()) > 50)
    await touch('touchMove', finger(1, width * 0.2))
    await touch('touchEnd')

    // Keep a single thumb down for all of SUNSET in portrait. Delay steering
    // into the first high ring to require a diagonal flick. In landscape, use
    // a second finger there while steering with the first.
    const firstHigh = gates.findIndex((gate) => gate.y > 3)
    const count = portrait ? gates.length : firstHigh + 1
    await touch('touchStart', thumb(0))
    let x = 0
    let raised = false
    for (let i = 0; i < count; i++) {
      const gate = gates[i]
      const remaining = FINISH - gate.z
      if (i !== firstHigh && (gate.x !== x || raised)) {
        await touch('touchMove', thumb(gate.x))
        raised = false
      }
      if (gate.y > 3) {
        await advanceTo(remaining + 20)
        assert.ok(await page.locator('#tip.jump-cue').isVisible())
        if (portrait) {
          await touch('touchMove', thumb(gate.x, y - 46))
          raised = true
        } else {
          const jump = finger(2, width * 0.82, y - 46)
          await touch('touchStart', thumb(x), finger(2, width * 0.82))
          await touch('touchMove', thumb(x), jump)
          await touch('touchMove', thumb(gate.x), jump)
        }
        await page.clock.fastForward(80)
        assert.equal(await airborne(), 1, 'jump must start before release')
      }
      x = gate.x
      await advanceTo(remaining)
      assert.equal(await page.locator('#chain').textContent(), String(i + 1), 'ring ' + (i + 1))
      if (i === 0) assert.match(await page.locator('#tip').textContent(), /中心.*さらに加速/)
      if (i === 1) assert.match(await page.locator('#tip').textContent(), /連続.*チェイン/)
      if (i === firstHigh) assert.equal(await page.locator('#notice').textContent(), 'PERFECT!')
    }
    await touch('touchEnd')
    assert.equal(await page.locator('#tip.guiding').count(), 0)
    if (portrait) {
      await advanceTo(0)
      await waitMode('finished')
      assert.equal(await page.locator('#rings').textContent(), '29 / 29')
      assert.equal(await page.locator('#hits').textContent(), '0')
      assert.equal(await page.locator('#longest').textContent(), '29')
      await tap('resume')
      await waitMode('race')
      await page.clock.fastForward(80)
      assert.equal(await page.locator('#chain').textContent(), '0')
      assert.equal(await airborne(), 0)
      assert.equal(await position(), 50)
      assert.equal(await page.locator('#tip.guiding').count(), 0)
      await touch('touchStart', middle(0))
      await touch('touchMove', finger(1, width / 2, height / 2 - 36))
      await page.clock.fastForward(80)
      assert.equal(await airborne(), 1)
      await touch('touchEnd')
    }
    assert.deepEqual(errors, [])
    console.log(width + 'x' + height, 'touch controls passed at', url)
    await page.close()
  }
} finally {
  await browser?.close()
  server?.httpServer.close()
}
