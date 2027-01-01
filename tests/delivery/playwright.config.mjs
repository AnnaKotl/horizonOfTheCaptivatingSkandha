import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: '.',
  workers: 1,
  forbidOnly: true,
  timeout: 90000,
  reporter: 'list',
  use: { serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' },
})
