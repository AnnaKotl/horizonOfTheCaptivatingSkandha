import { test as base, expect } from '@playwright/test'
export { expect }
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const unexpected: string[] = []
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin === baseURL && route.request().method() === 'GET') {
        return route.continue()
      }
      unexpected.push(url.origin)
      return route.abort()
    })
    page.on('pageerror', (error) => unexpected.push(error.name))
    page.on('console', (message) => {
      if (message.type() === 'error') unexpected.push(message.text())
    })
    await use(page)
    expect(unexpected).toEqual([])
  },
})
