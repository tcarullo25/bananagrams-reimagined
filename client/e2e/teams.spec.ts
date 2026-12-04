import { devices, expect, test, type Browser, type Page } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'runs on the phone project only')

const CELL = 48
// 4 players × 7 A's, empty pool. Each team's 14 tiles form one staircase of "AA" words.
const TILES = 'A'.repeat(28)
const STAIRS: [number, number][] = [
  [-3, -3], [-2, -3], [-2, -2], [-1, -2], [-1, -1], [0, -1], [0, 0],
  [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3],
]

const phone = async (browser: Browser) => (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
const rack = (p: Page) => p.locator('[data-testid=rack] [data-tile]')
/**
 * Screen point of a grid cell. Measured from a tile already on the grid when there is one: the grid
 * area changes height when the rack wraps to another row, but placed tiles don't move.
 */
const center = async (p: Page, x: number, y: number) => {
  const anchor = p.locator('[data-testid=grid] [data-tile]').first()
  if (await anchor.count()) {
    const [ax, ay] = (await anchor.getAttribute('data-cell'))!.split(',').map(Number)
    const b = (await anchor.boundingBox())!
    return { x: b.x + b.width / 2 + (x - ax) * CELL, y: b.y + b.height / 2 + (y - ay) * CELL }
  }
  const g = (await p.getByTestId('grid').boundingBox())!
  return { x: g.x + g.width / 2 + x * CELL, y: g.y + g.height / 2 + y * CELL }
}
async function placeAt(p: Page, x: number, y: number) {
  await rack(p).first().click()
  const c = await center(p, x, y)
  await p.mouse.click(c.x, c.y)
}

test('2v2 teams: shared grid, conflicts, pings, team win', async ({ browser }) => {
  test.setTimeout(120_000)
  const maya = await phone(browser)
  await maya.goto(`/join?testTiles=${TILES}`)
  await maya.getByLabel('Your name').fill('Maya')
  await maya.getByRole('button', { name: 'Create a room' }).click()
  const code = (await maya.getByTestId('room-code').getAttribute('data-code'))!
  const join = async (name: string) => {
    const p = await phone(browser)
    await p.goto(`/join/${code}`)
    await p.getByLabel('Your name').fill(name)
    await p.getByRole('button', { name: 'Join' }).click()
    return p
  }
  const leo = await join('Leo'), sam = await join('Sam'), ada = await join('Ada')

  // VIP turns on 2 teams and arranges Maya + Leo vs Sam + Ada.
  await maya.getByRole('button', { name: '2 teams' }).click()
  await expect(maya.getByTestId('lobby-teams')).toBeVisible()
  for (const [name, team] of [['Leo', 1], ['Maya', 1], ['Sam', 2], ['Ada', 2]] as const) {
    const move = maya.getByRole('button', { name: `Move ${name} to team ${team}` })
    if (await move.count()) await move.click()
  }
  await expect(maya.getByTestId('lobby-team-1')).toContainText('Leo')
  await expect(maya.getByTestId('lobby-team-1')).toContainText('Maya')
  await expect(ada.getByTestId('lobby-team-2')).toContainText('Sam')
  await maya.getByRole('button', { name: 'More options' }).click()
  await maya.getByRole('slider', { name: 'Starting tiles' }).focus()
  await maya.keyboard.press('Home')
  await maya.getByRole('button', { name: /^2 letters/ }).click()
  await maya.getByRole('button', { name: 'GO!' }).click()
  for (const p of [maya, leo, sam, ada]) await expect(rack(p)).toHaveCount(7)

  // Maya lays the first half of the staircase; Leo sees it on the shared grid.
  for (const [x, y] of STAIRS.slice(0, 7)) await placeAt(maya, x, y)
  await expect(leo.locator('[data-testid=grid] [data-tile]')).toHaveCount(7)
  await expect(maya.getByTestId('rack-count')).toContainText('waiting for your team (7 left)')
  await expect(maya.getByRole('button', { name: 'DONE!' })).toBeDisabled()

  // Edge case 9: Leo aims at a cell Maya already filled.
  const tile = await rack(leo).first().boundingBox()
  const taken = await center(leo, 0, 0)
  await leo.mouse.move(tile!.x + 20, tile!.y + 20)
  await leo.mouse.down()
  for (let s = 1; s <= 10; s++) await leo.mouse.move(tile!.x + (taken.x - tile!.x) * s / 10, tile!.y + (taken.y - tile!.y) * s / 10)
  await leo.mouse.up()
  await expect(leo.getByRole('status').filter({ hasText: 'That spot is taken' })).toBeVisible()

  // Edge case 10: Leo takes back a tile Maya placed: it lands on Leo's rack, not Maya's.
  const mayas = await center(leo, 0, 0)
  await leo.mouse.click(mayas.x, mayas.y)
  await leo.getByTestId('rack').click({ position: { x: 10, y: 10 } })
  await expect(rack(leo)).toHaveCount(8)
  await expect(rack(maya)).toHaveCount(0)

  // Pings stay in the team; "Look here" marks the cell for teammates.
  await sam.getByRole('button', { name: 'Need a vowel' }).click()
  await expect(ada.getByRole('status').filter({ hasText: 'Sam needs a vowel!' })).toBeVisible()
  await maya.getByRole('button', { name: 'Look here' }).click()
  const spot = await center(maya, 2, 2)
  await maya.mouse.click(spot.x, spot.y)
  await expect(leo.getByTestId('look-here')).toHaveAttribute('data-cell', '2,2')
  await expect(sam.getByTestId('look-here')).toHaveCount(0)

  // Leo puts Maya's tile back and finishes the staircase; the team is done.
  for (const [x, y] of [STAIRS[6], ...STAIRS.slice(7)]) await placeAt(leo, x, y)
  await expect(rack(leo)).toHaveCount(0)
  await leo.getByRole('button', { name: 'DONE!' }).click()

  await expect(maya.getByTestId('result-title')).toHaveText('Your team wins!')
  await expect(leo.getByTestId('result-title')).toHaveText('Your team wins!')
  await expect(sam.getByTestId('result-title')).toHaveText('Team 1 (Maya & Leo) wins')
})
