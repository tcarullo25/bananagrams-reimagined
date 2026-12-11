import { devices, expect, test, type Browser, type Page } from '@playwright/test'

// Several phones in one test; run it once (phone project), not once per project.
test.skip(({ isMobile }) => !isMobile, 'runs on the phone project only')

const CELL = 48
// 36 A's: 4 players × 7 + a pool of 8. "AA" is a word, so a staircase of A's is always a valid grid.
const TILES = 'A'.repeat(36)
const STAIRS = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]]

async function phone(browser: Browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  return ctx.newPage()
}

async function placeAt(page: Page, x: number, y: number) {
  const grid = (await page.getByTestId('grid').boundingBox())!
  await page.locator('[data-testid=rack] [data-tile]').first().click()
  await page.mouse.click(grid.x + grid.width / 2 + x * CELL, grid.y + grid.height / 2 + y * CELL)
}

const rack = (page: Page) => page.locator('[data-testid=rack] [data-tile]')

test('four players: create, join by code and link, play a full round to a winner, reconnect mid-round', async ({ browser }) => {
  test.setTimeout(90_000)

  // Maya creates the room.
  const maya = await phone(browser)
  await maya.goto(`/join?testTiles=${TILES}`)
  await maya.getByLabel('Your name').fill('Maya')
  await maya.getByRole('button', { name: 'Create a room' }).click()
  await expect(maya.getByTestId('room-code')).toBeVisible()
  const code = (await maya.getByTestId('room-code').getAttribute('data-code'))!
  expect(code).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/)

  // Leo types the code; Sam and Ada follow the invite link.
  const leo = await phone(browser)
  await leo.goto('/join')
  await leo.getByLabel('Your name').fill('Leo')
  await leo.getByLabel('Room code').fill(code.toLowerCase())
  await leo.getByRole('button', { name: 'Join' }).click()
  const others = [leo]
  for (const name of ['Sam', 'Ada']) {
    const p = await phone(browser)
    await p.goto(`/join/${code}`)
    await p.getByLabel('Your name').fill(name)
    await p.getByRole('button', { name: 'Join' }).click()
    others.push(p)
  }
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(4)
  await expect(leo.getByTestId('waiting-vip')).toHaveText('Waiting for Maya to start…')

  // Maya (VIP) picks 7 tiles each and 2-letter words; everyone sees the settings.
  await maya.getByRole('button', { name: 'More options' }).click()
  await maya.getByRole('slider', { name: 'Starting tiles' }).focus()
  await maya.keyboard.press('Home')
  await expect(maya.getByTestId('hand-size')).toHaveText('7')
  await maya.getByRole('button', { name: /^2 letters/ }).click()
  await expect(leo.getByTestId('hand-size')).toHaveText('7')
  await expect(leo.getByRole('button', { name: /^2 letters/ })).toHaveAttribute('aria-pressed', 'true')
  await maya.getByRole('button', { name: 'GO!' }).click()

  for (const p of [maya, ...others]) await expect(rack(p)).toHaveCount(7)
  await expect(maya.getByTestId('stat-pool')).toHaveText('8')
  await expect(maya.getByTestId('opponents').locator('> *')).toHaveCount(3)

  // Maya builds a staircase and draws: everyone gets a tile.
  for (const [x, y] of STAIRS.slice(0, 7)) await placeAt(maya, x, y)
  await expect(rack(maya)).toHaveCount(0)
  await maya.getByRole('button', { name: 'DRAW!' }).click()
  for (const p of [maya, ...others]) await expect(rack(p)).toHaveCount(p === maya ? 1 : 8)
  await expect(leo.getByRole('status').filter({ hasText: 'Maya DRAW! Everyone +1' })).toBeVisible()
  await expect(leo.getByTestId('opponent-Maya').getByTestId('opponent-rack')).toHaveText('1')

  // Leo's page reloads mid-round: same seat, same rack, and he can keep playing.
  await placeAt(leo, 0, 0)
  await expect(rack(leo)).toHaveCount(7)
  await leo.reload()
  await expect(rack(leo)).toHaveCount(7)
  await expect(leo.locator('[data-testid=grid] [data-tile]')).toHaveCount(1)

  // Maya places, draws again (pool 4 = players), places the last tile, and the pool is empty: DONE!
  await placeAt(maya, ...(STAIRS[7] as [number, number]))
  await maya.getByRole('button', { name: 'DRAW!' }).click()
  await expect(rack(maya)).toHaveCount(1)
  await expect(maya.getByTestId('stat-pool')).toHaveText('0')
  await placeAt(maya, ...(STAIRS[8] as [number, number]))
  await maya.getByRole('button', { name: 'DONE!' }).click()

  await expect(maya.getByTestId('result-title')).toHaveText('You win!')
  for (const p of others) {
    await expect(p.getByTestId('result-title')).toHaveText('Maya wins')
    await expect(p.getByTestId('waiting-vip')).toContainText('Waiting for Maya')
  }
  await expect(leo.getByTestId('result-standings')).toContainText('You')

  // Next round: everyone is dealt in again.
  await maya.getByRole('button', { name: 'Next round' }).click()
  for (const p of [maya, ...others]) await expect(rack(p)).toHaveCount(7)
})

test('the VIP can remove a player; a late joiner waits for the next round', async ({ browser }) => {
  const join = async (name: string, path: string, button: string) => {
    const p = await phone(browser)
    await p.goto(path)
    await p.getByLabel('Your name').fill(name)
    await p.getByRole('button', { name: button }).click()
    return p
  }
  const maya = await join('Maya', '/join', 'Create a room')
  const code = (await maya.getByTestId('room-code').getAttribute('data-code'))!

  const sam = await join('Sam', `/join/${code}`, 'Join')
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(2)
  await maya.getByRole('button', { name: 'Remove Sam' }).click()
  // It asks first; Cancel keeps Sam.
  await maya.getByRole('button', { name: 'Cancel' }).click()
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(2)
  await maya.getByRole('button', { name: 'Remove Sam' }).click()
  await maya.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(sam.getByRole('heading', { name: 'You were removed' })).toBeVisible()
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(1)

  // Add a CPU, start, and someone joins mid-round.
  await maya.getByRole('button', { name: '1 CPU', exact: true }).click()
  await expect(maya.getByTestId('lobby-players').locator('li')).toHaveCount(2)
  await maya.getByRole('button', { name: 'GO!' }).click()
  await expect(rack(maya)).toHaveCount(21)
  const leo = await join('Leo', `/join/${code}`, 'Join')
  await expect(leo.getByTestId('waiting-next-round')).toBeVisible()
  await expect(leo.getByTestId('opponents')).toContainText('Maya')

  // Mid-round the VIP removes someone by tapping their card (it asks first).
  await maya.getByTestId('opponents').getByRole('button', { name: /Leo/ }).click()
  await expect(maya.getByRole('heading', { name: 'Remove Leo?' })).toBeVisible()
  await maya.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(leo.getByRole('heading', { name: 'You were removed' })).toBeVisible()
  await expect(maya.getByTestId('opponents')).not.toContainText('Leo')
})
