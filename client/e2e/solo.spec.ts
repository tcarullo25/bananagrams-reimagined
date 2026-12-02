import { expect, test, type Page } from '@playwright/test'

const CELL = 48

async function cellCenter(page: Page, k: number) {
  const grid = (await page.getByTestId('grid').boundingBox())!
  return { x: grid.x + grid.width / 2 + k * CELL, y: grid.y + grid.height / 2 }
}

async function dragTo(page: Page, selector: string, target: { x: number; y: number }) {
  const box = (await page.locator(selector).first().boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  for (let s = 1; s <= 12; s++) {
    await page.mouse.move(box.x + ((target.x - box.x) * s) / 12, box.y + ((target.y - box.y) * s) / 12)
  }
  await page.mouse.up()
}

test('solve a Solo game with tap-to-place and drag', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(7)
  await expect(page.getByTestId('rack-count')).toHaveText('7tiles left')

  // Tap to place Q U I Z Z E, one tile at a time.
  for (const [i, letter] of [...'QUIZZE'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i - 3)
    await page.mouse.click(c.x, c.y)
  }
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(6)

  // Dropping onto an occupied cell is rejected and the tile snaps back.
  await dragTo(page, '[data-testid=rack] [data-letter="D"]', await cellCenter(page, 0))
  await expect(page.getByRole('status').filter({ hasText: 'That spot is taken' })).toBeVisible()
  await expect(rack).toHaveCount(1)

  // Drag the last tile into place and finish.
  await dragTo(page, '[data-testid=rack] [data-letter="D"]', await cellCenter(page, 3))
  await expect(rack).toHaveCount(0)
  await expect(page.getByTestId('rack-count')).toContainText('All placed · press DONE!')
  await page.getByRole('button', { name: 'DONE!' }).click()

  await expect(page.getByText('Solved!')).toBeVisible()
  await expect(page.getByTestId('result-words')).toHaveText('QUIZZED')
  await expect(page.getByTestId('result-time')).toHaveText(/^\d+:\d\d$/)

  // Play again deals a fresh round in the same room.
  await page.getByRole('button', { name: 'Play again' }).click()
  await expect(rack).toHaveCount(7)
})

test('an invalid Done shows the bad word', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  for (const [i, letter] of [...'DEZZIUQ'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i - 3)
    await page.mouse.click(c.x, c.y)
  }
  await page.getByRole('button', { name: 'DONE!' }).click()
  await expect(page.getByRole('status').filter({ hasText: "DEZZIUQ isn't a word." })).toBeVisible()
})

test('a standard game deals 21, swaps, and survives a reload', async ({ page }) => {
  await page.goto('/solo')
  await page.getByRole('button', { name: 'GO!' }).click()
  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(21)
  await expect(page.getByTestId('stat-pool')).toHaveText('123')

  for (let i = 0; i < 3; i++) {
    await rack.first().click()
    const c = await cellCenter(page, i - 1)
    await page.mouse.click(c.x, c.y)
  }
  await rack.first().click()
  await page.getByRole('button', { name: /SWAP/ }).click()
  await page.getByRole('button', { name: 'Swap for 3' }).click()
  await expect(rack).toHaveCount(20)            // 21 - 3 placed - 1 swapped + 3
  await expect(page.getByTestId('stat-pool')).toHaveText('121')

  await page.reload()
  await expect(page.locator('[data-testid=grid] [data-tile]')).toHaveCount(3)
  await expect(rack).toHaveCount(20)
})

test('return all sends grid tiles back to the rack', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  const rack = page.locator('[data-testid=rack] [data-tile]')
  for (let i = 0; i < 3; i++) {
    await rack.first().click()
    const c = await cellCenter(page, i)
    await page.mouse.click(c.x, c.y)
  }
  await expect(rack).toHaveCount(4)
  await page.getByRole('button', { name: 'Return all tiles to rack' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Return all' }).click()
  await expect(rack).toHaveCount(7)
})
