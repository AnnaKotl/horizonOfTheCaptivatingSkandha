import { test, expect } from './local'
import { copy, profile } from '../../src/content/profile'
import { alternate, casePath, home, locales } from '../../src/domain/routes'

test('Pages serves the preview policies even for an unknown case', async ({ request }) => {
  for (const path of [
    '/',
    '/en/',
    ...locales.flatMap((locale) =>
      ['alpaca-expo', 'echocode', 'showroomer', 'bokko', 'caviar-berry', 'casa-natura'].map(
        (slug) => casePath(locale, slug),
      ),
    ),
    '/cases/missing/',
    '/en/cases/missing/',
  ]) {
    const response = await request.get(path, { maxRedirects: 0 })
    const missing = path.includes('missing')
    expect(response.status()).toBe(missing ? 404 : 200)
    const headers = response.headers()
    expect(headers['content-type']).toContain('text/html')
    expect(headers['x-robots-tag']).toContain('noindex')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('no-referrer')
    expect(headers['cache-control']).toBe(missing ? 'no-store' : 'no-cache')
    for (const directive of ['default-src', 'base-uri', 'frame-ancestors', 'form-action']) {
      expect(headers['content-security-policy']).toContain(directive + " 'none'")
    }
    expect(headers['content-security-policy']).toContain("script-src 'self'")
    expect(headers['content-security-policy']).toContain("connect-src 'self'")
    const html = await response.text()
    expect(html).toContain('name="robots" content="noindex')
    if (missing) {
      expect(html).toContain(copy.uk.missing)
      expect(html).toContain(copy.en.missing)
      expect(html).not.toContain('mailto:')
      for (const locale of locales) expect(html).toContain(`href="${home(locale)}"`)
    }
  }
  const redirect = await request.get('/en', { maxRedirects: 0 })
  expect(redirect.status()).toBe(308)
  expect(redirect.headers().location).toBe('/en/')
})

for (const locale of locales) {
  const path = home(locale)
  test(locale + ' serves the matching CV directly', async ({ request }) => {
    const response = await request.get('/' + profile.cv[locale], { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('application/pdf')
    expect(response.headers()['x-robots-tag']).toContain('noindex')
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-')
  })
  const text = copy[locale]
  test.describe(`${locale} without JavaScript`, () => {
    test.use({ javaScriptEnabled: false })
    test('skip link, primary action and Tab reach the direct email', async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByRole('heading', { level: 1, name: profile.role })).toBeVisible()
      await page.keyboard.press('Tab')
      const skip = page.getByRole('link', { name: text.skip })
      await expect(skip).toBeFocused()
      await expect(skip).toBeInViewport()
      await page.keyboard.press('Enter')
      await expect(page.locator('main')).toBeFocused()
      await page.keyboard.press('Tab')
      const action = page.getByRole('link', { name: text.cta, exact: true })
      await expect(action).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(path + '#contact')
      await expect(page.locator('#contact')).toBeFocused()
      await page.keyboard.press('Tab')
      const mail = page.locator('address').getByRole('link', { name: /Email/ })
      await expect(mail).toBeFocused()
      await expect(mail).toBeInViewport({ ratio: 1 })
      await expect(mail).toHaveAttribute('href', 'mailto:' + profile.email)
      await expect(mail).toContainText(profile.email)
      await page.goBack()
      await expect(page).toHaveURL(path + '#content')
      await page.goForward()
      await expect(page).toHaveURL(path + '#contact')
      await expect(mail).toBeInViewport()
    })
    test('language and header links work on a direct visit', async ({ page }) => {
      await page.goto(path)
      const language = page.getByRole('link', { name: text.switchLanguage })
      await expect(language).toHaveAttribute('hreflang', alternate(locale))
      await language.click()
      await expect(page).toHaveURL(home(alternate(locale)))
      await page.getByRole('link', { name: copy[alternate(locale)].contact, exact: true }).click()
      await expect(page.locator('address')).toBeInViewport()
    })
  })

  for (const [width, height] of [
    [1175, 770],
    [1496, 816],
    [1920, 1080],
    [320, 568],
    [390, 844],
  ] as const) {
    test.describe(`${locale} at ${width}px`, () => {
      const mobile = width <= 390
      test.use({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: mobile ? 'reduce' : 'no-preference',
      })
      test('cold load uses only local assets within budget and reaches contact', async ({
        page,
      }) => {
        const assets: string[] = []
        page.on('response', (response) => {
          if (
            new URL(response.url()).pathname.startsWith('/_astro/') &&
            response.headers()['cache-control']?.includes('immutable')
          )
            assets.push(response.url())
        })
        await page.goto(path)
        await page.evaluate(() => document.fonts.ready)
        const sizes = await page.evaluate(() => {
          const resources = [
            ...performance.getEntriesByType('navigation'),
            ...performance.getEntriesByType('resource'),
          ] as PerformanceResourceTiming[]
          return {
            early: resources
              .filter((item) => /^\/(cv|media|og|api)\//.test(new URL(item.name).pathname))
              .map((item) => item.name),
            transfer: resources.reduce((sum, item) => sum + item.transferSize, 0),
            fonts: resources.filter((item) => item.name.endsWith('.woff2')).length,
            scripts: resources.filter((item) => item.initiatorType === 'script').length,
            posters: resources.filter((item) => item.name.endsWith('.webp')).length,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            loaded: Array.from(document.fonts, (face) => face.status),
          }
        })
        console.log(locale, width, sizes.transfer, 'B transferred before scrolling')
        expect(sizes.transfer).toBeGreaterThan(0)
        expect(sizes.transfer).toBeLessThanOrEqual(500 * 1024)
        if (!mobile) expect(sizes.transfer).toBeLessThanOrEqual(450 * 1024)
        expect(sizes.fonts).toBe(2)
        expect(sizes.loaded).toEqual(['loaded', 'loaded'])
        expect(sizes.early).toEqual([])
        expect(sizes.scripts).toBe(1)
        const inline = page.locator('script:not([src])')
        await expect(inline).toHaveCount(1)
        await expect(inline).toHaveAttribute('type', 'application/ld+json')
        expect(JSON.parse((await inline.textContent()) ?? '')['@graph'][0]['@type']).toBe(
          'ProfilePage',
        )
        expect(sizes.posters).toBe(1)
        expect(sizes.overflow).toBe(0)
        expect(assets.filter((url) => url.endsWith('.woff2'))).toHaveLength(2)
        const cta = page.getByRole('link', { name: text.cta, exact: true })
        if (mobile) await cta.tap()
        else await cta.click()
        await expect(page.locator('address')).toBeInViewport()
        await expect(page).toHaveURL(path + '#contact')
      })
    })
  }
}

for (const locale of locales) {
  test(`${locale} keeps the contact action clear on a short screen and with large text`, async ({
    page,
  }) => {
    for (const [width, height, size] of [
      [320, 400, 100],
      [640, 360, 100],
      [390, 844, 200],
      [320, 568, 200],
    ] as const) {
      await page.setViewportSize({ width, height })
      await page.goto(home(locale))
      await page.evaluate(async (scale) => {
        document.documentElement.style.fontSize = scale + '%'
        await document.fonts.ready
      }, size)
      const label = `${width}×${height} at ${size}%`
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), label)
        .toBe(width)
      const gap = await page.evaluate(() => {
        const top = document.querySelector('h1')!.getBoundingClientRect().top
        return top - document.querySelector('header > div')!.getBoundingClientRect().bottom
      })
      expect(gap, label).toBeGreaterThan(8)
      const action = page.getByRole('link', { name: copy[locale].cta, exact: true })
      await action.focus()
      await expect(action).toBeInViewport({ ratio: 1 })
      const clear = await action.evaluate((link) => {
        const { x, y, width, height } = link.getBoundingClientRect()
        return [y + 2, y + height - 2].every((top) =>
          link.contains(document.elementFromPoint(x + width / 2, top)),
        )
      })
      expect.soft(clear, label).toBe(true)
      await page.keyboard.press('Enter')
      await expect(page.locator('#contact')).toBeFocused()
      expect(
        Math.abs(await page.locator('#contact').evaluate((el) => el.getBoundingClientRect().top)),
        label,
      ).toBeLessThanOrEqual(1)
      await page.keyboard.press('Tab')
      await expect(page.locator('address a[href^="mailto:"]')).toBeFocused()
      await expect(page.locator('address a[href^="mailto:"]')).toContainText(profile.email)
      await expect(page.locator('address a[href^="mailto:"]')).toBeInViewport({ ratio: 1 })
    }
  })
}
