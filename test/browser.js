import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import { courses, EDGE, FINISH } from '../src/race.js'

const eclipse = process.argv.includes('--eclipse')
const { gates } = courses[eclipse ? 1 : 0]

const built = process.argv.includes('--built')
const local = { host: '127.0.0.1', port: 0 }
const server = built
  ? await preview({ base: '/dopa-ride/', preview: local, logLevel: 'error' })
  : await createServer({ server: local, logLevel: 'error' })
if (!built) await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  const read = (id) => page.locator('#' + id).textContent()
  const waitFor = (mode) =>
    page.waitForSelector('body[data-mode="' + mode + '"]', { state: 'attached', timeout: 90000 })
  const screenshot = async (name) => {
    if (process.argv.includes('--screenshots')) await page.screenshot({ path: name + '.png' })
  }
  const labels = page.locator('#courses button span')
  assert.deepEqual(await labels.allTextContents(), ['入門 · 固定リング', '上級 · 動くリング'])
  for (const label of await labels.all()) assert.ok(await label.isVisible())
  if (eclipse) await page.locator('#courses button').last().click()
  await page.locator('#sound').click()
  assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('m')
  await page.locator('#start').click()
  await waitFor('race')
  await page.locator('#tip.guiding').waitFor()
  assert.match(await read('tip'), /マウスでリング/)
  await page.keyboard.down('d')
  await page.waitForTimeout(430)
  await page.keyboard.up('d')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('#notice').textContent === 'MISS')
  await page.keyboard.press('Escape')
  await waitFor('paused')
  const time = await read('time')
  await page.waitForTimeout(180)
  assert.equal(await read('time'), time)
  await page.locator('#resume').click()
  await waitFor('race')
  await page.keyboard.press('r')
  await page.waitForFunction(() => document.querySelector('#chain').textContent === '1')
  assert.match(await read('tip'), /中心.*さらに加速/)
  if (!eclipse) {
    await page.mouse.move(550 * (1 + gates[1].x / EDGE), 390)
    await page.waitForFunction(() => document.querySelector('#chain').textContent === '2')
  }
  const begin = Date.now()
  // Drive via DOM mouse and keyboard events from the visible distance/speed only.
  await page.evaluate(
    ({ gates, FINISH }) => {
      let next = 1,
        jumped = -1,
        targeted = 1
      const drive = () => {
        if (document.body.dataset.mode !== 'race') return
        const d = FINISH - parseInt(document.querySelector('#remain').textContent, 10)
        const speed = Number(document.querySelector('#speed').textContent) / 3.6
        if (gates[next] && d >= gates[next].z) next++
        const gate = gates[next]
        if (!gate) return
        const canvas = document.querySelector('canvas')
        if (targeted !== next || gate.travel) {
          targeted = next
          canvas.dispatchEvent(
            new MouseEvent('mousemove', {
              movementX: 1,
              clientX: (innerWidth * parseFloat(document.querySelector('#target').style.left)) / 100,
              clientY: innerHeight / 2,
            }),
          )
        }
        if (gate.y > 3 && jumped !== next && (gate.z - d) / speed < 0.45) {
          jumped = next
          if (next % 2) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          else canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
        }
        requestAnimationFrame(drive)
      }
      drive()
    },
    { gates, FINISH },
  )
  if (process.argv.includes('--screenshots')) {
    await page.waitForFunction(() => parseInt(document.querySelector('#remain').textContent) < 1480)
    await screenshot('jump')
    await page.waitForFunction(() => parseInt(document.querySelector('#remain').textContent) < 1260)
    await screenshot('tunnel')
  }
  await waitFor('finished')
  const result = Object.fromEntries(
    await Promise.all(
      ['headline', 'rings', 'perfect', 'longest', 'hits', 'best'].map(async (id) => [
        id,
        await read(id),
      ]),
    ),
  )
  console.log('Chrome finish', result, 'wall time during auto steer:', (Date.now() - begin) / 1000)
  await screenshot('finish')
  assert.equal(await read('comparison'), '初完走！')
  assert.equal(result.rings, '29 / 29')
  assert.equal(result.hits, '0')
  assert.equal(result.longest, '29')
  assert.equal(result.best + ' s', result.headline)
  await page.keyboard.press('Space')
  await waitFor('race')
  await page.locator('#pause').click()
  await page.locator('#back').click()
  await waitFor('menu')
  await page.keyboard.press(eclipse ? '1' : '2')
  assert.equal(await read('best'), '--.--')
  await page.reload()
  if (eclipse) await page.keyboard.press('2')
  await page.waitForFunction(() => document.getElementById('best').textContent !== '--.--')
  assert.equal(await read('best'), result.best)
  await page.keyboard.press('Space')
  await waitFor('race')
  await page.waitForFunction(() => Number(document.querySelector('#time').textContent) > 0 && Number(document.querySelector('#time').textContent) < 2)
  assert.match(await read('tip'), /リトライ/)
  assert.deepEqual(errors, [])
  console.log('Input, pause, retry, results, best time persistence and browser errors checked.')
} finally {
  await browser?.close()
  if (built) server.httpServer.close()
  else await server.close()
}
