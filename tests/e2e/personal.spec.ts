import type { Locator, Page } from '@playwright/test'
import { expect, test } from './local'
import { alternate, home, locales } from '../../src/domain/routes'

const current = (link: Locator) => link.locator('[data-scene]:not([inert])')

async function visit(page: Page, url = '/', width = 1496, height = 816) {
  await page.setViewportSize({ width, height })
  await page.goto(url + '#personal')
  await page.evaluate(() => document.fonts.ready)
  const section = page.locator('#personal')
  const links = section.getByRole('link')
  await expect(links.first()).toBeInViewport()
  return {
    section,
    flight: links.first(),
    library: links.last(),
    band: section.locator('.pastimes'),
  }
}

for (const locale of locales) {
  test(locale + ' loads only posters and browses both projects independently', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const media: string[] = []
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname
      if (/^\/media\/(uptilt|buildarium)\//.test(path)) media.push(path)
    })
    const { section, flight, library, band } = await visit(page, home(locale))
    await expect(flight).toHaveAccessibleName('upTilt')
    await expect(library).toHaveAccessibleName('Buildarium')
    await expect(flight).toHaveAttribute('href', 'https://annakotl.github.io/upTilt/uk/')
    await expect(library).toHaveAttribute('href', 'https://buildarium.pages.dev/')
    await expect(section.locator('a[target="_blank"][rel~=noreferrer]')).toHaveCount(2)
    await expect(band.locator('li svg')).toHaveCount(10)
    await expect(band).toContainText(locale === 'uk' ? 'Кіт Флеш' : 'Flash the cat')
    expect(await band.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await section.evaluate((el) =>
      Promise.all(Array.from(el.querySelectorAll('img'), (image) => image.decode())),
    )
    expect(media.sort()).toEqual([
      '/media/buildarium/light-' + locale + '.webp',
      '/media/uptilt/flight.webp',
    ])
    await library.press('ArrowRight')
    await expect(current(library).locator('img')).toHaveCount(2)
    for (const key of ['gate', 'plan', 'goggles', 'flight']) {
      await flight.press('ArrowRight')
      await expect(current(flight)).toHaveAttribute('data-scene', key)
    }
    await expect(current(library)).toHaveAttribute('data-scene', 'desktop')
    await expect(section.getByRole('status').first()).not.toBeEmpty()
    await library.press('ArrowLeft')
    await expect(current(library)).toHaveAttribute('data-scene', 'library')
    await expect(section.locator('[data-scene]')).toHaveCount(2)
    await flight.hover()
    expect(await section.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  })

  test(locale + ' restores the translated pair and strip position on a phone', async ({ page }) => {
    const { library, band } = await visit(page, home(locale), 390, 844)
    await library.press('ArrowRight')
    await expect(current(library).locator('img')).toHaveCount(2)
    await band.evaluate((el) => {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.65
    })
    const next = alternate(locale)
    await page.locator('header [hreflang]').click()
    await expect(page).toHaveURL(home(next) + '#personal')
    await expect(current(library).locator('img').last()).toHaveAttribute(
      'src',
      '/media/buildarium/phone' + (next === 'en' ? '-en' : '') + '.webp',
    )
    await expect
      .poll(() => band.evaluate((el) => el.scrollLeft / (el.scrollWidth - el.clientWidth)))
      .toBeCloseTo(0.65, 2)
    await expect(band).toBeInViewport({ ratio: 0.99 })
  })
}

test('keeps the poster until both files decode and ignores stale responses', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/buildarium/phone.webp', async (r) => {
    await held
    await r.continue()
  })
  const { library } = await visit(page)
  const request = page.waitForRequest('**/buildarium/phone.webp')
  await library.press('ArrowRight')
  await request
  await expect(current(library)).toHaveAttribute('data-scene', 'library')
  await library.press('ArrowRight')
  await expect(current(library)).toHaveAttribute('data-scene', 'admin')
  const response = page.waitForResponse('**/buildarium/phone.webp')
  release()
  await (await response).finished()
  await expect(library.locator('[data-scene]')).toHaveCount(1)
  await expect(current(library)).toHaveAttribute('data-scene', 'admin')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(current(library)).toHaveAttribute('data-scene', 'library')
})

test('a corrupt image leaves the current scene intact', async ({ page }) => {
  await page.route('**/buildarium/phone.webp', (r) =>
    r.fulfill({ contentType: 'image/webp', body: 'invalid' }),
  )
  const { library } = await visit(page)
  const response = page.waitForResponse('**/buildarium/phone.webp')
  await library.press('ArrowRight')
  await (await response).finished()
  await library.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
  await expect(current(library)).toHaveAttribute('data-scene', 'library')
  await library.press('ArrowLeft')
  await expect(current(library)).toHaveAttribute('data-scene', 'admin')
})

test('a drag browses without activating the project link or changing history', async ({
  page,
  context,
}) => {
  const { flight, band } = await visit(page)
  const length = await page.evaluate(() => history.length)
  for (const target of [flight, band]) {
    await target.hover()
    const box = (await target.boundingBox())!
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 8 })
    await page.mouse.up()
    if (target === flight) await expect(current(flight)).toHaveAttribute('data-scene', 'gate')
  }
  expect(context.pages()).toHaveLength(1)
  expect(await page.evaluate(() => history.length)).toBe(length)
  await expect.poll(() => band.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50)
  await band.press('Home')
  await expect.poll(() => band.evaluate((el) => el.scrollLeft)).toBe(0)
  await band.press('ArrowRight')
  await expect.poll(() => band.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50)
  await band.press('End')
  await expect
    .poll(() => band.evaluate((el) => Math.abs(el.scrollWidth - el.clientWidth - el.scrollLeft)))
    .toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => band.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await expect(flight.locator('[data-scene]')).toHaveCount(1)
})

test.describe('static personal section', () => {
  test.use({ javaScriptEnabled: false })
  test('retains the links, images and interests', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/en/#personal')
    const section = page.locator('#personal')
    const band = section.locator('.pastimes')
    await expect(section.getByRole('link')).toHaveCount(2)
    await expect(section.locator('img')).toHaveCount(2)
    await expect(band.getByRole('listitem')).toHaveCount(10)
  })
})
