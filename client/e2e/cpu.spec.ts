import { expect, test } from '@playwright/test'

test('race a Hard CPU from the landing page; an idle human loses', async ({ page }) => {
  // Under the default 3-letter minimum a CPU needs ~30 s at test speed to empty the pool.
  test.setTimeout(120_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Play solo' }).click()
  await page.getByRole('link', { name: /Race the CPU/ }).click()
  await expect(page.getByRole('radio', { name: /Race the CPU/ })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: /^Hard/ }).click()
  await page.getByRole('button', { name: 'GO!' }).click()

  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(21)
  const opponents = page.getByTestId('opponents')
  await expect(opponents).toContainText('CPU')

  // The CPU builds and draws; each of its Draws hands us a tile too.
  await expect.poll(() => rack.count(), { timeout: 30_000 }).toBeGreaterThan(21)
  const draw = page.getByRole('button', { name: 'DRAW!' })
  await expect(draw).toBeDisabled() // our rack isn't empty
  // Greyed out, but a tap says what it's waiting for (force: Playwright won't click an aria-disabled button).
  await draw.click({ force: true })
  await expect(page.getByRole('status').filter({ hasText: 'Place all your tiles first.' })).toBeVisible()

  await expect(page.getByTestId('result-title')).toHaveText(/wins$/, { timeout: 100_000 })
  await expect(page.getByTestId('result-standings')).toContainText('finished')
  await expect(page.getByTestId('result-standings')).toContainText(/You\s*\d+ left/)
})

test('pick two Easy CPUs; both show up as opponents', async ({ page }) => {
  await page.goto('/solo?vs=cpu')
  await page.getByRole('button', { name: '2 CPUs', exact: true }).click()
  await page.getByRole('button', { name: /^Easy/ }).click()
  await page.getByRole('button', { name: 'GO!' }).click()
  await expect(page.locator('[data-testid=opponents] > div')).toHaveCount(2)
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(21)
  await expect(page.getByTestId('stat-pool')).toHaveText(/^\d+$/)
})

test('choose starting tiles and pool size for a CPU race', async ({ page }) => {
  await page.goto('/solo?vs=cpu')
  await page.getByRole('button', { name: 'More options' }).click()
  const hand = page.getByRole('slider', { name: 'Starting tiles' })
  await hand.focus()
  await page.keyboard.press('Home')               // 7
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('hand-size')).toHaveText('10')
  await expect(page.getByTestId('pool-size')).toHaveText('124') // all 144: 144 - 10 × 2
  await expect(page.getByRole('slider', { name: 'Pool size' })).toHaveAttribute('max', '124')

  const pool = page.getByRole('slider', { name: 'Pool size' })
  await pool.focus()
  await page.keyboard.press('Home')               // 0
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight') // step 2
  await expect(page.getByTestId('pool-size')).toHaveText('20')

  await page.getByRole('button', { name: 'GO!' }).click()
  await expect(page.locator('[data-testid=rack] [data-tile]')).toHaveCount(10)
  await expect(page.getByTestId('stat-pool')).toHaveText(/^(20|18|16)$/) // the CPU may already have drawn
})
