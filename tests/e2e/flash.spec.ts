import { expect, test } from './local'
import { alternate, home, locales } from '../../src/domain/routes'
import { copy, profile } from '../../src/content/profile'
import type { Page } from '@playwright/test'

async function end(page: Page) {
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
}
const bottom = async (page: Page) =>
  page.evaluate(() => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight))
const pixels = (page: Page) =>
  page
    .locator('.sky canvas')
    .first()
    .evaluate((el) => {
      const pixels = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 420, 264).data
      let hash = 0
      for (let i = 0; i < pixels.length; i += 31) hash = (hash * 31 + pixels[i]!) | 0
      return hash
    })

for (const locale of locales) {
  test(
    locale + ' loads the window on demand and keeps the bottom across languages',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const requests: string[] = []
      page.on('request', (r) => {
        if (/\/(window|flash)\./.test(r.url())) requests.push(r.url())
      })
      await page.goto(home(locale))
      await expect(page.locator('main > #personal + .flash:last-child')).toHaveCount(1)
      await expect(page.locator('main + footer .socials a')).toHaveCount(7)
      await expect(page.locator('footer [href^="mailto:"]')).toHaveAttribute(
        'href',
        'mailto:' + profile.email,
      )
      await expect(page.locator('footer img')).toHaveCount(2)
      await expect(page.locator('footer button')).toHaveCount(0)
      expect(requests).toEqual([])
      await end(page)
      const sky = page.getByRole('button', { name: copy[locale].landscape })
      await expect(sky).toBeVisible()
      await expect(page.locator('.flash .reveal')).toHaveCount(0)
      await expect.poll(() => bottom(page)).toBeLessThan(2)
      const length = await page.evaluate(() => history.length)
      const night = await pixels(page)
      await sky.press('Enter')
      const camp = await pixels(page)
      await sky.press('Space')
      const forest = await pixels(page)
      expect(new Set([night, camp, forest]).size).toBe(3)
      await sky.press('Enter')
      expect(await pixels(page)).toBe(night)
      expect(await page.evaluate(() => history.length)).toBe(length)
      await expect(page.locator('nav [href="#personal"]')).toHaveAttribute(
        'aria-current',
        'location',
      )
      await page.locator('header [hreflang]').click()
      await expect(page).toHaveURL(home(alternate(locale)) + '#personal')
      await expect.poll(() => bottom(page)).toBeLessThan(2)
      await page.locator('.to-top').click()
      await expect(page.locator('#top')).toBeFocused()
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await page.goBack()
      await expect.poll(() => bottom(page)).toBeLessThan(2)
      await page.goForward()
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    },
  )
}
test('container threshold, live resize and preserved window position', async ({ page }) => {
  await page.setViewportSize({ width: 1496, height: 700 })
  await page.goto('/')
  const scene = page.locator('.flash')
  await scene.evaluate((e) => e.scrollIntoView())
  await expect(scene).toHaveAttribute('data-ready', '')
  for (const w of [861, 860, 768, 390, 320, 1175, 1496]) {
    const size = await scene.evaluate((el, width) => {
      el.style.width = width + 'px'
      const image = el.querySelector('button')!.getBoundingClientRect()
      const code = el.querySelector('.source')!.getBoundingClientRect()
      return {
        width: image.width,
        ratio: image.width / image.height,
        large: code.x >= image.right - 1,
        h: code.height,
        step: parseFloat(getComputedStyle(el.querySelector('.source')!).lineHeight),
        overflow: document.documentElement.scrollWidth - innerWidth,
      }
    }, w)
    expect(size.width).toBeCloseTo(w > 860 ? w * 0.76 : w, 1)
    expect(size.ratio).toBeCloseTo(420 / 264, 2)
    expect(size.large).toBe(w > 860)
    expect(size.overflow).toBe(0)
    if (w >= 1175) expect(size.h / size.step).toBeGreaterThan(47)
    if (w <= 860) expect(size.step).toBeGreaterThanOrEqual(20)
    if (w <= 860) expect(size.h).toBeCloseTo(Math.min(168, Math.max(128, 0.22 * w)), 1)
  }
  await scene.evaluate((el) => scrollTo(0, scrollY + el.getBoundingClientRect().top - 85))
  await page.locator('header [hreflang]').click()
  await expect(page).toHaveURL('/en/#personal')
  await expect
    .poll(() => scene.evaluate((el) => Math.abs(el.getBoundingClientRect().top - 85)))
    .toBeLessThan(2)
  await expect(page.locator('.source')).toContainText('function lightGondor(time)')
})

test('visible motion pauses for dialogs and stops on system changes', async ({ page }) => {
  await page.goto('/')
  await end(page)
  await expect(page.locator('.sky')).toBeVisible()
  const first = await pixels(page)
  await page.locator('.sky').press('Enter')
  await expect.poll(() => pixels(page)).not.toBe(first)
  const modal = page.locator('#career dialog')
  await modal.evaluate((el) => (el as HTMLDialogElement).showModal())
  const paused = await pixels(page)
  await page.waitForTimeout(230)
  expect(await pixels(page)).toBe(paused)
  await modal.evaluate((el) => (el as HTMLDialogElement).close())
  await end(page)
  await expect.poll(() => pixels(page)).not.toBe(paused)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await end(page)
  await page.waitForTimeout(180)
  const still = await pixels(page)
  await page.waitForTimeout(250)
  expect(await pixels(page)).toBe(still)
})
for (const mode of ['saveData', 'canvas', 'lost']) {
  test(mode + ' retains the original static frame', async ({ page }) => {
    if (mode === 'saveData')
      await page.addInitScript(() =>
        Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
      )
    if (mode === 'canvas')
      await page.addInitScript(() =>
        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
      )
    await page.goto('/')
    await end(page)
    const button = page.locator('.sky')
    if (mode === 'lost') {
      await expect(button).toBeVisible()
      await button.locator('canvas').first().dispatchEvent('contextlost')
    }
    await expect(button).toBeHidden()
    await expect(page.locator('.flash img')).toBeVisible()
    await expect
      .poll(() =>
        page.locator('.flash img').evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBe(420)
  })
}
test.describe('without scripting', () => {
  test.use({ javaScriptEnabled: false })
  test('the window and contacts remain available', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.flash img')).toBeVisible()
    await expect(page.locator('.sky')).toBeHidden()
    await expect(page.locator('footer a')).toHaveCount(8)
    await page.locator('.to-top').click()
    await expect(page).toHaveURL('/#top')
  })
})

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('a tap changes the view, a cancelled gesture leaves it intact', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/en/')
    await end(page)
    const sky = page.locator('.sky')
    await expect(sky).toBeVisible()
    const before = await pixels(page)
    await sky.tap()
    const after = await pixels(page)
    expect(after).not.toBe(before)
    await sky.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true })
    await sky.dispatchEvent('pointercancel', { pointerType: 'touch' })
    await sky.dispatchEvent('click', { detail: 1 })
    expect(await pixels(page)).toBe(after)
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(sky).toHaveCSS('width', '844px')
    expect(await pixels(page)).toBe(after)
  })
})

for (const width of [390, 1175]) {
  test('pixel reveal runs only on first approach at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 770 })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const scene = page.locator('.flash')
    await scene.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - innerHeight - 250))
    await expect(scene).toHaveAttribute('data-ready', '')
    const mask = scene.locator('.reveal')
    await expect(mask).toHaveAttribute('aria-hidden', 'true')
    expect(await mask.boundingBox()).toEqual(await scene.boundingBox())
    const height = await scene.evaluate((el) => el.getBoundingClientRect().height)
    await scene.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    if (width === 390) await scene.locator('.sky').focus()
    await expect(mask).toHaveCount(0)
    expect(await scene.evaluate((el) => el.getBoundingClientRect().height)).toBe(height)
    await page.evaluate(() => scrollTo(0, 0))
    await expect(scene).not.toBeInViewport()
    await end(page)
    await expect(scene).toBeInViewport()
    await expect(mask).toHaveCount(0)
  })
}
