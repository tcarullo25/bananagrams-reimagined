import { expect, test } from '@playwright/test'

// Keyboard play is for PCs; phones don't show the cursor until a key is pressed.
test.skip(({ isMobile }) => isMobile, 'desktop only')

test('solve a game using only the keyboard', async ({ page }) => {
  await page.goto('/solo?testTiles=QUIZZED')
  await expect(page.getByRole('button', { name: 'GO!' })).toBeFocused()
  await page.keyboard.press('Enter')
  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(7)
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-cell', '0,0')

  await page.keyboard.type('quizzex')
  await expect(page.getByRole('status').filter({ hasText: 'No X on your rack.' })).toBeVisible()
  await page.keyboard.press('Backspace') // the X failed, so this takes back the E
  await expect(page.getByTestId('cursor')).toHaveAttribute('data-cell', '5,0')
  await expect(rack).toHaveCount(2)
  await page.keyboard.type('ed')
  await expect(rack).toHaveCount(0)
  await expect(page.locator('[data-testid=grid] [data-cell="6,0"]')).toHaveAttribute('data-letter', 'D')

  await page.keyboard.press('Enter') // DONE!
  await expect(page.getByText('Solved!')).toBeVisible()
  await page.keyboard.press('Enter') // Play again has focus
  await expect(rack).toHaveCount(7)
})

test('cursor movement, direction, delete, help and swap', async ({ page }) => {
  await page.goto('/solo')
  await page.getByRole('button', { name: 'GO!' }).click()
  const rack = page.locator('[data-testid=rack] [data-tile]')
  await expect(rack).toHaveCount(21)
  const cursor = page.getByTestId('cursor')

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown') // turns the cursor down
  await expect(cursor).toHaveAttribute('data-dir', 'down')
  await expect(cursor).toHaveAttribute('data-cell', '1,0')
  await page.keyboard.press('ArrowDown') // now moves
  await expect(cursor).toHaveAttribute('data-cell', '1,1')
  await page.keyboard.press(' ')
  await expect(cursor).toHaveAttribute('data-dir', 'across')
  await page.keyboard.press(' ')
  await expect(cursor).toHaveAttribute('data-dir', 'down')

  // Type the first rack letter, step back up, and Delete it.
  const letter = (await rack.first().getAttribute('data-letter'))!
  await page.keyboard.press(letter.toLowerCase())
  await expect(cursor).toHaveAttribute('data-cell', '1,2')
  await expect(rack).toHaveCount(20)
  await page.keyboard.press('Backspace') // steps back onto it and takes it back
  await expect(rack).toHaveCount(21)
  await expect(cursor).toHaveAttribute('data-cell', '1,1')

  // Clicking a cell moves the cursor there.
  const grid = (await page.getByTestId('grid').boundingBox())!
  const c = await cursor.boundingBox()
  await page.mouse.click(c!.x + c!.width / 2 + 3 * c!.width, c!.y + c!.height / 2)
  await expect(cursor).toHaveAttribute('data-cell', '4,1')
  expect(grid.width).toBeGreaterThan(0)

  // ? shows the shortcuts.
  await page.keyboard.press('?')
  await expect(page.getByTestId('key-help')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('key-help')).toHaveCount(0)

  // Shift+letter asks to swap; Enter confirms.
  await page.keyboard.press(`Shift+${letter.toUpperCase()}`)
  await expect(page.getByRole('dialog', { name: `Swap ${letter}?` })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(rack).toHaveCount(23)
  await expect(page.getByTestId('stat-pool')).toHaveText('121')
})
