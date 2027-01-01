import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:8788'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: true,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview',
    url: baseURL,
    reuseExistingServer: false,
    env: {
      X_LOCAL_OBSERVABILITY: 'false',
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
    },
    timeout: 30_000,
  },
})
