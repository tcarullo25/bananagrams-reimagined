import { expect, test } from '@playwright/test'

test('installable: manifest and icons are served', async ({ page, request }) => {
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  const manifest = await res.json()
  expect(manifest.display).toBe('standalone')
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true)
  await page.goto('/')
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest')
})

test('how to play walks through the rules', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'How to play' }).click()
  await expect(page.getByTestId('how-title')).toHaveText('Use every tile')
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByTestId('how-title')).toHaveText('Pool low? DONE!')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByTestId('how-title')).toHaveText('Stuck? SWAP')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('link', { name: "Let's play" }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('settings remember sound and name on this device', async ({ page }) => {
  await page.goto('/settings')
  const soundSwitch = page.getByRole('switch', { name: 'Sound effects' })
  await expect(soundSwitch).toHaveAttribute('aria-checked', 'false')
  await soundSwitch.click()
  await page.getByLabel('Your name').fill('Maya')
  await page.getByLabel('Your name').blur()
  await page.reload()
  await expect(page.getByRole('switch', { name: 'Sound effects' })).toHaveAttribute('aria-checked', 'true')
  await page.goto('/join')
  await expect(page.getByLabel('Your name')).toHaveValue('Maya')
})

test('unknown pages say so', async ({ page }) => {
  await page.goto('/nope/not-here')
  await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible()
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByText('Tile Party').first()).toBeVisible()
})

test('home starts with two choices, each opening its ways to play', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Play' }).getByRole('button')).toHaveText(['Play solo', 'Play with friends'])
  await expect(page.getByRole('link', { name: /Race the CPU/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Play solo' }).click()
  await expect(page.getByRole('navigation', { name: 'Play solo' }).getByRole('link')).toHaveCount(4) // clock, CPU, Theme Race, Solitaire
  await page.goBack() // the open menu is in the URL, so Back closes it
  await expect(page.getByRole('button', { name: 'Play with friends' })).toBeVisible()

  await page.getByRole('button', { name: 'Play with friends' }).click()
  await page.getByRole('link', { name: /Join or start a room/ }).click()
  await expect(page).toHaveURL(/\/join$/)
  // The join screen's Back returns to the friends menu.
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('link', { name: /Use this screen as the TV/ })).toBeVisible()
})
