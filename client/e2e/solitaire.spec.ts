import { expect, test, type Page } from '@playwright/test'

const CELL = 48

async function cellCenter(page: Page, k: number) {
  const grid = (await page.getByTestId('grid').boundingBox())!
  return { x: grid.x + grid.width / 2 + k * CELL, y: grid.y + grid.height / 2 }
}

test('finish a Solitaire game, see the score and find it on the leaderboard', async ({ page }, info) => {
  const name = `Tess ${info.project.name}`.slice(0, 16)
  await page.goto('/')
  await page.getByRole('button', { name: 'Play alone' }).click()
  await page.getByRole('link', { name: 'Solitaire' }).click()
  await expect(page.getByRole('radio', { name: '🏆 Solitaire' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('scoring-rules')).toContainText('Score = speed × word length − penalties')
  // GO! waits for a name.
  await expect(page.getByRole('button', { name: 'GO!' })).toBeDisabled()
  // Test tiles: QUIZZED is the whole set, so the pool is empty and DONE! is the button.
  await page.goto('/solo?vs=solitaire&testTiles=QUIZZED')
  // Typed key by key: GO! becoming ready mustn't steal focus from the name box.
  await page.getByPlaceholder('Your name').pressSequentially(name)
  await expect(page.getByPlaceholder('Your name')).toHaveValue(name)
  await page.getByRole('button', { name: 'GO!' }).click()

  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(7)
  for (const [i, letter] of [...'QUIZZED'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    const c = await cellCenter(page, i - 3)
    await page.mouse.click(c.x, c.y)
  }
  await expect(rack).toHaveCount(0)
  await page.getByRole('button', { name: 'DONE!' }).click()

  await expect(page.getByTestId('result-title')).toHaveText('Solved!')
  await expect(page.getByTestId('score-total')).toHaveText(/^\d{1,3}(,\d{3})*$/)
  await expect(page.getByTestId('score-breakdown')).toContainText('Avg word 7.0 letters → ×2.00')
  await expect(page.getByTestId('score-rank')).toContainText('all time')

  await page.getByRole('button', { name: 'Leaderboard' }).click()
  await expect(page).toHaveURL(/\/leaderboard\?me=/)
  const mine = page.locator('[data-testid=leaderboard-row][aria-current=true]')
  await expect(mine).toContainText(name)
  await expect(mine).toContainText('QUIZZED')
  await page.getByRole('radio', { name: 'All time' }).click()
  await expect(mine).toContainText(name)
})

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop only')

  test('draw through the pool, swap-free, then DONE', async ({ page }) => {
    // Seed 35 deals 21 of these 22 tiles and leaves an S in the pool.
    await page.goto('/solo?vs=solitaire&testTiles=QUIZZEDATILESTARINGODS&testSeed=35')
    await page.getByPlaceholder('Your name').fill('Keys')
    await page.getByRole('button', { name: 'GO!' }).click()
    const rack = page.locator('[data-testid=rack] [data-tile]')
    await expect(rack).toHaveCount(21)
    await expect(page.getByTestId('stat-pool')).toHaveText('1')

    const k = page.keyboard
    await k.type('quizzed')
    await k.press('ArrowLeft'); await k.press('ArrowLeft'); await k.press('ArrowDown'); await k.type('eat')
    await k.press('ArrowUp'); await k.press('ArrowRight'); await k.type('tiles')
    await k.press('ArrowLeft'); await k.press('ArrowDown'); await k.type('star')
    await k.press('ArrowUp'); await k.press('ArrowRight'); await k.type('ring')
    await k.press('ArrowLeft'); await k.press('ArrowDown'); await k.type('god')
    await expect(rack).toHaveCount(0)

    await expect(page.getByRole('button', { name: 'DRAW!' })).toBeVisible()
    await k.press('Enter')
    await expect(rack).toHaveCount(1)
    await expect(page.getByTestId('stat-pool')).toHaveText('0')
    await k.type('s')
    await k.press('Enter') // DONE!

    await expect(page.getByTestId('result-title')).toHaveText('Solved!')
    // QUIZZED, EAT, TILES, STAR, RING, GODS: 27 letters / 6 words = 4.5 → ×1.375
    await expect(page.getByTestId('score-breakdown')).toContainText('Avg word 4.5 letters → ×1.38')
    await expect(page.getByTestId('score-breakdown')).toContainText('Swaps (0)0')
  })
})
