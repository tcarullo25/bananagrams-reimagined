import { expect, test, type Page } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'tap-to-type is for touch screens')

const CELL = 48

async function tapCell(page: Page, k: number) {
  const grid = (await page.getByTestId('grid').boundingBox())!
  await page.mouse.click(grid.x + grid.width / 2 + k * CELL, grid.y + grid.height / 2)
}

const rackTile = (page: Page, letter: string) => page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first()

test('tap a square, then tap rack tiles to type a word; undo takes one back', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(7)

  await tapCell(page, -3)
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-dir', 'across')
  for (const letter of 'QUIZZE') await rackTile(page, letter).click()
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(6)

  // Undo while typing: the E comes back and the cursor goes back onto its square.
  await page.getByRole('button', { name: 'Undo last tile' }).click()
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(2)
  await rackTile(page, 'E').click()
  await rackTile(page, 'D').click()
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(7)

  await page.getByRole('button', { name: 'DONE!' }).click()
  await expect(page.getByText('Solved!')).toBeVisible()
  await expect(page.getByTestId('result-words')).toHaveText('QUIZZED')
})

test('select-then-place still works, undo returns the last tile, zoom buttons zoom', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  await rackTile(page, 'Q').click()
  await tapCell(page, 0)
  await rackTile(page, 'U').click()
  await tapCell(page, 1)
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(2)

  await page.getByRole('button', { name: 'Undo last tile' }).click()
  await expect(page.locator('[data-testid=grid] [data-letter=U]')).toHaveCount(0)
  await expect(page.locator('[data-testid=grid] [data-letter=Q]')).toHaveCount(1)

  const q = page.locator('[data-testid=grid] [data-letter=Q]')
  const before = (await q.boundingBox())!.width
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await q.boundingBox())!.width).toBeGreaterThan(before)
  await page.getByRole('button', { name: 'Fit grid to screen' }).click()
})

const gridX = async (page: Page, letter: string) =>
  (await page.locator(`[data-testid=grid] [data-letter="${letter}"]`).first().boundingBox())?.x ?? NaN

test('placing a tile by tap puts the cursor after it, so the next tiles can be tapped straight in', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  await rackTile(page, 'Q').click()
  await tapCell(page, -3)
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-dir', 'across')
  await expect(page.getByText('Tap tiles to keep spelling')).toBeVisible()
  await rackTile(page, 'U').click()
  // Tapping the yellow square (after Q at -3, U at -2) turns the cursor; the U stays.
  await tapCell(page, -1)
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-dir', 'down')
  await tapCell(page, -1)
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-dir', 'across')
  for (const letter of 'IZZED') await rackTile(page, letter).click()
  await page.getByRole('button', { name: 'DONE!' }).click()
  await expect(page.getByTestId('result-words')).toHaveText('QUIZZED')
})

test('tile then square still lands each tile where it was aimed', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  await rackTile(page, 'Q').click()
  await tapCell(page, 0)
  await rackTile(page, 'U').click() // goes in after the Q for now…
  await tapCell(page, 3) // …and moves to where it was aimed
  await expect.poll(async () => Math.round((await gridX(page, 'U')) - (await gridX(page, 'Q')))).toBe(3 * CELL)
  // Tapping the rack instead takes the waiting tile back.
  await rackTile(page, 'I').click()
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(3)
  await page.getByTestId('rack').click({ position: { x: 5, y: 5 } })
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(2)
})

test('typing keeps going when a tapped tile leaves a gap; tapping a placed tile spells a crossing word from it', async ({ page }) => {
  await page.goto('/solo?testTiles=CATOPSHINERD')
  await page.getByRole('button', { name: 'GO!' }).click()
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(12)

  await tapCell(page, -1)
  for (const letter of 'CAT') {
    await rackTile(page, letter).click()
    // The browser may send the tap to the rack's empty space once the tile has gone: typing must not stop.
    await expect(page.getByTestId('cursor')).toBeVisible()
  }
  // Tapping the T puts the cursor below it (crossing CAT), so O and P spell TOP down.
  await page.locator('[data-testid=grid] [data-letter="T"]').click()
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-dir', 'down')
  await rackTile(page, 'O').click()
  await rackTile(page, 'P').click()
  const box = (l: string) => page.locator(`[data-testid=grid] [data-letter="${l}"]`).boundingBox()
  const [t, o, p] = [(await box('T'))!, (await box('O'))!, (await box('P'))!]
  expect(Math.abs(o.x - t.x)).toBeLessThan(2)
  expect(Math.abs(p.x - t.x)).toBeLessThan(2)
  expect(o.y).toBeGreaterThan(t.y)
  expect(p.y).toBeGreaterThan(o.y)
})
