import { expect, test, type Browser, type Page } from '@playwright/test'

// Desktop-sized windows so the 21-tile staircase fits on screen; runs once (desktop project).
test.skip(({ isMobile }) => isMobile, 'desktop only')

const CELL = 48
const TILES = 'A'.repeat(21) // 3 players × 7, empty pool after dealing
const STAIRS: [number, number][] = Array.from({ length: 21 }, (_, i) => [Math.floor((i + 1) / 2) - 5, Math.floor(i / 2) - 5])

const browserPage = async (browser: Browser) => (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage()
const rack = (p: Page) => p.locator('[data-testid=rack] [data-tile]')

/** Measured from a tile already on the grid when there is one (the grid area resizes as racks change). */
async function center(p: Page, x: number, y: number) {
  const anchor = p.locator('[data-testid=grid] [data-tile]').first()
  if (await anchor.count()) {
    const [ax, ay] = (await anchor.getAttribute('data-cell'))!.split(',').map(Number)
    const b = (await anchor.boundingBox())!
    return { x: b.x + b.width / 2 + (x - ax) * CELL, y: b.y + b.height / 2 + (y - ay) * CELL }
  }
  const g = (await p.getByTestId('grid').boundingBox())!
  return { x: g.x + g.width / 2 + x * CELL, y: g.y + g.height / 2 + y * CELL }
}
async function placeAt(p: Page, x: number, y: number) {
  await rack(p).first().click()
  const c = await center(p, x, y)
  await p.mouse.click(c.x, c.y)
}

test('three players finish a Chill co-op game together', async ({ browser }) => {
  test.setTimeout(120_000)
  const maya = await browserPage(browser)
  await maya.goto(`/join?testTiles=${TILES}`)
  await maya.getByLabel('Your name').fill('Maya')
  await maya.getByRole('button', { name: 'Create a room' }).click()
  const code = (await maya.getByTestId('room-code').getAttribute('data-code'))!
  const players = [maya]
  for (const name of ['Leo', 'Sam']) {
    const p = await browserPage(browser)
    await p.goto(`/join/${code}`)
    await p.getByLabel('Your name').fill(name)
    await p.getByRole('button', { name: 'Join' }).click()
    players.push(p)
  }
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(3)

  await maya.getByRole('button', { name: 'Co-op' }).click()
  await maya.getByRole('button', { name: 'Chill' }).click()
  await maya.getByRole('button', { name: 'More options' }).click()
  await maya.getByRole('button', { name: /^2 letters/ }).click()
  await expect(maya.getByTestId('coop-minutes')).toHaveText('7:00')
  await expect(players[2].getByRole('button', { name: 'Co-op' })).toHaveAttribute('aria-pressed', 'true')
  await maya.getByRole('button', { name: 'GO!' }).click()

  for (const p of players) await expect(rack(p)).toHaveCount(7)
  await expect(maya.getByTestId('stat-time')).toHaveText(/^(7:00|6:5\d)$/)
  await expect(maya.getByRole('button', { name: /SWAP/ })).toContainText('Pool empty')

  let k = 0
  for (const [i, p] of players.entries()) {
    for (let n = 0; n < 7; n++) await placeAt(p, ...STAIRS[k++])
    await expect(rack(p)).toHaveCount(0)
    if (i < 2) {
      await expect(p.getByTestId('rack-count')).toContainText(`waiting for everyone (${(2 - i) * 7} left)`)
      await expect(p.getByRole('button', { name: 'DONE!' })).toBeDisabled()
    }
  }
  await expect(maya.locator('[data-testid=grid] [data-tile]')).toHaveCount(21)
  await players[2].getByRole('button', { name: 'DONE!' }).click()

  for (const p of players) {
    await expect(p.getByTestId('result-title')).toHaveText('Done together!')
    await expect(p.getByTestId('result-stars')).toHaveAttribute('aria-label', '3 of 3 stars')
    await expect(p.getByTestId('result-coop')).toContainText('21 of 21 tiles')
  }
})
