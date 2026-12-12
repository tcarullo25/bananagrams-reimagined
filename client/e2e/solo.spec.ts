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
  // Holding a placed tile lights up the rack; holding any tile lights up SWAP.
  const placed = page.locator('[data-testid=grid] [data-tile]').first()
  await page.getByTestId('rack-count').click() // phones: stop tap-typing, so a tap picks the tile up
  await placed.click()
  await expect(page.getByTestId('rack-take-back')).toHaveText('Tap here to put back')
  await placed.click()
  await expect(page.getByTestId('rack-take-back')).toHaveCount(0)
  const swap = page.getByRole('button', { name: /SWAP/ })
  await expect(swap).toContainText('1 for 3')
  await rack.first().click()
  await expect(swap).toContainText(/Tap to swap [A-Z]/)
  await expect(swap).toHaveAttribute('data-zone', 'armed')
  await swap.click()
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

test('Assist underlines invalid words as you build', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'Assist on' }).click()
  await page.getByRole('button', { name: /^2 letters/ }).click()
  await page.getByRole('button', { name: 'GO!' }).click()
  const marked = page.locator('[data-testid=grid] .tp-tile[data-word=invalid]')
  for (const [i, letter] of [...'QU'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i)
    await page.mouse.click(c.x, c.y)
  }
  await expect(marked).toHaveCount(2) // QU isn't a word
  for (const [i, letter] of [...'IZ'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i + 2)
    await page.mouse.click(c.x, c.y)
  }
  await expect(marked).toHaveCount(0) // QUIZ is
})

test('long-press a tile to move or return its whole word', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  for (const [i, letter] of [...'QUIZ'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i)
    await page.mouse.click(c.x, c.y)
  }
  const grid = page.locator('[data-testid=grid]')
  const longPress = async (cell: string) => {
    const b = (await grid.locator(`[data-cell="${cell}"]`).boundingBox())!
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(650)
    await page.mouse.up()
  }
  await longPress('1,0') // the U
  await expect(grid.locator('.tp-tile[data-state=selected]')).toHaveCount(4)

  // Tap a cell two rows down: the word moves so the U lands there.
  const target = await cellCenter(page, 1)
  await page.mouse.click(target.x, target.y + 2 * 48)
  await expect(grid.locator('[data-cell="0,2"]')).toHaveAttribute('data-letter', 'Q')
  await expect(grid.locator('[data-cell="3,2"]')).toHaveAttribute('data-letter', 'Z')
  await expect(grid.locator('[data-tile]')).toHaveCount(4)

  // Long-press again and tap the rack: the whole word comes back.
  await longPress('2,2')
  await page.getByTestId('rack').click({ position: { x: 10, y: 10 } })
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(7)
})

test('Check words underlines a bad word before DONE!', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await page.getByRole('button', { name: 'GO!' }).click()
  const check = page.getByRole('button', { name: 'Check words' })
  await expect(check).toBeDisabled()
  for (const [i, letter] of [...'QUIZZE'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i - 3)
    await page.mouse.click(c.x, c.y)
  }
  await check.click()
  await expect(page.getByRole('status').filter({ hasText: "QUIZZE isn't a word." })).toBeVisible()
  await expect(page.locator('[data-testid=grid] [data-word=invalid]')).toHaveCount(6)

  // Finishing the word clears the underline; checking again gives the all-clear.
  await page.locator('[data-testid=rack] [data-letter="D"]').click()
  const c = await cellCenter(page, 3)
  await page.mouse.click(c.x, c.y)
  await expect(page.locator('[data-testid=grid] [data-word=invalid]')).toHaveCount(0)
  await check.click()
  await expect(page.getByRole('status').filter({ hasText: 'All words look good!' })).toBeVisible()
})
