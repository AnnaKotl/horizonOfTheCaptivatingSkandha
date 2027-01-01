import { test, expect } from './local'
import { locales, home, privacy, alternate, casePath, registry } from '../../src/domain/routes'
import { readPortfolio, parsePortfolio } from '../../src/content/catalogue'
import { profile } from '../../src/content/profile'

test.use({ trace: 'off', screenshot: 'off', video: 'off', reducedMotion: 'reduce' })
const routes = registry(parsePortfolio(readPortfolio()).cases)
const host = 'https://portfolio.invalid'
test('static discovery, sitemap, policies and social images', async ({ page, request }, info) => {
  const open = !!info.config.metadata.fixture
  const expected = routes.filter((r) => open && r.kind !== 'privacy').map((r) => host + r.path)
  const robots = await request.get('/robots.txt')
  expect(robots.headers()['content-type']).toContain('text/plain')
  expect((await robots.text()).includes('Sitemap: ' + host + '/sitemap.xml')).toBe(open)
  const xml = await request.get('/sitemap.xml')
  expect(xml.headers()['content-type']).toMatch(/xml/)
  const urls = await page.evaluate(
    (text) => {
      const doc = new DOMParser().parseFromString(text, 'application/xml')
      if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'urlset')
        throw Error('Invalid XML')
      return Array.from(doc.querySelectorAll('loc'), (el) => el.textContent)
    },
    await xml.text(),
  )
  expect(urls).toEqual(expected)
  for (const { path, kind, locale } of routes) {
    const r = await request.get(path + '?ignored=yes', { maxRedirects: 0 })
    const hdr = r.headers()
    expect(r.status()).toBe(200)
    expect(hdr['x-robots-tag']?.includes('noindex') ?? false, path).toBe(
      !open || kind === 'privacy',
    )
    expect(hdr['cache-control']).toBe('no-cache')
    expect(hdr['referrer-policy']).toBe('no-referrer')
    expect(hdr['x-content-type-options']).toBe('nosniff')
    expect(hdr['content-security-policy']).toContain("frame-ancestors 'none'")
    const html = await r.text()
    const head = html.split('</head>')[0]!
    expect(head).not.toContain('ignored')
    expect(head).toContain('<html lang="' + locale + '"')
    expect(head.includes('rel="canonical" href="' + host + path + '"')).toBe(open)
    if (open) {
      const image = head.match(/property="og:image" content="([^"]+)"/)![1]!
      const og = await request.get(new URL(image).pathname)
      expect(og.status()).toBe(200)
      expect(og.headers()['content-type']).toBe('image/png')
      expect(og.headers()['cache-control']).toBe('no-cache')
    }
  }
  for (const path of [
    '/cases/bad/',
    '/en/cases/bad/',
    '/missing',
    '/en/missing/',
    '/api/report',
    ...Object.values(profile.cv).map((f) => '/' + f),
  ]) {
    const r = await request.get(path)
    expect(r.status()).toBe(path.endsWith('.pdf') ? 200 : 404)
    expect(r.headers()['x-robots-tag']).toContain('noindex')
  }
  const foreign = await request.get('/', { headers: { Host: 'other.invalid' } })
  expect((await foreign.text()).split('</head>')[0]).not.toContain('other.invalid')
  for (const api of ['contact', 'events']) {
    const r = await request.post('/api/' + api)
    expect(r.status()).toBe(503)
    expect(r.headers()['x-robots-tag']).toContain('noindex')
  }
})
for (const locale of locales) {
  test(
    locale + ' matches the direct head across history, draft translation and reload',
    async ({ page, request }) => {
      const violations: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') violations.push(m.type())
      })
      await page.addInitScript(() =>
        document.addEventListener(
          'securitypolicyviolation',
          () => (document.documentElement.dataset.violation = 'yes'),
        ),
      )
      const compare = async (path: string) => {
        const html = await (await request.get(path)).text()
        const head = await page.evaluate((html) => {
          const select = (doc: Document) =>
            Array.from(
              doc.head.querySelectorAll(
                'title,meta,link[rel=canonical],link[rel=alternate],script',
              ),
              (el) => el.outerHTML,
            ).sort()
          return [select(document), select(new DOMParser().parseFromString(html, 'text/html'))]
        }, html)
        expect(head[0]).toEqual(head[1])
        expect(await page.locator('html').getAttribute('data-violation')).toBeNull()
      }
      const other = alternate(locale)
      await page.goto(home(locale) + '?ignored=yes#contact')
      await page.locator('#note').fill('fixture_marker')
      await page.locator('nav a[href="#work"]').click()
      const tile = page.locator('#caviar-berry-entry-opening')
      await tile.press('Enter')
      await expect(page.locator('#case-name')).toBeFocused()
      await compare(casePath(locale, 'caviar-berry'))
      await page.goBack()
      await expect(tile).toBeFocused()
      await compare(home(locale))
      await page.goForward()
      await expect(page.locator('#case-name')).toBeFocused()
      await compare(casePath(locale, 'caviar-berry'))
      await page.locator('.language').click()
      await expect(page.locator('html')).toHaveAttribute('lang', other)
      await expect(page.locator('#case-name')).toBeFocused()
      await compare(casePath(other, 'caviar-berry'))
      await page.keyboard.press('Escape')
      await expect(tile).toBeFocused()
      await compare(home(other))
      await expect(page.locator('#note')).toHaveValue('fixture_marker')
      await page.reload()
      await compare(home(other))
      expect(violations).toEqual([])
    },
  )
  test(
    locale + ' privacy opens separately without giving the new tab access to the draft',
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto(home(locale) + '#contact')
      await page.locator('#note').fill('fixture_marker')
      const link = page.locator('.policy-link')
      const popup = page.waitForEvent('popup')
      await link.press('Enter')
      const tab = await popup
      await tab.waitForLoadState()
      expect(await tab.evaluate(() => window.opener === null)).toBe(true)
      expect(new URL(tab.url()).pathname).toBe(privacy(locale))
      await tab.close()
      await expect(page.locator('#note')).toHaveValue('fixture_marker')
    },
  )
  test.describe('static privacy', () => {
    test.use({ javaScriptEnabled: false })
    test(locale + ' returns to contact from the translated policy', async ({ page }) => {
      await page.goto(home(locale) + '#contact')
      await expect(page.locator('.policy-link')).toBeVisible()
      await page.goto(privacy(locale))
      await page.locator('a[hreflang]').click()
      await expect(page.locator('html')).toHaveAttribute('lang', alternate(locale))
      await page.waitForLoadState('load')
      await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loaded')
      await page.locator('a[href$="#contact"]').click()
      await expect(page).toHaveURL(home(alternate(locale)) + '#contact')
      await expect(page.locator('address')).toBeInViewport()
    })
  })
}
