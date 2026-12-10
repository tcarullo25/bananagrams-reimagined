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

  // Undo works like Backspace while typing: the E comes back and the cursor steps back onto its square.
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
