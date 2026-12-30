import { test, expect } from './local'
import { alternate, home, locales } from '../../src/domain/routes'

for (const locale of locales) {
  test(
    locale + ' follows the scroll in both directions and honours explicit choices',
    async ({ page }) => {
      await page.setViewportSize({ width: 1496, height: 816 })
      await page.goto(home(locale) + '#about')
      await page.evaluate(() => document.fonts.ready)
      const root = page.locator('#about')
      const questions = root.locator('button')
      await expect(root).toHaveAttribute('data-pinned', '')
      const go = (i: number) =>
        root.evaluate((el, n) => {
          const start = el.getBoundingClientRect().top + scrollY
          scrollTo(0, start + ((n + 0.5) * (el.getBoundingClientRect().height - innerHeight)) / 5)
        }, i)
      for (const index of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
        await go(index)
        await expect(questions.nth(index)).toHaveAttribute('aria-pressed', 'true')
      }
      const first = page.locator('#answer-scope')
      await first.focus()
      await go(3)
      await expect(first).toBeFocused()
      await questions.nth(1).press('Enter')
      await go(4)
      await expect(questions.nth(1)).toHaveAttribute('aria-pressed', 'true')
      await page.locator('#contact').evaluate((el) => el.scrollIntoView())
      await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', '#contact')
      await go(4)
      await expect(questions.nth(4)).toHaveAttribute('aria-pressed', 'true')
      await page.locator('nav [href="#about"]').click()
      await expect(questions.first()).toHaveAttribute('aria-pressed', 'true')
      await expect(root).toBeFocused()
      await expect(page).toHaveURL(home(locale) + '#about')
    },
  )

  test(
    locale + ' keeps an accordion selection or folded state across language and layout changes',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(home(locale) + '#about')
      const button = page.locator('#question-support')
      await button.press('Space')
      await expect(page.locator('#answer-support')).toBeVisible()
      await expect(page.locator('#about [aria-expanded=true]')).toHaveCount(1)
      await page.locator('.language').click()
      await expect(page).toHaveURL(home(alternate(locale)) + '#about')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await button.click()
      await expect(page.locator('#about [aria-expanded=true]')).toHaveCount(0)
      await page.locator('.language').click()
      await expect(page).toHaveURL(home(locale) + '#about')
      await expect(page.locator('#about [aria-expanded=true]')).toHaveCount(0)
      await button.focus()
      await page.setViewportSize({ width: 768, height: 1024 })
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(button).toBeFocused()
      await expect(page.locator('#about')).not.toHaveAttribute('data-pinned', '')
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect(button).toBeFocused()
    },
  )
}

test('a manually selected answer keeps its scroll position through case history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1496, height: 816 })
  await page.goto('/#about')
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.wheel(0, 321)
  await expect(page.locator('#question-team')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#question-support').click()
  const link = page.locator('#answer-support')
  await link.evaluate((el) =>
    Promise.all(
      el
        .closest('.response')!
        .getAnimations()
        .map((a) => a.finished),
    ),
  )
  const before = await page.evaluate(() => scrollY)
  const box = (await link.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('#case-name')).toBeFocused()
  await page.goBack()
  await expect(link).toBeFocused()
  await expect
    .poll(() => page.evaluate((y) => Math.abs(scrollY - y), before))
    .toBeLessThanOrEqual(1)
  await page.locator('#question-team').click()
  const other = page.locator('#answer-team')
  await other.click()
  await expect(page.locator('#case-name')).toBeFocused()
  await page.goBack()
  await expect(other).toBeFocused()
  await expect
    .poll(() => page.evaluate((y) => Math.abs(scrollY - y), before))
    .toBeLessThanOrEqual(1)
  await page.goForward()
  await expect(page.locator('#case-name')).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.keyboard.press('Escape')
  await expect(other).toBeFocused()
  await expect(other).toBeInViewport()
  await expect(page.locator('#question-team')).toHaveAttribute('aria-expanded', 'true')
})

test('expanding a folded mobile answer keeps the question above the answer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#about')
  await page.locator('#question-scope').click()
  await expect(page.locator('#reply-scope')).toHaveCSS('height', '0px')
  const button = page.locator('#question-support')
  const before = (await button.boundingBox())!.y
  await button.click()
  await page
    .locator('#reply-support')
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  await expect(button).toBeInViewport()
  expect(Math.abs((await button.boundingBox())!.y - before)).toBeLessThanOrEqual(1)
  await expect(page.locator('#answer-support')).toBeInViewport()
})

test('the tallest answer and live motion preference control pinning', async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 680 })
  await page.goto('/en/#about')
  const root = page.locator('#about')
  await page.evaluate(() => document.fonts.ready)
  await expect(root).toHaveAttribute('data-pinned', '')
  const note = root.locator('small')
  const original = await note.textContent()
  await note.evaluate((el) => (el.textContent = el.textContent!.repeat(12)))
  await expect(root).not.toHaveAttribute('data-pinned', '')
  await note.evaluate((el, text) => (el.textContent = text), original)
  await expect(root).toHaveAttribute('data-pinned', '')
  await page.locator('#question-audit').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(root).not.toHaveAttribute('data-pinned', '')
  await page.locator('#question-team').click()
  await expect(note).toBeVisible()
  expect(await root.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  await page.setViewportSize({ width: 1280, height: 679 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(root).not.toHaveAttribute('data-pinned', '')
})
