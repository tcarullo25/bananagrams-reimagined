import { devices, expect, test, type Browser, type Page } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'runs on the phone project only (it opens its own TV)')

/**
 * A stand-in for Chrome's Presentation API (the Cast menu): records the address it was asked to show,
 * then connects, or fails the way Chrome does (`__cast.fail`: NotAllowedError = picker closed).
 */
const FAKE_CAST = () => {
  const w = window as unknown as Record<string, unknown>
  const cast = { urls: [] as string[], fail: null as string | null }
  w.__cast = cast
  class Connection {
    state = 'connected'
    onconnect: (() => void) | null = null
    onclose: (() => void) | null = null
    onterminate: (() => void) | null = null
    terminate() { this.state = 'terminated'; this.onterminate?.() }
  }
  w.PresentationRequest = class {
    constructor(private urls: string[]) {}
    getAvailability() { return Promise.resolve({ value: true, onchange: null }) }
    start() {
      cast.urls.push(this.urls[0])
      return cast.fail ? Promise.reject(new DOMException('no', cast.fail)) : Promise.resolve(new Connection())
    }
  }
}

async function phoneInRoom(browser: Browser, withCast: boolean) {
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage()
  if (withCast) await page.addInitScript(FAKE_CAST)
  await page.goto('/join')
  await page.getByLabel('Your name').fill('Maya')
  await page.getByRole('button', { name: 'Create a room' }).click()
  const code = (await page.getByTestId('room-code').getAttribute('data-code'))!
  return { page, code }
}

const castUrls = (page: Page) => page.evaluate(() => (window as unknown as { __cast: { urls: string[] } }).__cast.urls)

test('Show on a TV casts the room to /host?room=CODE, which shows that room; Stop ends it', async ({ browser, baseURL }) => {
  const { page, code } = await phoneInRoom(browser, true)
  const button = page.getByTestId('cast-tv')
  await expect(button).toHaveText('Show on a TV')
  await button.click()
  await expect(button).toHaveText('Stop showing on the TV')
  expect(await castUrls(page)).toEqual([`${baseURL}/host?room=${code}`])

  // What the TV opens: the same room, as the TV, with Maya in it (no new room).
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await tv.goto(`/host?room=${code}`)
  await expect(tv.getByTestId('tv-code')).toHaveText(code)
  await expect(tv.getByTestId('tv-lobby-players')).toContainText('Maya')
  // Real Chrome with no cast devices nearby: no button on the TV page.
  await expect(tv.getByTestId('cast-tv')).toHaveCount(0)

  await button.click()
  await expect(button).toHaveText('Show on a TV')
})

test('closing the device picker is quiet; a real failure says so', async ({ browser }) => {
  const { page } = await phoneInRoom(browser, true)
  await page.evaluate(() => { (window as unknown as { __cast: { fail: string } }).__cast.fail = 'NotAllowedError' })
  await page.getByTestId('cast-tv').click()
  await expect(page.getByTestId('cast-tv')).toHaveText('Show on a TV')
  await expect(page.getByRole('status').filter({ hasText: "Couldn't reach the TV" })).toHaveCount(0)

  await page.evaluate(() => { (window as unknown as { __cast: { fail: string } }).__cast.fail = 'NotFoundError' })
  await page.getByTestId('cast-tv').click()
  await expect(page.getByRole('status').filter({ hasText: "Couldn't reach the TV" })).toBeVisible()
})

test('no cast support or no TV nearby: no button', async ({ browser }) => {
  const { page } = await phoneInRoom(browser, false)
  await expect(page.getByText('Share invite link')).toBeVisible()
  await expect(page.getByTestId('cast-tv')).toHaveCount(0)
})

test('a laptop on /host can cast its own room to the TV from the header', async ({ browser, baseURL }) => {
  const laptop = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await laptop.addInitScript(FAKE_CAST)
  await laptop.goto('/host')
  const code = (await laptop.getByTestId('tv-code').textContent())!.trim()
  await laptop.getByRole('button', { name: 'Show on a TV' }).click()
  await expect(laptop.getByRole('button', { name: 'Stop showing on the TV' })).toHaveAttribute('aria-pressed', 'true')
  expect(await castUrls(laptop)).toEqual([`${baseURL}/host?room=${code}`])
})
