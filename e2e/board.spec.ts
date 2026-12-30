import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

const nodes = (page: Page) => page.locator('.react-flow__node')
const arrows = (page: Page) => page.locator('.react-flow__edge')

/** A component of the six basic ones, by its key. It comes with its name ready to be written over: it is left as it is. */
async function add(page: Page, key: string) {
  await page.keyboard.press(key)
  const name = page.locator('.react-flow__node input.inline-field')
  await expect(name).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(name).toHaveCount(0)
}

/** What the browser has kept, once the board says it is saved. */
async function saved(page: Page) {
  await expect(page.locator('.save')).toHaveText('Saved')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/app/')
  await expect(page.locator('.react-flow')).toBeVisible()
})

test('draws a pipeline with the keyboard and an arrow, and undoes it', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Start with where the data comes from' })).toBeVisible()
  await add(page, '1')
  await expect(nodes(page)).toHaveCount(1)
  await expect(nodes(page).first()).toContainText('Source')

  // An arrow dragged to empty space asks what to connect, and adds it.
  const port = nodes(page).first().locator('.react-flow__handle-right')
  const from = (await port.boundingBox())!
  await nodes(page).first().hover()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 140, from.y + 40, { steps: 8 })
  await page.mouse.up()
  await page.getByPlaceholder('Connect to…').fill('silver')
  await page.keyboard.press('Enter')
  await expect(nodes(page)).toHaveCount(2)
  await expect(arrows(page)).toHaveCount(1)
  await expect(nodes(page).nth(1)).toContainText('Silver')
  await page.keyboard.press('Escape')

  await page.keyboard.press('ControlOrMeta+z')
  await expect(nodes(page)).toHaveCount(1)
  await expect(arrows(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(nodes(page)).toHaveCount(2)
  await expect(arrows(page)).toHaveCount(1)
})

test('keeps the board in the browser', async ({ page }) => {
  await add(page, '1')
  await add(page, '3')
  await page.getByLabel('Board name').fill('Orders')
  await saved(page)
  await page.reload()
  await expect(nodes(page)).toHaveCount(2)
  await expect(page.getByLabel('Board name')).toHaveValue('Orders')
  await expect(page).toHaveTitle(/^Orders/)
})

test('exports the board as a file and the design as a document', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Doc' })).toBeDisabled()
  await add(page, '1')
  await add(page, '5')
  await page.getByLabel('Board name').fill('Orders')

  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON' }).click()])
  expect(json.suggestedFilename()).toMatch(/^orders.*\.json$/i)
  const board = JSON.parse(await readFile(await json.path(), 'utf8'))
  expect(board.nodes).toHaveLength(2)

  const [doc] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Doc' }).click()])
  expect(doc.suggestedFilename()).toMatch(/^orders.*\.md$/i)
  const text = await readFile(await doc.path(), 'utf8')
  expect(text).toContain('# Orders')
  expect(text).toContain('**Source**')
  expect(text).toContain('## Checklist')
})

test('exports a picture, loading what draws it only then', async ({ page }) => {
  await add(page, '1')
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PNG' }).click()])
  expect(png.suggestedFilename()).toMatch(/\.png$/)
  expect((await readFile(await png.path())).subarray(1, 4).toString()).toBe('PNG')
})

test('copies from one tab and pastes in another', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await add(page, '1')
  await add(page, '3')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+c')
  await saved(page)

  const other = await context.newPage()
  await other.goto('/app/')
  await other.getByRole('tab', { name: 'Boards' }).click()
  await other.getByRole('button', { name: 'New board' }).click()
  await expect(nodes(other)).toHaveCount(0)
  await other.locator('.react-flow__pane').click({ position: { x: 300, y: 300 } })
  await other.keyboard.press('ControlOrMeta+v')
  await expect(nodes(other)).toHaveCount(2)
})

test('speaks Spanish when asked, and goes on with the same board', async ({ page }) => {
  await add(page, '1')
  await page.getByLabel('Language').selectOption('es')
  await expect(page.getByRole('tab', { name: 'Piezas' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(nodes(page)).toHaveCount(1)
  // What is added from now on is named in Spanish.
  await add(page, '3')
  await expect(nodes(page).nth(1)).toContainText('Almacenamiento')
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Tableros' })).toBeVisible()
  await expect(nodes(page)).toHaveCount(2)
})

test('follows the language of the browser', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'es-ES' })
  const page = await context.newPage()
  await page.goto('/app/')
  await expect(page.getByRole('heading', { name: 'Empieza por dónde nace el dato' })).toBeVisible()
  await context.close()
})

test('backs up every board and brings them back', async ({ page }) => {
  await add(page, '1')
  await page.getByLabel('Board name').fill('First')
  await saved(page)
  await page.getByRole('tab', { name: 'Boards' }).click()
  await page.getByRole('button', { name: 'New board' }).click()
  await add(page, '3')
  await page.getByLabel('Board name').fill('Second')
  await saved(page)

  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up all boards' }).click()])
  expect(backup.suggestedFilename()).toMatch(/^pizarra-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await backup.path()
  expect(JSON.parse(await readFile(file, 'utf8')).boards).toHaveLength(2)

  // As in another browser, or after its data was cleared.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('tab', { name: 'Boards' }).click()
  await expect(page.locator('.boards li')).toHaveText('Boards appear here once you draw something.')
  await page.locator('input[type=file]').setInputFiles(file)
  await expect(page.locator('.toast')).toHaveText('2 boards brought back.')
  await expect(page.locator('.boards strong')).toHaveText(['Second', 'First'])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true })

  test('opens the panels over the board, and closes them once a component is picked', async ({ page }) => {
    await expect(page.locator('.palette')).toHaveCount(0)
    await expect(page.locator('.inspector')).toHaveCount(0)
    await page.getByRole('button', { name: 'Left panel' }).click()
    await page.locator('.palette [title="Add Source"]').first().click()
    await expect(page.locator('.palette')).toHaveCount(0)
    await expect(nodes(page)).toHaveCount(1)
    // Nothing reaches past the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await page.getByRole('button', { name: 'Right panel' }).click()
    await expect(page.locator('.inspector')).toBeVisible()
  })
})

/** A component by its name in the catalogue, with the name it is given. */
async function addNamed(page: Page, search: string, name?: string) {
  await page.keyboard.press('/')
  await page.getByPlaceholder('Add…').fill(search)
  await page.keyboard.press('Enter')
  const field = page.locator('.react-flow__node input.inline-field')
  await expect(field).toBeFocused()
  if (name) await field.fill(name)
  await page.keyboard.press(name ? 'Enter' : 'Escape')
  await expect(field).toHaveCount(0)
}

test('adds the silver and the gold table after a bronze one, named after it', async ({ page }) => {
  await addNamed(page, 'bronze', 'orders_raw')
  await expect(page.getByRole('button', { name: 'Add its Silver table' }).first()).toBeVisible()
  await page.keyboard.press('l')
  const name = page.locator('.react-flow__node input.inline-field')
  // Its name is open, to be written over.
  await expect(name).toHaveValue('orders_curated')
  await page.keyboard.press('Escape')
  await page.keyboard.press('l')
  await expect(name).toHaveValue('orders_serve')
  await page.keyboard.press('Escape')
  await expect(nodes(page)).toHaveCount(3)
  await expect(arrows(page)).toHaveCount(2)
  await expect(nodes(page).nth(2)).toContainText('Gold')
  // Gold is the last one.
  await expect(page.getByRole('button', { name: /^Add its/ })).toHaveCount(0)

  // Another ending, for every table of this board.
  await nodes(page).nth(1).click()
  await page.getByLabel('How the names of Gold tables end').fill('_mart')
  await page.locator('.inspector').getByRole('button', { name: 'Add its Gold table' }).click()
  await expect(name).toHaveValue('orders_mart')
})

test('suggests the usual decisions, and copies them to another table', async ({ page }) => {
  await addNamed(page, 'bronze', 'orders_raw')
  const suggested = page.getByRole('group', { name: 'Suggested' })
  await expect(suggested).toContainText('Usual for a bronze table.')
  await suggested.getByRole('button', { name: 'Load strategy: Append' }).click()
  await expect(suggested.getByRole('button')).toHaveCount(4)
  await suggested.getByRole('button', { name: 'Add all' }).click()
  await expect(suggested).toHaveCount(0)
  await expect(page.locator('.inspector .aspect.is-set')).toHaveCount(3)

  await page.getByRole('button', { name: 'Copy the decisions' }).click()
  await addNamed(page, 'bronze', 'customers_raw')
  await expect(page.locator('.inspector .aspect.is-set')).toHaveCount(0)
  await page.getByRole('button', { name: 'Paste the copied decisions' }).click()
  await expect(page.locator('.inspector .aspect.is-set')).toHaveCount(3)
  await expect(page.locator('.inspector .aspect.is-set').filter({ hasText: 'Audit columns' })).toContainText('_ingested_at, _source_file')
})

test('puts a component in the middle of an arrow it is dropped on', async ({ page }) => {
  await add(page, '1')
  const port = nodes(page).first().locator('.react-flow__handle-right')
  const from = (await port.boundingBox())!
  await nodes(page).first().hover()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 230, from.y, { steps: 8 })
  await page.mouse.up()
  await page.getByPlaceholder('Connect to…').fill('silver')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(arrows(page)).toHaveCount(1)

  // A point of the arrow itself, on the screen.
  const at = await arrows(page).first().locator('path.react-flow__edge-path').evaluate((el) => {
    const path = el as SVGPathElement
    const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!)
    return { x: p.x, y: p.y }
  })
  await page.locator('[title="Add Transform"]').first().hover()
  await page.mouse.down()
  await page.mouse.move(at.x - 20, at.y - 20, { steps: 5 })
  await page.mouse.move(at.x, at.y, { steps: 5 })
  await expect(page.locator('.react-flow__edge.is-drop')).toHaveCount(1)
  await page.mouse.up()
  await expect(nodes(page)).toHaveCount(3)
  await expect(arrows(page)).toHaveCount(2)
  await expect(page.locator('.react-flow__edge.is-drop')).toHaveCount(0)
  await page.keyboard.press('Escape')
  // One step back takes it out and leaves the arrow as it was.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(nodes(page)).toHaveCount(2)
  await expect(arrows(page)).toHaveCount(1)
})

test('repeats a selected pipeline for other names', async ({ page }) => {
  await addNamed(page, 'bronze', 'orders_raw')
  await page.keyboard.press('l')
  await expect(page.locator('.react-flow__node input.inline-field')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.react-flow__node input.inline-field')).toHaveCount(0)
  await expect(nodes(page)).toHaveCount(2)
  await page.keyboard.press('ControlOrMeta+a')

  const repeat = page.getByRole('group', { name: 'Repeat for other names' })
  // It has guessed what the two tables are about.
  await expect(repeat.getByLabel('The name to replace')).toHaveValue('orders')
  await expect(repeat.getByRole('button')).toBeDisabled()
  await repeat.getByLabel('The new names, separated by commas').fill('customers, products')
  await repeat.getByRole('button', { name: 'Add 2 copies' }).click()
  await expect(nodes(page)).toHaveCount(6)
  await expect(arrows(page)).toHaveCount(3)
  for (const name of ['orders_raw', 'orders_curated', 'customers_raw', 'customers_curated', 'products_raw', 'products_curated']) {
    await expect(nodes(page).filter({ hasText: name })).toHaveCount(1)
  }
  await page.locator('.react-flow__pane').press('ControlOrMeta+z')
  await expect(nodes(page)).toHaveCount(2)
})

test('moves the board when dragging inside a zone, and the zone only from its band', async ({ page }) => {
  await page.locator('[title="Add Zone"]').first().click()
  const zone = page.locator('.react-flow__node-zone')
  await expect(zone).toHaveCount(1)
  await page.keyboard.press('Escape')
  const view = () => page.locator('.react-flow__viewport').evaluate((el) => (el as HTMLElement).style.transform)
  const place = () => zone.evaluate((el) => (el as HTMLElement).style.transform)
  const box = (await zone.boundingBox())!
  const [viewBefore, placeBefore] = [await view(), await place()]

  // In the middle of it: the board moves, with the zone where it was on it.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 6 })
  await page.mouse.up()
  expect(await view()).not.toBe(viewBefore)
  expect(await place()).toBe(placeBefore)

  // By its upper band: the zone moves, and the board stays.
  const viewAfter = await view()
  const moved = (await zone.boundingBox())!
  await page.mouse.move(moved.x + moved.width / 2, moved.y + 12)
  await page.mouse.down()
  await page.mouse.move(moved.x + moved.width / 2 + 50, moved.y + 52, { steps: 6 })
  await page.mouse.up()
  expect(await place()).not.toBe(placeBefore)
  expect(await view()).toBe(viewAfter)
  await expect(zone).toHaveClass(/selected/)

  // A click inside leaves it, as on the empty board.
  const last = (await zone.boundingBox())!
  await page.mouse.click(last.x + last.width / 2, last.y + last.height / 2)
  await expect(zone).not.toHaveClass(/selected/)
  // And by its edge it is taken again.
  await page.mouse.click(last.x + 4, last.y + last.height / 2)
  await expect(zone).toHaveClass(/selected/)

  // Its corners still change its size.
  await page.mouse.move(last.x + last.width, last.y + last.height)
  await page.mouse.down()
  await page.mouse.move(last.x + last.width + 80, last.y + last.height + 40, { steps: 6 })
  await page.mouse.up()
  const bigger = (await zone.boundingBox())!
  expect(bigger.width).toBeGreaterThan(last.width + 40)
  expect(bigger.height).toBeGreaterThan(last.height + 20)

  // A double click on the band names it, and a click in the field goes on writing there.
  await page.mouse.dblclick(bigger.x + bigger.width / 2, bigger.y + 12)
  const name = zone.locator('.inline-field.zone-label')
  await expect(name).toBeFocused()
  await name.fill('Ingest')
  await name.click()
  await expect(name).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(zone).toContainText('Ingest')
})

test.describe('the page that presents the tool', () => {
  test('opens the whiteboard', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Design data pipelines on a whiteboard')
    for (const image of await page.locator('img').all()) {
      await image.scrollIntoViewIfNeeded()
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
    }
    await page.getByRole('link', { name: 'Open the whiteboard' }).first().click()
    await expect(page).toHaveURL(/\/app\/$/)
    await expect(page.locator('.react-flow')).toBeVisible()
  })

  test('is read in Spanish, and so is the whiteboard after it', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Language').selectOption('es')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diseña pipelines de datos en una pizarra')
    await expect(page).toHaveTitle(/Diseña pipelines/)
    await page.getByRole('link', { name: 'Abrir la pizarra' }).first().click()
    await expect(page.getByRole('tab', { name: 'Tableros' })).toBeVisible()
  })

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Open the whiteboard' }).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  })
})
