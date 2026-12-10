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
  await expect(page.getByTestId('cursor')).toHaveCount(0)

  await page.getByRole('button', { name: 'Undo last tile' }).click()
  await expect(page.locator('[data-testid=grid] [data-letter=U]')).toHaveCount(0)
  await expect(page.locator('[data-testid=grid] [data-letter=Q]')).toHaveCount(1)

  const q = page.locator('[data-testid=grid] [data-letter=Q]')
  const before = (await q.boundingBox())!.width
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await q.boundingBox())!.width).toBeGreaterThan(before)
  await page.getByRole('button', { name: 'Fit grid to screen' }).click()
})
