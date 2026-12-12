import { devices, expect, test, type Browser, type Page } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'runs on the phone project only (it opens its own TV)')

const CELL = 48
const TILES = 'A'.repeat(14) // two players × 7, empty pool: first staircase of AA wins
const STAIRS: [number, number][] = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]]

async function phone(browser: Browser) {
  return (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
}

async function placeAt(page: Page, x: number, y: number) {
  const grid = (await page.getByTestId('grid').boundingBox())!
  await page.locator('[data-testid=rack] [data-tile]').first().click()
  await page.mouse.click(grid.x + grid.width / 2 + x * CELL, grid.y + grid.height / 2 + y * CELL)
}

async function joinAs(browser: Browser, code: string, name: string, watch = false) {
  const p = await phone(browser)
  await p.goto(`/join/${code}`)
  await p.getByLabel('Your name').fill(name)
  if (watch) await p.getByLabel(/Just watch/).check()
  await p.getByRole('button', { name: 'Join' }).click()
  return p
}

test('party on a TV: lobby with QR, live panels, scoreboard across three rounds, a spectator', async ({ browser }) => {
  test.setTimeout(120_000)
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto(`/host?testTiles=${TILES}`)
  await expect(tv.getByTestId('tv-qr').locator('svg')).toBeVisible()
  const code = (await tv.getByTestId('tv-code').textContent())!.trim()
  expect(code).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/)

  const maya = await joinAs(browser, code, 'Maya')
  const leo = await joinAs(browser, code, 'Leo')
  await expect(tv.getByTestId('tv-lobby-players')).toContainText('Maya')
  await expect(tv.getByTestId('tv-lobby-players')).toContainText('Leo')
  await expect(tv.getByText('Maya is the VIP')).toBeVisible()
  await expect(maya.getByText('Look at the TV!')).toBeVisible()

  // Maya (VIP) sets 7 tiles each and 2-letter words from her phone.
  await maya.getByRole('button', { name: 'More options' }).click()
  await maya.getByRole('slider', { name: 'Starting tiles' }).focus()
  await maya.keyboard.press('Home')
  await maya.getByRole('button', { name: /^2 letters/ }).click()
  await expect(maya.getByTestId('points-to-win')).toHaveText('10')

  // Gran watches on her phone.
  const gran = await joinAs(browser, code, 'Gran', true)
  await expect(gran.getByTestId('tv')).toBeVisible()

  for (let round = 1; round <= 3; round++) {
    await maya.getByRole('button', { name: round === 1 ? 'GO!' : 'Next round' }).click()
    await expect(maya.locator('[data-testid=rack] [data-tile]')).toHaveCount(7)
    await expect(tv.getByTestId('tv-round')).toHaveText(`Round ${round}`)
    await expect(tv.getByTestId('tv-panel-Maya')).toContainText('7 left')

    for (const [x, y] of STAIRS.slice(0, 3)) await placeAt(maya, x, y)
    // The TV follows Maya's grid live, and never shows anyone's rack letters.
    await expect(tv.getByTestId('tv-panel-Maya')).toHaveAttribute('data-tiles', '3')
    await expect(tv.getByTestId('tv-panel-Maya')).toContainText('4 left')
    await expect(gran.getByTestId('tv-panel-Maya')).toHaveAttribute('data-tiles', '3')

    for (const [x, y] of STAIRS.slice(3)) await placeAt(maya, x, y)
    // Leo is asked "Return all tiles?" when Maya wins: the question goes away with the round.
    if (round === 1) {
      await placeAt(leo, 0, 0)
      await leo.getByRole('button', { name: 'Return all tiles to rack' }).click()
      await expect(leo.getByRole('dialog')).toBeVisible()
    }
    await maya.getByRole('button', { name: 'DONE!' }).click()
    if (round === 1) await expect(leo.getByRole('dialog', { name: 'Return all tiles?' })).toBeHidden()
    await expect(tv.getByTestId('tv-result-title')).toHaveText('Maya wins!')
    await expect(tv.getByTestId('score-Maya').getByTestId('score-points')).toHaveText(String(round * 3))
    await expect(leo.getByTestId('score-Leo').getByTestId('score-points')).toHaveText('0')
  }
  await expect(tv.getByTestId('scoreboard')).toContainText('first to 10')
  await expect(maya.getByTestId('scoreboard')).toContainText('9')
})

test('the TV starts a new room: the old one closes for everyone, and a reload keeps the new one', async ({ browser }) => {
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto('/host')
  const code = (await tv.getByTestId('tv-code').textContent())!.trim()
  const maya = await joinAs(browser, code, 'Maya')
  await expect(tv.getByTestId('tv-lobby-players')).toContainText('Maya')

  await tv.getByRole('button', { name: 'New room' }).click()
  await tv.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(tv.getByTestId('tv-code')).toHaveText(code)

  await tv.getByRole('button', { name: 'New room' }).click()
  await tv.getByRole('dialog').getByRole('button', { name: 'New room' }).click()
  await expect(tv.getByTestId('tv-code')).not.toHaveText(code)
  const fresh = (await tv.getByTestId('tv-code').textContent())!.trim()
  await expect(tv.getByTestId('tv-lobby-players')).toContainText('Waiting for players')
  await expect(maya.getByText(/The TV closed this room/)).toBeVisible()

  await tv.reload()
  await expect(tv.getByTestId('tv-code')).toHaveText(fresh)
})

test('the TV ends a round: nobody wins, no points, and the VIP starts the next one', async ({ browser }) => {
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto('/host')
  const code = (await tv.getByTestId('tv-code').textContent())!.trim()
  const maya = await joinAs(browser, code, 'Maya')
  await joinAs(browser, code, 'Leo')
  await expect(tv.getByRole('button', { name: 'End round' })).toBeHidden() // only during a round
  await maya.getByRole('button', { name: 'GO!' }).click()
  await expect(tv.getByTestId('tv-round')).toHaveText('Round 1')

  await tv.getByRole('button', { name: 'End round' }).click()
  await tv.getByRole('dialog').getByRole('button', { name: 'End round' }).click()
  await expect(tv.getByTestId('tv-result-title')).toHaveText('Round over')
  await expect(tv.getByRole('button', { name: 'End round' })).toBeHidden()
  await expect(tv.getByTestId('score-Maya').getByTestId('score-points')).toHaveText('0')
  await maya.getByRole('button', { name: 'Next round' }).click()
  await expect(tv.getByTestId('tv-round')).toHaveText('Round 2')
})
