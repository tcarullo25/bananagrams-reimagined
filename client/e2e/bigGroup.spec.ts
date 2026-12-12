import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr'
import { devices, expect, test } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'runs on the phone project only (it opens its own TV)')

/** A player with no browser: joins over SignalR and remembers the rack the round deals it. */
async function guest(code: string, name: string) {
  const conn: HubConnection = new HubConnectionBuilder().withUrl('http://localhost:5199/hub').configureLogging(LogLevel.Warning).build()
  let rack: { id: number }[] = []
  conn.on('RoundStarted', (snap: { game?: { yourRack?: { id: number }[] } }) => { rack = snap.game?.yourRack ?? [] })
  await conn.start()
  await conn.invoke('JoinRoom', code, name, 'Player', null)
  return { conn, rack: () => rack }
}

test('a big group: 12 players, sizes up front, the TV shows the top 8 and lists the rest', async ({ browser }) => {
  test.setTimeout(90_000)
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto('/host')
  const code = (await tv.getByTestId('tv-code').textContent())!.trim()

  const maya = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  await maya.goto(`/join/${code}`)
  await maya.getByLabel('Your name').fill('Maya')
  await maya.getByRole('button', { name: 'Join' }).click()
  const guests = []
  for (let i = 1; i <= 11; i++) guests.push(await guest(code, `P${i}`))

  await expect(maya.getByText('(12/30)')).toBeVisible()
  await expect(maya.getByTestId('big-group')).toContainText('Big group of 12: 11 tiles each and 84 in the pool (about 7 DRAWs)')
  await expect(maya.getByText('A big group? Try teams')).toBeVisible()
  await maya.getByRole('button', { name: 'More options' }).click()
  // Two sets for 12 players: hands lock at 24 (288 / 12).
  await expect(maya.getByRole('slider', { name: 'Starting tiles' })).toHaveAttribute('max', '24')
  await expect(maya.getByText('2 tile sets of 144')).toBeVisible()

  await maya.getByRole('button', { name: 'GO!' }).click()
  await expect(maya.locator('[data-testid=rack] [data-tile]')).toHaveCount(11)
  await expect(tv.getByTestId('tv-pool')).toHaveText('84')
  await expect(tv.locator('[data-testid^=tv-panel-]')).toHaveCount(8)
  await expect(tv.locator('[data-testid^=tv-other-]')).toHaveCount(4)

  // The last guest pulls ahead: within a couple of seconds it gets a panel.
  const last = guests[10]
  await expect.poll(() => last.rack().length).toBe(11)
  await expect(tv.getByTestId('tv-other-P11')).toBeVisible()
  await last.conn.invoke('PlaceTile', 'a1', last.rack()[0].id, 0, 0)
  await last.conn.invoke('PlaceTile', 'a2', last.rack()[1].id, 1, 0)
  await expect(tv.getByTestId('tv-panel-P11')).toContainText('9 left', { timeout: 5000 })
  await expect(tv.locator('[data-testid^=tv-panel-]')).toHaveCount(8)
  await tv.screenshot({ path: test.info().outputPath('tv.png') })

  for (const g of guests) await g.conn.stop()
})
