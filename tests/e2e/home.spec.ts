import { test, expect } from './local'
import { sections } from '../../src/domain/sections'
import { locales, home, alternate } from '../../src/domain/routes'
import { profile } from '../../src/content/profile'

for (const locale of locales) {
  const path = home(locale)
  test(
    locale + ' renders every anchor, contact and local CV before scripting',
    async ({ page }) => {
      await page.route('**/*.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: '' }),
      )
      await page.goto(path)
      await expect(page.locator('nav a')).toHaveCount(5)
      for (const id of sections) {
        await expect(page.locator('#' + id)).toHaveCount(1)
        await expect(page.locator('#' + id + ' h2:visible')).toBeVisible()
        await page.locator('nav a[href="#' + id + '"]').click()
        await expect(page).toHaveURL(path + '#' + id)
      }
      await expect(page.locator('#work li')).toHaveCount(6)
      await expect(page.locator('#about article')).toHaveCount(5)
      await expect(page.locator('#about button')).toHaveCount(0)
      await expect(page.locator('#about a[data-study]:visible')).toHaveCount(4)
      await expect(page.locator('#about li')).toHaveCount(11)
      await expect(page.locator('#career li:visible')).toHaveCount(6)
      await expect(page.locator('#career a[download]')).toBeVisible()
      await page.locator('#career summary').press('Enter')
      await expect(page.locator('#career dt:visible')).toHaveCount(9)
      await expect(page.locator('#career details a').first()).toHaveAttribute(
        'href',
        'https://www.typescriptlang.org/docs/',
      )
      await expect(page.locator('#personal article')).toHaveCount(2)
      await expect(page.locator('address a')).toHaveCount(4)
      await expect(
        page.locator('a[href^="tel:"],a[href*="wa.me"],a[href*="whatsapp"]'),
      ).toHaveCount(0)
      await expect(page.locator('a[download][href="/' + profile.cv[locale] + '"]')).toHaveCount(2)
      await expect(page.locator('main')).not.toContainText(/\{case\}|\{saving\}|\*\*/)
    },
  )
  test(locale + ' preserves relative reading position and browser history', async ({ page }) => {
    await page.goto(path + '#about')
    const about = page.locator('#about')
    const position = () => about.evaluate((el) => el.getBoundingClientRect().top)
    await page.setViewportSize({ width: 935, height: 740 })
    await expect.poll(async () => Math.abs(await position())).toBeLessThanOrEqual(1)
    await page.evaluate(() => window.scrollBy(0, 137))
    const before = await position()
    await page.locator('.language').click()
    await expect(page).toHaveURL(home(alternate(locale)) + '#about')
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(async () => Math.abs((await position()) - before)).toBeLessThanOrEqual(1)
    await page.goBack()
    await expect(page).toHaveURL(path + '#about')
    await expect.poll(async () => Math.abs((await position()) - before)).toBeLessThanOrEqual(1)
  })
  test(
    locale + ' keyboard focus and repeated navigation keep one entry per destination',
    async ({ page }) => {
      await page.goto(path)
      const go = (id: string) => page.locator('nav a[href="#' + id + '"]').click()
      await go('work')
      await expect(page.locator('#work')).toBeFocused()
      await go('about')
      await expect(page.locator('#about')).toBeFocused()
      await go('about')
      await expect(page.locator('#about')).toBeFocused()
      await page.goBack()
      await expect(page).toHaveURL(path + '#work')
      await expect(page.locator('#work')).toBeFocused()
      await page.goForward()
      await expect(page).toHaveURL(path + '#about')
      await go('contact')
      await expect(page.locator('#contact')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.locator('address a').first()).toBeFocused()
    },
  )
}
test('manual input and a newer destination supersede a pending transition', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const go = (id: string) =>
      document.querySelector<HTMLAnchorElement>('nav a[href="#' + id + '"]')!.click()
    go('work')
    go('career')
  })
  await expect(page.locator('#career')).toBeFocused()
  await page.mouse.wheel(0, -200)
  await expect
    .poll(() => page.locator('#career').evaluate((el) => el.getBoundingClientRect().top))
    .toBeGreaterThan(50)
  await expect(page).toHaveURL('/#career')
})
test('short screens leave the entire CTA above the bottom actions before focus', async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 360],
    [320, 400],
    [640, 360],
    [390, 495],
    [390, 496],
    [669, 810],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.rail a:visible')).toHaveCount(5)
    const space = await page.evaluate(
      () =>
        document.querySelector('.rail')!.getBoundingClientRect().top -
        document.querySelector('.letter a')!.getBoundingClientRect().bottom,
    )
    expect(space).toBeGreaterThan(8)
  }
})
test('native cursors stay scoped and Escape dismisses the language hint', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#top')).toHaveCSS('cursor', /cursor-blue.+2 2, auto/)
  await expect(page.locator('.letter a')).toHaveCSS('cursor', /cursor-black.+2 2, pointer/)
  await expect(page.locator('h1')).toHaveCSS('cursor', 'text')
  await expect(page.locator('header')).not.toHaveCSS('cursor', /url/)
  const lang = page.locator('.language')
  await lang.hover()
  const visibility = () => lang.evaluate((el) => getComputedStyle(el, '::after').visibility)
  await expect.poll(visibility).toBe('visible')
  await page.keyboard.press('Escape')
  await expect.poll(visibility).toBe('hidden')
  await page.emulateMedia({ forcedColors: 'active' })
  await expect(page.locator('#top')).not.toHaveCSS('cursor', /url/)
})
test('canvas stops after input, reacts to preferences and falls back on context loss', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const prototype = CanvasRenderingContext2D.prototype
    const stroke = prototype.stroke
    let strokes = 0
    Object.defineProperty(window, 'strokes', { get: () => strokes })
    prototype.stroke = new Proxy(stroke, {
      apply(target, ctx, args) {
        strokes++
        return Reflect.apply(target, ctx, args)
      },
    })
  })
  await page.goto('/')
  const zone = page.locator('.relief')
  await expect(zone).toHaveAttribute('data-live', '')
  await page.keyboard.press('Escape')
  const count = () => page.evaluate(() => Reflect.get(window, 'strokes') as number)
  const initial = await count()
  await page.mouse.move(150, 500)
  await expect.poll(count).toBeGreaterThan(initial)
  await page.waitForTimeout(950)
  const settled = await count()
  await page.waitForTimeout(120)
  expect(await count()).toBe(settled)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(zone).not.toHaveAttribute('data-live', '')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(zone).toHaveAttribute('data-live', '')
  await expect(page.locator('#career canvas')).not.toHaveAttribute('width', /.+/)
  await page.locator('#top canvas').dispatchEvent('contextlost')
  await expect(zone).not.toHaveAttribute('data-live', '')
  await expect(page.locator('h1')).toBeVisible()
})
for (const mode of ['canvas', 'saveData']) {
  test('poster remains usable with ' + mode + ' fallback', async ({ page }) => {
    await page.addInitScript((mode) => {
      if (mode === 'canvas')
        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null })
      else
        Object.defineProperty(navigator, 'connection', {
          value: { saveData: true, addEventListener() {} },
        })
    }, mode)
    await page.goto('/')
    await expect(page.locator('.relief')).not.toHaveAttribute('data-live', '')
    await expect(page.locator('h1')).toBeVisible()
    await page.locator('.letter a').click()
    await expect(page.locator('#contact')).toBeFocused()
  })
}

test('repeated resize and motion changes cannot revive stale contours', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const canvas = document.querySelector('#top canvas')!
    canvas.dispatchEvent(new Event('contextlost'))
    canvas.dispatchEvent(new Event('contextrestored'))
  })
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('#top canvas')).toHaveAttribute('width', '390')
  await expect(page.locator('.relief')).toHaveAttribute('data-live', '')
  await expect(page.locator('.relief')).not.toHaveAttribute('data-preparing', '')
})

test('hero light starts at the pointer and respects the system motion setting', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const action = page.locator('.letter a')
  await action.hover({ position: { x: 12, y: 20 } })
  const wave = action.locator('[aria-hidden]')
  const origin = await wave.evaluate((el) => {
    const effect = el.getAnimations()[0]?.effect as KeyframeEffect
    return effect?.getKeyframes()[0]?.transform
  })
  expect(origin).toMatch(/^translate\(1[12](\.\d+)?px,/)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.mouse.move(0, 0)
  await action.hover()
  expect(await wave.evaluate((el) => el.getAnimations().length)).toBe(0)
})

test('hidden hero stops drawing and resumes without replaying input', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.relief')).toHaveAttribute('data-live', '')
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#top canvas')!
    const pen = canvas.getContext('2d')!
    pen.stroke = new Proxy(pen.stroke, {
      apply(target, context, args) {
        canvas.dataset.drawn = 'yes'
        return Reflect.apply(target, context, args)
      },
    })
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const canvas = page.locator('#top canvas')
  await page.mouse.move(170, 560, { steps: 8 })
  await expect(canvas).not.toHaveAttribute('data-drawn', 'yes')
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.mouse.move(200, 560)
  await expect(canvas).toHaveAttribute('data-drawn', 'yes')
})
