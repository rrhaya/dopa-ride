import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { dragRange } from '../src/touch.js'
import { EDGE } from '../src/race.js'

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
    [844, 390],
    [390, 844],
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
    const finger = (id, x) => ({ id, x, y: height * 0.81 })
    const touch = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints })
    const origin = width * 0.245
    const left = (x) => finger(1, origin + (x * dragRange(width)) / EDGE)
    const right = finger(2, width * 0.81)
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
    for (const id of ['steer-pad', 'jump-pad', 'pause']) {
      const box = await page.locator('#' + id).boundingBox()
      assert.ok(
        box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
        id,
      )
    }

    // Drag far enough to pass the second ring. A spurious jump on release would miss gate 1.
    await touch('touchStart', left(0))
    await touch('touchMove', left(3.4))
    await page.waitForFunction(() => parseFloat(document.querySelector('#ball').style.left) > 66)
    await touch('touchCancel')
    assert.equal(await page.locator('.pad.pressed').count(), 0)
    await tap('pause')
    await waitMode('paused')
    await tap('resume')
    await waitMode('race')
    await page.waitForTimeout(200)
    const before = await position()
    await touch('touchStart', left(-2))
    await page.waitForTimeout(110)
    assert.ok(Math.abs((await position()) - before) < 3, 're-grab moved the ball')
    await touch('touchEnd')
    await tap('pause')
    await tap('back')
    await waitMode('menu')
    if (width < height) {
      await page.locator('#courses button').last().tap()
      await tap('start')
      await waitChain(1)
      await page.setViewportSize({ width: height, height: width })
      await waitMode('paused')
      await tap('resume')
      await waitMode('race')
      assert.equal(await page.locator('.pad.pressed').count(), 0)
    } else {
      // SUNSET. Keep one finger down across all steering changes and jump with a second.
      await tap('start')
      await touch('touchStart', left(0))
      await waitChain(1)
      await touch('touchMove', left(-3.9))
      await waitChain(2)
      await touch('touchMove', left(0))
      await waitChain(3)
      await touch('touchMove', left(3.9))
      await waitChain(4)
      await page.waitForFunction(() => document.getElementById('jump-pad').classList.contains('ready'))
      await page.waitForFunction(() => parseInt(document.getElementById('remain').textContent) <= 1468)
      await touch('touchStart', left(3.9), right)
      await touch('touchMove', left(2), right)
      assert.equal(await page.locator('.pad.pressed').count(), 2)
      await waitChain(5)
      await touch('touchEnd')
      assert.equal(await page.locator('.pad.pressed').count(), 0)
      assert.equal(await page.locator('#notice').textContent(), 'PERFECT!')
    }
    assert.deepEqual(errors, [])
    console.log(width + 'x' + height, 'touch controls passed at', url)
    await page.close()
  }
} finally {
  await browser?.close()
  server?.httpServer.close()
}
