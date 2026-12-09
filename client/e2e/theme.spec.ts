import { expect, test, type Page } from '@playwright/test'

// Test seed 5880 deals the tiles PENGUIN to you and XXXXXXX to the Easy CPU (which can't finish), pool 0.
const DEAL = '/solo?vs=theme&testTiles=PENGUINXXXXXXX&testSeed=5880'

/** Theme Race against the CPU on this theme, needing one theme word; then lay PENGUIN across. */
async function layPenguin(page: Page, theme: string) {
  await page.goto(DEAL)
  await expect(page.getByRole('radio', { name: /Theme Race/ })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: theme, exact: true }).click()
  const words = page.getByRole('slider', { name: 'Theme words needed' })
  await words.focus()
  await page.keyboard.press('Home') // 1
  await expect(page.getByTestId('theme-words')).toHaveText('1')
  await page.getByRole('button', { name: /^Easy/ }).click()
  await page.getByRole('button', { name: 'GO!' }).click()

  await expect(page.getByTestId('theme-name')).toHaveText(theme)
  await expect(page.getByTestId('theme-count')).toHaveText('0/1')
  const grid = (await page.getByTestId('grid').boundingBox())!
  for (const [i, letter] of [...'PENGUIN'].entries()) {
    await page.locator(`[data-testid=rack] [data-letter="${letter}"]`).first().click()
    await page.mouse.click(grid.x + grid.width / 2 + (i - 3) * 48, grid.y + grid.height / 2)
  }
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(0)
}

test('the theme picker shows each theme with example words', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Play solo' }).click()
  await page.getByRole('link', { name: /Theme Race/ }).click()
  await expect(page.getByRole('button', { name: 'Holidays', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('theme-note')).toContainText('SNOW')
  await page.getByRole('button', { name: /Surprise me/ }).click()
  await expect(page.getByTestId('theme-note')).toContainText('different theme every round')
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('button', { name: 'DRAW and DONE' }).click()
  await expect(page.getByText('no DRAW until your grid is on theme')).toBeVisible()
})

test('an on-theme grid wins, with its theme words marked', async ({ page }) => {
  await layPenguin(page, 'Animals')
  await expect(page.getByTestId('theme-count')).toHaveText('1/1')
  await expect(page.locator('[data-testid=grid] [data-letter="P"] [data-word=theme]')).toHaveCount(1)
  await page.getByRole('button', { name: 'DONE!' }).click()
  await expect(page.getByTestId('result-title')).toHaveText('You win!')
  await expect(page.getByTestId('result-words')).toContainText('✦ PENGUIN')
  await expect(page.getByTestId('result-theme')).toContainText('Most on theme: You')
})

test('an off-theme grid waits for theme words', async ({ page }) => {
  await layPenguin(page, 'Food')
  await expect(page.getByTestId('theme-count')).toHaveText('0/1')
  const done = page.getByRole('button', { name: 'DONE!' })
  await expect(done).toBeDisabled()
  await expect(done).toContainText('1 more Food word')
  await expect(page.getByTestId('rack-count')).toContainText('1 more Food word')
})

test('an online room can switch to Theme Race in the lobby', async ({ page }) => {
  await page.goto('/join?theme=1')
  await page.getByLabel('Your name').fill('Maya')
  await page.getByRole('button', { name: 'Create a Theme Race room' }).click()
  await expect(page.getByRole('button', { name: 'Theme', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Holidays', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Spooky', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Spooky', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Race', exact: true }).click()
  await expect(page.getByTestId('themes-loading').or(page.getByRole('button', { name: 'Spooky', exact: true }))).toHaveCount(0)
})
