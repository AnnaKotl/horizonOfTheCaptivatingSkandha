import { test, expect } from './local'
import { casePath, home, locales, alternate } from '../../src/domain/routes'
const slug = 'caviar-berry'
const active = '.screen-area [data-shot]:not([inert])'
const tile = '#caviar-berry-entry-'
for (const locale of locales) {
  const path = casePath(locale, slug)
  test.describe(locale + ' without scripts', () => {
    test.use({ javaScriptEnabled: false })
    test('case and every screenshot have ordinary links', async ({ page }) => {
      await page.goto(home(locale) + '#work')
      await page.locator('.project-list a[href="' + path + '"]').click()
      await expect(page).toHaveURL(path)
      await expect(page.locator('h1')).toHaveText('Caviar Berry')
      await expect(page.locator('.outcome')).toContainText(
        locale === 'uk' ? 'весь домен' : 'the domain',
      )
      await expect(page.locator('.study-head')).toContainText('Freelance')
      await expect(page.locator('.frame-links a')).toHaveCount(7)
      await page.locator('.more-cases summary').click()
      await expect(page.locator('.more-cases a:visible')).toHaveCount(5)
      await expect(page.locator('.more-cases')).not.toContainText('Caviar Berry')
      await expect(page.locator('.frame-controls')).toBeHidden()
      await expect(page.locator('.language')).toHaveAttribute(
        'href',
        casePath(alternate(locale), slug),
      )
      await page.locator('.case-back').click()
      await expect(page).toHaveURL(home(locale) + '#work')
    })
  })
  test(
    locale + ' restores the opening tile, scroll and selected shot through history',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(home(locale) + '#work')
      await page.evaluate(() => document.fonts.ready)
      const source = page.locator(tile + 'opening')
      await expect(source).toHaveClass(/loaded/)
      await source.focus()
      const y = await source.evaluate((el) => el.getBoundingClientRect().top)
      const title = await page.title()
      const requests: string[] = []
      page.on('request', (r) => requests.push(r.url()))
      await source.press('Enter')
      await expect(page.locator('#work h2#case-name')).toBeFocused()
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page).toHaveURL(path)
      await expect(page).toHaveTitle(/Caviar Berry/)
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'opening')
      expect(
        requests.filter((url) => /\/(hero|product|gift|catalog|shop-tab)(-en)?\.webp$/.test(url)),
      ).toEqual([])
      const length = await page.evaluate(() => history.length)
      await page.keyboard.press('ArrowRight')
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
      await expect(page.locator(active + ' img')).toHaveAttribute('alt', /демоданими|demo data/)
      await expect(page.locator('.study-media')).not.toContainText(/Демодані|Demo data/i)
      expect(await page.evaluate(() => history.length)).toBe(length)
      await page.goBack()
      await expect(source).toBeFocused()
      await expect(page).toHaveTitle(title)
      await expect
        .poll(async () =>
          Math.abs((await source.evaluate((el) => el.getBoundingClientRect().top)) - y),
        )
        .toBeLessThanOrEqual(1)
      await page.goForward()
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
      await page.keyboard.press('Escape')
      await expect(source).toBeFocused()
    },
  )
  test(
    locale + ' direct gallery preserves choices while switching language and reloading',
    async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'hero')
      await page.locator('[data-step="1"]').click()
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
      await page.locator('.language').click()
      await expect(page).toHaveURL(casePath(alternate(locale), slug))
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
      await page.reload()
      await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL(home(alternate(locale)) + '#work')
    },
  )
}
test('all answers restore focus to their own link', async ({ page }) => {
  await page.goto('/#about')
  const links = page.locator('#about [data-study]')
  await expect(links).toHaveCount(4)
  for (const [index, link] of (await links.all()).entries()) {
    await page.locator('#about button').nth(index).click()
    await link.click()
    await expect(page.locator('#case-name')).toBeFocused()
    await expect(page.locator('.case-back')).toHaveText('Підхід')
    await expect(page.locator(active)).toHaveAttribute('data-shot', /^(hero|echo-tab|home)$/)
    await page.locator('.case-back').click()
    await expect(link).toBeFocused()
    await expect(link).toBeInViewport()
  }
})
test('mobile loads one Caviar Berry preview and opens the matching frame', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const images: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/caviar-berry/preview-')) images.push(r.url())
  })
  await page.goto('/#work')
  await expect(page.locator('[data-piece]:visible')).toHaveCount(6)
  const link = page.locator(tile + 'hero')
  await expect(link).toHaveClass(/loaded/)
  await expect(link).toHaveAttribute('data-current', 'shop-tab')
  await link.click()
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'shop-tab')
  expect(images).toHaveLength(1)
  await page.locator('.frame-controls button').last().click()
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
  await expect(page.locator('.screen-area')).toBeInViewport()
})
test('a stale decode cannot overwrite a newer selection', async ({ page }) => {
  await page.goto('/cases/caviar-berry/')
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/berry-office.webp', async (route) => {
    await hold
    await route.continue()
  })
  const request = page.waitForRequest('**/berry-office.webp')
  await page.keyboard.press('ArrowRight')
  await request
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'shop-tab')
  release()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'shop-tab')
  await expect(page.locator('.screen-frame')).toHaveCount(1)
})
test('a wrong fragment falls back to a standalone document', async ({ page }) => {
  await page.goto('/#work')
  await page.route('**/cases/caviar-berry/', (route) =>
    route.request().resourceType() === 'fetch'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<title>Wrong</title><article data-case="another"></article>',
        })
      : route.continue(),
  )
  await page.locator(tile + 'hero').click()
  await expect(page.locator('main > article h1')).toHaveText('Caviar Berry')
})

test('a pending opening can be replaced or cancelled without leaving a history entry', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#work')
  await expect(page.locator(tile + 'hero')).toHaveClass(/loaded/)
  const count = await page.evaluate(() => history.length)
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/cases/caviar-berry/',
    async (route) => {
      await wait
      await route.continue()
    },
    { times: 1 },
  )
  const first = page.waitForRequest('**/cases/caviar-berry/')
  await page.locator(tile + 'hero').click()
  await first
  await page.keyboard.press('Escape')
  release()
  await expect(page.locator('#work')).not.toHaveAttribute('aria-busy', 'true')
  expect(await page.evaluate(() => history.length)).toBe(count)
  await page.locator(tile + 'product').click()
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'product')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.case-back').click()
  await expect(page.locator(tile + 'hero')).toBeFocused()
  await expect(page.locator(tile + 'hero')).toBeInViewport()
})

test('a failed next image keeps the current image and allows retry', async ({ page }) => {
  await page.goto('/cases/caviar-berry/')
  await page.route('**/berry-office.webp', (route) =>
    route.fulfill({ contentType: 'image/webp', body: 'invalid' }),
  )
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('status')).toHaveText('Не вдалося завантажити кадр')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'hero')
  await page.unroute('**/berry-office.webp')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
  await expect(page.getByRole('status')).toBeEmpty()
})

test('only the frame visible in the scrolling strip opens', async ({ page }) => {
  await page.setViewportSize({ width: 1175, height: 770 })
  await page.goto('/')
  const wide = page.locator(tile + 'hero')
  await wide.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 440))
  await expect(wide).toHaveClass(/loaded/)
  await expect(wide).toHaveAttribute('data-current', 'hero')
  await wide.evaluate((e) => (e as HTMLElement).focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'hero')
  await page.keyboard.press('Escape')
  await expect(wide).toBeFocused()
  await page.evaluate(() => scrollBy(0, 440))
  await expect(wide).toHaveAttribute('data-current', 'shop-tab')
  await page.keyboard.press('Enter')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'shop-tab')
})
test('language change returns to the translated answer with its original focus', async ({
  page,
}) => {
  await page.goto('/#about')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#question-support').click()
  await page.locator('#answer-support').click()
  await expect(page.locator('#work #case-name')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
  await page.locator('.language').click()
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'berry-office')
  await page.locator('.case-back').click()
  await expect(page).toHaveURL('/en/#about')
  await expect(page.locator('#answer-support')).toBeFocused()
  await expect(page.locator('#answer-support')).toBeInViewport()
})

test('return after a reload restores the original tile', async ({ page }) => {
  await page.goto('/#work')
  const source = page.locator(tile + 'product')
  await source.click()
  await expect(page.locator('#work #case-name')).toBeFocused()
  await page.reload()
  await expect(page.locator(active)).toHaveAttribute('data-shot', 'product')
  await page.locator('.case-back').click()
  await expect(page).toHaveURL('/#work')
  await expect(source).toBeFocused()
  await expect(source).toBeInViewport()
})

for (const locale of locales) {
  test(
    locale + ' offers the other cases without dismissing the current case on Escape',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({
        width: locale === 'uk' ? 1496 : 320,
        height: locale === 'uk' ? 816 : 568,
      })
      await page.goto(home(locale) + '#work')
      await page.locator('.tile[data-study="caviar-berry"]:visible').first().press('Enter')
      const menu = page.locator('.more-cases')
      const summary = menu.locator('summary')
      await expect(summary).toHaveText(locale === 'uk' ? 'Інші кейси' : 'Other cases')
      await expect(page.locator('.study-media .more-cases')).toHaveCount(0)
      await summary.press('Enter')
      await expect(menu.locator('a:visible')).toHaveCount(5)
      await expect
        .poll(() => menu.evaluate((el) => el.getBoundingClientRect().bottom - innerHeight))
        .toBeLessThan(locale === 'uk' ? 1 : -72)
      await page.keyboard.press('Escape')
      await expect(summary).toBeFocused()
      await expect(menu.locator('a:visible')).toHaveCount(0)
      await summary.press('Space')
      await menu.getByRole('link', { name: 'Bokko' }).click()
      await expect(page).toHaveURL(casePath(locale, 'bokko'))
      await expect(page.locator('#case-name')).toHaveText('Bokko')
      await expect(page.locator('.more-cases')).not.toContainText('Bokko')
      await page.goBack()
      await expect(page.locator('#case-name')).toHaveText('Caviar Berry')
    },
  )
}
test('a visible gallery advances until the visitor takes control', async ({ page }) => {
  await page.clock.install()
  await page.goto(casePath('uk', slug))
  const shot = page.locator(active)
  const first = await shot.getAttribute('data-shot')
  await expect(shot).toBeInViewport({ ratio: 0.42 })
  await page.clock.fastForward(6500)
  await expect(shot).not.toHaveAttribute('data-shot', first!)
  await page.locator('.frame-controls button').first().click()
  await expect(shot).toHaveAttribute('data-shot', first!)
  await page.clock.fastForward(7000)
  await expect(shot).toHaveAttribute('data-shot', first!)
})

test('the case switcher follows the opening side and dismisses independently', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 1496, height: 816 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#work')
  const tab = page.locator('.more-cases summary')
  for (const right of [true, false]) {
    const id = await page.locator('.tile[data-study]:visible').evaluateAll(
      (tiles, right) =>
        tiles.find((t) => {
          const box = t.getBoundingClientRect()
          return box.x + box.width / 2 > innerWidth / 2 === right
        })?.id,
      right,
    )
    await page.locator('#' + id).press('Enter')
    await expect(tab).toBeVisible()
    const edge = await tab.evaluate((el, right) => {
      const box = el.getBoundingClientRect()
      return right ? innerWidth - box.right : box.left
    }, right)
    expect(Math.abs(edge)).toBeLessThan(1)
    await tab.press('Enter')
    const shot = page.locator('.screen-area [data-shot]').first()
    const original = await shot.getAttribute('data-shot')
    await page.keyboard.press('ArrowRight')
    await expect(shot).toHaveAttribute('data-shot', original!)
    await page.keyboard.press(
      browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab',
    )
    await expect(page.locator('.more-cases a').first()).toBeFocused()
    await page.locator('#case-name').click()
    await expect(page.locator('.more-cases[open]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL('/#work')
  }
})
