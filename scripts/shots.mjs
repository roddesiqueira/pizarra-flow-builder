// Takes the pictures of the app that the home page shows, in both languages: `npm run shots`.
// They are real screenshots of the built app, so run it again when what they show changes.
import { spawn, spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const port = 4174
const out = new URL('../src/shots/', import.meta.url).pathname
const app = `http://localhost:${port}/app/`

// Vite itself, not through npx: it is this process that has to be stopped at the end.
const vite = new URL('../node_modules/vite/bin/vite.js', import.meta.url).pathname
const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
const ready = async () => {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(app)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('The built app did not start. Run `npm run build` first.')
}

/** A page of the app with nothing drawn, in one language. */
async function open(browser, lang, viewport) {
  const page = await browser.newPage({ viewport, locale: lang === 'es' ? 'es-ES' : 'en-US', deviceScaleFactor: 2 })
  await page.goto(app)
  await page.locator('.react-flow').waitFor()
  return page
}

const settle = (page, ms = 500) => page.waitForTimeout(ms)
const node = (page, text) => page.locator('.react-flow__node').filter({ hasText: text }).first()
const field = (page) => page.locator('.react-flow__node input.inline-field')

/** The example board, which every template lists last. */
async function example(page) {
  await page.locator('.palette [role=tab]').nth(1).click()
  await page.locator('.examples .example').last().click()
  await page.locator('.palette [role=tab]').first().click()
  await settle(page, 700)
}

/** The area around some elements, with room to spare. */
async function around(locators, pad = 28) {
  const boxes = []
  for (const l of locators) for (const el of await l.all()) boxes.push(await el.boundingBox())
  const x = Math.min(...boxes.map((b) => b.x)) - pad
  const y = Math.min(...boxes.map((b) => b.y)) - pad
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) + pad - x, height: Math.max(...boxes.map((b) => b.y + b.height)) + pad - y }
}

async function shots(browser, lang) {
  // The whole tool, with a real design and one of its tables selected.
  let page = await open(browser, lang, { width: 1440, height: 720 })
  await example(page)
  await page.locator('.react-flow__controls-fitview').click()
  await settle(page)
  await node(page, 'silver.orders').click()
  await settle(page)
  await page.screenshot({ path: `${out}tool-${lang}.png` })

  // Presenting it: the second zone of three, with the rest dimmed.
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 300 } })
  await page.setViewportSize({ width: 1280, height: 560 })
  await page.keyboard.press('p')
  await settle(page, 900)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await settle(page, 900)
  await page.screenshot({ path: `${out}present-${lang}.png` })
  await page.close()

  // One pipeline drawn with a key, and repeated for two more tables.
  page = await open(browser, lang, { width: 1440, height: 840 })
  await page.keyboard.press('/')
  await page.locator('.quick-add input, [role=dialog] input').first().fill('bronze')
  await page.keyboard.press('Enter')
  await field(page).fill('orders_raw')
  await page.keyboard.press('Enter')
  await field(page).waitFor({ state: 'detached' })
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('l')
    await field(page).waitFor()
    await page.keyboard.press('Escape')
    await field(page).waitFor({ state: 'detached' })
  }
  await page.keyboard.press('ControlOrMeta+a')
  await page.locator('.repeat input').nth(1).fill('customers, products')
  await page.locator('.repeat .chips button').click()
  await settle(page)
  await page.locator('.react-flow__controls-fitview').click()
  await settle(page, 700)
  await node(page, 'orders_raw').click()
  await settle(page)
  await page.screenshot({ path: `${out}layers-${lang}.png`, clip: await around([page.locator('.react-flow__node'), page.locator('.node-tools')], 26) })

  // What the panel suggests for that bronze table, with one of them taken.
  await page.locator('.suggested').scrollIntoViewIfNeeded()
  await page.locator('.suggested .chips button').first().click()
  await settle(page, 300)
  const panel = page.locator('.inspector .aspects')
  await panel.locator('h3').scrollIntoViewIfNeeded()
  const box = await panel.boundingBox()
  const view = await page.locator('.inspector').boundingBox()
  // Down to the end of a decision, and not through the middle of one.
  const last = await panel.locator('.aspect').nth(3).boundingBox()
  await page.screenshot({ path: `${out}decisions-${lang}.png`, clip: { x: view.x, y: box.y, width: view.width, height: last.y + last.height - box.y } })
  await page.close()
}

try {
  await ready()
  const browser = await chromium.launch()
  for (const lang of ['en', 'es']) await shots(browser, lang)
  await browser.close()
  // Flat colours: 256 of them draw the same picture in a third of the bytes. Without ImageMagick they stay as they are.
  for (const file of readdirSync(out).filter((f) => f.endsWith('.png'))) {
    spawnSync('convert', [out + file, '-dither', 'None', '-colors', '256', `PNG8:${out}${file}`])
  }
} finally {
  server.kill()
}
