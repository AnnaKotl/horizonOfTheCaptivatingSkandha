import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:18788'
export default defineConfig({
  testDir: '../e2e',
  testMatch: 'discovery.spec.ts',
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  metadata: { fixture: true },
  use: { baseURL, serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' },
  webServer: {
    cwd: process.cwd(),
    command:
      'node_modules/.bin/wrangler pages dev tmp/discovery --ip 127.0.0.1 --port 18788 --inspector-port 19229 --compatibility-date 2026-12-01 --show-interactive-dev-session=false',
    url: baseURL,
    reuseExistingServer: false,
    env: { X_LOCAL_OBSERVABILITY: 'false', WRANGLER_SEND_METRICS: 'false' },
  },
})
