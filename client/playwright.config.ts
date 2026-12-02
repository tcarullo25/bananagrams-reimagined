import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests against the real .NET server serving the built client.
 * Run `npm run build` first (it writes into the server's wwwroot), then `npm run e2e`.
 * The server is started with test tile sets enabled so games can be solved deterministically.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:5199', trace: 'off' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'dotnet run --project ../src/TileParty.Server --no-launch-profile',
    url: 'http://localhost:5199/healthz',
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    // CPU players think 50× faster so race tests finish in seconds.
    env: { ASPNETCORE_URLS: 'http://localhost:5199', TileParty__AllowTestTiles: 'true', TileParty__BotSpeedMultiplier: '0.02' },
  },
})
