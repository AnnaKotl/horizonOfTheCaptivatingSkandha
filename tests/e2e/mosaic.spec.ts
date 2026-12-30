import { test, expect } from './local'
import { home, locales, casePath } from '../../src/domain/routes'

const current = '.screen-area [data-shot]:not([inert])'
for (const locale of locales) {
  test(
    locale + ' opens every tile at its visible frame and returns to the same position',
    async ({ page }) => {
      await page.setViewportSize({ width: 1175, height: 770 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(home(locale) + '#work')
      await page.evaluate(() => document.fonts.ready)
      const links = page.locator('.mosaic a:visible')
      await expect(links).toHaveCount(19)
      const paths = new Set<string>()
      for (const source of await links.all()) {
        await source.focus()
        await expect(source).toHaveClass(/loaded/)
        const { key, href, y } = await source.evaluate((el) => ({
          key: el.dataset.current!,
          href: el.getAttribute('href')!,
          y: scrollY,
        }))
        paths.add(href)
        await page.keyboard.press('Enter')
        await expect(page.locator('#work h2#case-name')).toBeFocused()
        await expect(page).toHaveURL(href)
        await expect(page.locator(current)).toHaveAttribute('data-shot', key)
        await page.keyboard.press('Escape')
        await expect(source).toBeFocused()
        expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1)
      }
      expect(paths.size).toBe(6)
    },
  )
  test.describe(locale + ' static routes', () => {
    test.use({ javaScriptEnabled: false })
    test(
      locale + ' exposes the six direct routes and the correct store links without JS',
      async ({ page: p }) => {
        await p.goto(home(locale))
        const paths = await p
          .locator('.project-list a')
          .evaluateAll((links) => links.map((link) => link.getAttribute('href')!))
        expect(new Set(paths).size).toBe(6)
        for (const path of paths) {
          await p.goto(path)
          await expect(p.locator('main h1')).toBeVisible()
          await expect(p.locator('.outcome').first()).toBeVisible()
          await expect(p.locator('.study-head')).toContainText(
            path.includes('caviar-berry') ? 'Freelance' : 'Echocode',
          )
          if (path === casePath(locale, 'bokko')) {
            await expect(p.locator('.platforms a')).toHaveCount(6)
            await expect(p.locator('.platforms a[href^="https://apps.apple.com/"]')).toHaveCount(2)
            await expect(p.locator('.platforms a[href^="https://play.google.com/"]')).toHaveCount(2)
          }
          if (path === casePath(locale, 'showroomer'))
            await expect(p.locator('.outlets')).toHaveCount(0)
          expect(await p.locator('.frame-links a').count()).toBeGreaterThan(1)
        }
      },
    )
  })
}
test('keyboard focus and hover brighten only the matching group', async ({ page }) => {
  await page.goto('/#work')
  const group = page.locator('[data-piece="bokko"]')
  await group.first().hover()
  await expect(page.locator('.tile.highlight')).toHaveCount(4)
  await expect(group.last().locator('.film')).toHaveCSS('opacity', '1')
  await page.mouse.move(0, 0)
  await expect(page.locator('.tile.highlight')).toHaveCount(0)
  await page.locator('[data-piece="alpaca-expo"]').first().focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-piece="alpaca-expo"].highlight')).toHaveCount(3)
  await expect(group.last().locator('.film')).toHaveCSS('opacity', '0.885')
})
test('coasting keeps the scroll offset even when the grid is pinned', async ({ page }) => {
  await page.setViewportSize({ width: 1175, height: 770 })
  await page.goto('/#work')
  await page.locator('.coasting').waitFor()
  await page.evaluate(() => window.scrollBy(0, 134))
  const source = page.locator('#alpaca-expo-entry-expo-mob')
  await expect(source).toHaveAttribute('data-current', 'reasons')
  await source.evaluate(async (el) => {
    await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
  })
  const y = await page.evaluate(() => scrollY)
  const box = (await source.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator(current)).toHaveAttribute('data-shot', 'reasons')
  await page.goBack()
  await expect(source).toBeFocused()
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1)
  await page.evaluate(() => window.scrollBy(0, -134))
  await expect(source).toHaveAttribute('data-current', 'expo-mob')
})
test('resizing a desktop-only entry returns to the same mobile project', async ({ page }) => {
  await page.goto('/#work')
  await page.locator('#bokko-entry-orders').click()
  await expect(page.locator('#work #case-name')).toHaveText('Bokko')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Escape')
  await expect(page.locator('.tile:visible')).toHaveCount(6)
  const mobile = page.locator('#bokko-entry-home')
  await expect(mobile).toBeFocused()
  await expect(mobile).toBeInViewport()
})
