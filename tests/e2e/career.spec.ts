import { expect, test } from './local'
import { home, locales, alternate } from '../../src/domain/routes'
import { profile, copy } from '../../src/content/profile'
import type { Page } from '@playwright/test'

async function visit(page: Page, url: string, width = 1496, height = 816) {
  await page.setViewportSize({ width, height })
  await page.goto(url + '#career')
  await page.evaluate(() => document.fonts.ready)
  const root = page.locator('#career')
  await expect(root).toHaveAttribute('data-ready', '')
  return root
}

for (const locale of locales) {
  test(
    locale + ' moves along both slopes without adding history and cancels stale previews',
    async ({ page }) => {
      const root = await visit(page, home(locale))
      const buttons = root.locator('.steps button')
      const length = await page.evaluate(() => history.length)
      await expect(root).toHaveAttribute('data-pin', '')
      const go = (step: number) =>
        root.evaluate(
          (el, i) =>
            scrollTo(
              0,
              el.getBoundingClientRect().top +
                scrollY +
                ((i + 0.5) * (el.getBoundingClientRect().height - innerHeight)) / 6.5,
            ),
          step,
        )
      for (const step of [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, 5]) {
        await go(step)
        await expect(buttons.nth(step)).toHaveAttribute('aria-pressed', 'true')
      }
      const second = buttons.nth(1)
      await second.evaluate(async (button) => {
        await Promise.all(button.getAnimations().map((a) => a.finished))
      })
      await second.hover()
      const before = await second.boundingBox()
      await expect(second).toHaveAttribute('aria-pressed', 'true')
      expect(await second.boundingBox()).toEqual(before)
      await page.mouse.move(1, 1)
      await expect(buttons.last()).toHaveAttribute('aria-pressed', 'true')
      await second.click()
      await page.mouse.move(1, 1)
      await expect(root.locator('.bio:not([inert]) h3')).toHaveText('Pharmacy Manager')
      await second.press('ArrowRight')
      await expect(buttons.nth(2)).toBeFocused()
      await buttons.nth(2).press('End')
      await expect(buttons.last()).toHaveAttribute('aria-pressed', 'true')
      await buttons.last().press('Home')
      await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true')
      expect(await page.evaluate(() => history.length)).toBe(length)
      await expect(page).toHaveURL(home(locale) + '#career')
    },
  )

  test(
    locale + ' opens a text CV, restores focus and only requests PDF on download',
    async ({ page }) => {
      const requests: string[] = []
      page.on('request', (r) => {
        if (r.url().includes('/cv/')) requests.push(new URL(r.url()).pathname)
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const root = await visit(page, home(locale), 390, 844)
      const trigger = root.getByRole('button', { name: copy[locale].view })
      const top = await page.evaluate(() => scrollY)
      await trigger.press('Enter')
      const dialog = page.getByRole('dialog', { name: copy[locale].name })
      await expect(dialog).toBeVisible()
      await expect(dialog.locator('h3')).toHaveCount(6)
      await expect(dialog.locator('h3').first()).toHaveText('Head of Full-Stack')
      await expect(dialog.locator('h3').last()).toHaveText('Pharmacist')
      await expect(dialog.locator('dt')).toHaveCount(9)
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await trigger.click()
      expect(requests).toEqual([])
      const file = dialog.locator('[download]')
      await expect(file).toHaveAttribute('href', '/' + profile.cv[locale])
      const download = page.waitForEvent('download')
      await file.click()
      expect((await download).suggestedFilename()).toBe(profile.cv[locale].split('/').at(-1))
      await dialog.getByRole('button', { name: copy[locale].close }).click()
      await expect(trigger).toBeFocused()
      expect(await page.evaluate(() => scrollY)).toBe(top)
      await expect(page).toHaveURL(home(locale) + '#career')
    },
  )

  test(
    locale + ' keeps the selected date and stack through reversal and translation',
    async ({ page }) => {
      const root = await visit(page, home(locale), 390, 844)
      const summary = root.locator('summary')
      const button = root.locator('.steps button').nth(3)
      await button.click()
      const y = await page.evaluate(() => scrollY)
      await summary.press('Enter')
      await expect(root.locator('details')).toHaveJSProperty('open', true)
      await summary.press('Space')
      await expect(root.locator('details')).toHaveJSProperty('open', false)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1)
      await summary.click()
      await expect(root).not.toHaveAttribute('data-moving', '')
      await expect(root.locator('dt').first()).toBeInViewport({ ratio: 0.99 })
      const bottom = await root
        .locator('dl > div')
        .first()
        .evaluate((el) => el.getBoundingClientRect().bottom)
      expect(bottom).toBeLessThan((await page.locator('.rail').boundingBox())!.y)
      await page.locator('header [hreflang]').click()
      await expect(page).toHaveURL(home(alternate(locale)) + '#career')
      await expect(root.locator('details')).toHaveJSProperty('open', true)
      await expect(root.locator('dt').first()).toBeInViewport({ ratio: 0.99 })
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await summary.click()
      await expect(root.locator('details')).toHaveJSProperty('open', false)
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(summary).toBeInViewport({ ratio: 0.99 })
    },
  )
}

test('short and reduced motion views start at the summit and accept manual input', async ({
  page,
}) => {
  const root = await visit(page, '/', 1024, 580)
  await expect(root.locator('.steps button').last()).toHaveAttribute('aria-pressed', 'true')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect(root).not.toHaveAttribute('data-pin', '')
  for (const button of await root.locator('.steps button').all()) {
    await button.press('Enter')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    const gap = await root.evaluate((el) => {
      const copy = el.querySelector('.bio:not([inert])')!.lastElementChild!.getBoundingClientRect()
      return Math.min(
        ...Array.from(el.querySelectorAll('time'), (t) => t.getBoundingClientRect())
          .filter((r) => r.left < copy.right && r.right > copy.left)
          .map((r) => r.top - copy.bottom),
      )
    })
    expect(gap).toBeGreaterThan(8)
  }
  await root.locator('summary').press('Enter')
  await expect(root.locator('dt').first()).toBeInViewport()
  await root.locator('summary').press('Enter')
  await expect(root.locator('details')).toHaveJSProperty('open', false)
})

test.describe('touch input', () => {
  test.use({ hasTouch: true })
  test('scroll input interrupts stack reveal and dates remain selectable', async ({ page }) => {
    const root = await visit(page, '/', 390, 844)
    const summary = root.locator('summary')
    await root.locator('.steps button').last().tap()
    await expect(root.locator('#role-head')).not.toHaveAttribute('inert', '')
    await summary.tap()
    await expect(root).toHaveAttribute('data-moving', '')
    const top = await page.evaluate(() => {
      window.dispatchEvent(new Event('touchstart'))
      return scrollY
    })
    await expect(root).not.toHaveAttribute('data-moving', '')
    expect(Math.abs((await page.evaluate(() => scrollY)) - top)).toBeLessThanOrEqual(1)
    await summary.tap()
    await expect(root.locator('details')).toHaveJSProperty('open', false)
    await root.locator('.steps button').first().tap()
    await expect(root.locator('#role-pharmacist')).not.toHaveAttribute('inert', '')
  })
})
