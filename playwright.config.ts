import { defineConfig, devices } from '@playwright/test'

const base = process.env.STICKER_BASE || '/'
const port = process.env.PORT || 4173
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  workers: 2,
  use: { baseURL: `http://127.0.0.1:${port}${base}`, trace: 'retain-on-failure' },
  webServer: {
    command: 'node scripts/preview.mjs',
    url: `http://127.0.0.1:${port}${base}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['iPhone 13'], testMatch: /photo\.spec\.ts/ },
    { name: 'firefox', use: devices['Desktop Firefox'], testMatch: /photo\.spec\.ts/ },
    { name: 'webkit', use: devices['Desktop Safari'], testMatch: /photo\.spec\.ts/ },
  ],
})
