import { test, expect } from './local'
import { copy, profile } from '../../src/content/profile'
import { locales, home } from '../../src/domain/routes'
import type { Page } from '@playwright/test'

async function fill(page: Page) {
  await page.locator('#reach').fill(' @example_user ')
  await page.locator('#note').fill(' Private draft 🛠 ')
}
async function privateDraft(page: Page) {
  const state = await page.evaluate(() =>
    JSON.stringify([location.href, history.state, sessionStorage, localStorage, document.cookie]),
  )
  expect(state).not.toMatch(/example_user|Private draft/)
  await expect(page.locator('#reach')).toHaveValue(' @example_user ')
  await expect(page.locator('#note')).toHaveValue(' Private draft 🛠 ')
}
for (const locale of locales) {
  test(locale + ' topics, feedback and UTF-16 counter preserve the layout', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(home(locale) + '?form=success&topic=2#contact')
    const panel = page.locator('#contact')
    const send = panel.locator('#review')
    await expect(send).toBeVisible()
    await expect(panel.locator('address a')).toHaveCount(4)
    await expect(panel.getByRole('textbox')).toHaveCount(2)
    await expect(panel.locator('#note')).toHaveAccessibleName(copy[locale].question)
    await expect(panel.locator('[aria-pressed=true]')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    const box = () =>
      page.evaluate(() =>
        ['#reach', '#note', '#review'].map(
          (id) => document.querySelector(id)!.getBoundingClientRect().y + scrollY,
        ),
      )
    const initial = await box()
    for (const topic of ['vacancy', 'project', 'consultation']) {
      const button = panel.locator('[data-topic="' + topic + '"]')
      await button.press('Enter')
      await button.press('Space')
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(panel.locator('[aria-pressed=true]')).toHaveCount(1)
      await expect(panel.locator('#note')).toHaveAccessibleName(
        await panel.locator('#question [aria-hidden=false]').innerText(),
      )
      expect(await box()).toEqual(initial)
    }
    await send.click()
    await expect(page.locator('#reach')).toBeFocused()
    await expect(panel.locator('[aria-invalid=true]')).toHaveCount(2)
    expect(await box()).toEqual(initial)
    await page.locator('#reach').fill('x')
    await page.keyboard.press('Tab')
    await expect(panel.locator('#reach-error')).toHaveText(copy[locale].badReply)
    await page.locator('#reach').fill('@example')
    await page.locator('#note').fill('  ')
    await send.click()
    await expect(page.locator('#note')).toBeFocused()
    await page.locator('#note').fill('a'.repeat(399))
    await expect(panel.locator('#limit')).toBeEmpty()
    await page.locator('#note').fill('🚀'.repeat(250))
    await expect(panel.locator('#limit')).toHaveText('500 / 500')
    await expect(panel.locator('#reach')).toHaveAttribute('maxlength', '180')
    await expect(panel.locator('#note')).toHaveCSS('resize', 'vertical')
    expect(await panel.evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
  })
  test(
    locale + ' clipboard success and denied permission leave a usable address',
    async ({ page }) => {
      await page.addInitScript(() => {
        let first = true
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            async writeText(value: string) {
              if (!first) throw Error()
              first = false
              document.body.dataset.written = value
            },
          },
        })
      })
      await page.goto(home(locale) + '#contact')
      await page.locator('#copy').click()
      await expect(page.locator('body')).toHaveAttribute('data-written', profile.email)
      await expect(page.locator('.copy-result')).toHaveText(copy[locale].copied)
      await page.locator('#copy').click()
      await expect(page.locator('.copy-result')).toBeEmpty()
      await expect
        .poll(() => page.evaluate(() => window.getSelection()?.toString()))
        .toBe(profile.email)
    },
  )
}
test('draft and current topic survive language, repeated mounts, Back and Forward without storage', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw Error()
    }
  })
  await page.goto('/#contact')
  await fill(page)
  await page.locator('[data-topic=project]').click()
  const toggle = page.locator('header [hreflang]')
  for (const lang of ['en', 'uk', 'en']) {
    await toggle.click()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('#contact [aria-pressed=true]')).toHaveAttribute(
      'data-topic',
      'project',
    )
    await privateDraft(page)
  }
  await page.goBack()
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
  await privateDraft(page)
  await page.goForward()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await privateDraft(page)
  await expect(page.locator('#contact')).toBeInViewport()
  await page.locator('nav a[href="#career"]').click()
  await expect(page.locator('#career')).toBeFocused()
  await page.goBack()
  await expect(page.locator('#contact')).toBeFocused()
  await privateDraft(page)
})
test('unavailable translation keeps the original page and allows retry', async ({ page }) => {
  await page.goto('/#contact')
  await fill(page)
  await page.route(
    '**/en/',
    (r) => r.fulfill({ contentType: 'text/html', body: '<p>Unavailable</p>' }),
    { times: 1 },
  )
  await page.locator('.language').click()
  await expect(page.locator('[data-translation-error]')).toHaveText(copy.uk.translationFailed)
  await privateDraft(page)
  await page.locator('.language').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await privateDraft(page)
})
test('only one POST across language change, then a focused receipt and session marker', async ({
  page,
  baseURL,
}) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const bodies: unknown[] = []
  await page.route(baseURL + '/api/contact', async (route) => {
    const request = route.request()
    expect(request.method()).toBe('POST')
    expect(request.headers()['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/)
    bodies.push(request.postDataJSON())
    await pending
    await route.fulfill({ json: { code: 'sent' } })
  })
  await page.goto('/#contact')
  await fill(page)
  const send = page.locator('#review')
  await expect(send).toHaveCSS('cursor', /cursor-white.+2 2, pointer/)
  const width = await send.evaluate((e) => e.getBoundingClientRect().width)
  await send.click()
  await expect(send).toHaveCSS('cursor', 'progress')
  expect(await send.evaluate((e) => e.getBoundingClientRect().width)).toBe(width)
  await page.locator('#compose').evaluate((f: HTMLFormElement) => f.requestSubmit())
  await expect.poll(() => bodies.length).toBe(1)
  await page.locator('.language').click()
  await expect(send).toHaveText(copy.en.sending)
  await privateDraft(page)
  const panel = page.locator('#inquiry')
  const height = await panel.evaluate((e) => e.getBoundingClientRect().height)
  await send.focus()
  release()
  const receipt = panel.locator('.receipt')
  await expect(receipt).toBeFocused()
  await expect(receipt).toContainText(copy.en.sent)
  await expect(receipt).not.toHaveCSS('cursor', /url/)
  expect(await panel.evaluate((e) => e.getBoundingClientRect().height)).toBe(height)
  await expect(page.locator('#note')).toHaveValue('')
  await page.reload()
  await expect(receipt).toBeVisible()
  expect(bodies).toEqual([
    { locale: 'uk', replyTo: '@example_user', message: 'Private draft 🛠', website: '' },
  ])
  await receipt.locator('a').click()
  await expect(page.locator('#work')).toBeFocused()
})
test('only a matching confirmation succeeds, uncertain retries reuse the key and payload', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = window.fetch
    let n = 0
    window.fetch = async (input, init) => {
      if (input !== '/api/contact') return real(input, init)
      const log = document.body.dataset
      const key = new Headers(init?.headers).get('Idempotency-Key')!
      log.keys = (log.keys ?? '') + key + ' '
      n++
      if (n === 1) return Response.json({ code: 'invalid', field: 'replyTo' }, { status: 422 })
      if (n === 2) return Response.json({ code: 'failed' }, { status: 429 })
      if (n === 3) return Response.json({ code: 'failed' }, { status: 503 })
      if (n === 4) throw new DOMException('Timeout', 'TimeoutError')
      if (n === 5) return Response.json({ code: 'sent' }, { status: 202 })
      if (n === 6) return new Response('OK')
      return Response.json({ code: 'sent' })
    }
  })
  await page.goto('/#contact')
  await fill(page)
  await page.locator('[data-topic=vacancy]').click()
  const send = page.locator('#review'),
    status = page.locator('.line p')
  await send.click()
  await expect(page.locator('#reach')).toBeFocused()
  for (const result of ['failed', 'failed', 'unknown', 'unknown', 'unknown'] as const) {
    await send.click()
    await expect(status).toHaveText(copy.uk[result])
    await privateDraft(page)
  }
  await page.locator('#note').fill('A new request')
  await send.click()
  await expect(page.locator('.receipt')).toBeFocused()
  const keys = (await page.locator('body').getAttribute('data-keys'))!.trim().split(' ')
  expect(keys).toHaveLength(7)
  expect(new Set(keys.slice(3, 6)).size).toBe(1)
  expect(keys[6]).not.toBe(keys[5])
  expect(await page.evaluate(() => sessionStorage.getItem('relief:sent'))).toBe('vacancy')
})
test('narrow layout, offline submission and forced colors retain direct channels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { value: false }))
  await page.goto('/en/#contact')
  await fill(page)
  await page.locator('[data-topic=consultation]').click()
  await page.locator('#review').click()
  await expect(page.locator('.line p')).toHaveText(copy.en.failed)
  await privateDraft(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.emulateMedia({ forcedColors: 'active' })
  await expect(page.locator('#review')).not.toHaveCSS('cursor', /url/)
  await expect(page.locator('.contacts a')).toHaveCount(4)
})
test('scrolling reveals and hides rows in order, focus and reduced motion override the delay', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1496, height: 816 })
  await page.goto('/')
  const section = page.locator('#contact')
  const rows = section.locator('.contacts > [data-wait]')
  await expect(rows).toHaveCount(4)
  await section.evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - innerHeight * 0.18))
  await expect(rows).toHaveCount(2)
  await section.evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - innerHeight * 0.34))
  await expect(rows).toHaveCount(4)
  await page.locator('.contacts a').first().focus()
  await expect(rows).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(section).not.toHaveAttribute('data-pin', '')
  await expect(rows).toHaveCount(0)
})

test('language change from an embedded case returns to its translated tile with the draft', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#contact')
  await fill(page)
  await page.locator('nav a[href="#work"]').click()
  const tile = page.locator('#caviar-berry-entry-opening')
  await tile.press('Enter')
  await expect(page.locator('#case-name')).toBeFocused()
  await page.locator('.language').click()
  await expect(page).toHaveURL('/en/cases/caviar-berry/')
  await expect(page.locator('#case-name')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/en/#work')
  await expect(tile).toBeFocused()
  await page.locator('nav a[href="#contact"]').click()
  await privateDraft(page)
})

test.describe('narrow touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('keeps the topic and text while the viewport shrinks, then submits once', async ({
    page,
    baseURL,
  }) => {
    let calls = 0
    await page.route(baseURL + '/api/contact', async (route) => {
      calls++
      expect(route.request().postDataJSON()).toMatchObject({ topic: 'consultation', locale: 'en' })
      await route.fulfill({ json: { code: 'sent' } })
    })
    await page.goto('/#contact')
    await page.locator('[data-topic=consultation]').tap()
    await fill(page)
    await page.setViewportSize({ width: 390, height: 470 })
    await page.locator('.language').tap()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await privateDraft(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#review').tap()
    await expect(page.locator('.receipt')).toBeVisible()
    await expect(page.locator('.receipt a')).toBeInViewport()
    expect(calls).toBe(1)
  })
})

for (const refusal of [429, 503, 409, 403, 422, 'offline'] as const) {
  test('uncertain attempt survives ' + refusal + ' and translation', async ({ page }) => {
    await page.addInitScript((failure) => {
      const real = window.fetch
      let calls = 0
      let original: string
      window.fetch = async (input, init) => {
        if (input !== '/api/contact') return real(input, init)
        const key = new Headers(init?.headers).get('Idempotency-Key')
        const payload = JSON.stringify([key, init?.body])
        calls++
        if (calls === 1) {
          original = payload
          throw new DOMException('Timeout', 'TimeoutError')
        }
        if (calls === 2 && failure !== 'offline')
          return Response.json(
            failure === 422 ? { code: 'invalid', field: 'message' } : { code: 'failed' },
            { status: failure },
          )
        document.body.dataset.sameAttempt = String(!!key && payload === original)
        return Response.json({ code: 'sent' })
      }
    }, refusal)
    await page.goto('/#contact')
    await fill(page)
    const send = page.locator('#review')
    await send.click()
    await expect(page.locator('.line p')).toHaveText(copy.uk.unknown)
    await page.locator('.language').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    if (refusal === 'offline')
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
      })
    await send.click()
    await expect(send).not.toHaveAttribute('aria-busy', 'true')
    const feedback = await page.locator('.line p').textContent()
    if (refusal === 'offline')
      await page.evaluate(() => Reflect.deleteProperty(navigator, 'onLine'))
    await privateDraft(page)
    await send.click()
    await expect(page.locator('.receipt')).toBeVisible()
    expect.soft(await page.locator('body').getAttribute('data-same-attempt')).toBe('true')
    expect(feedback).toBe(copy.en.unknown)
  })
}

test('conflict keeps the key until the provider refusal is confirmed', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.fetch
    const keys: string[] = []
    window.fetch = async (input, init) => {
      if (input !== '/api/contact') return real(input, init)
      keys.push(new Headers(init?.headers).get('Idempotency-Key')!)
      if (keys.length === 1) return Response.json({ code: 'conflict' }, { status: 409 })
      if (keys.length === 2) return Response.json({ code: 'rejected' }, { status: 502 })
      document.body.dataset.correctRetry = String(
        keys.length === 3 && keys[0] === keys[1] && keys[1] !== keys[2],
      )
      return Response.json({ code: 'sent' })
    }
  })
  await page.goto('/#contact')
  await fill(page)
  const submit = page.locator('#review')
  await submit.click()
  await expect(page.locator('.line p')).toHaveText(copy.uk.unknown)
  await submit.click()
  await expect(page.locator('.line p')).toHaveText(copy.uk.failed)
  await submit.click()
  await expect(page.locator('.receipt')).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-correct-retry', 'true')
})

test('ambiguous HTTP responses cannot release a key or produce a false receipt', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = window.fetch
    let n = 0
    let key: string | null = null
    window.fetch = async (input, init) => {
      if (input !== '/api/contact') return real(input, init)
      const headers = new Headers(init?.headers)
      if (!n) key = headers.get('Idempotency-Key')
      else if (
        !key ||
        key !== headers.get('Idempotency-Key') ||
        headers.get('Idempotency-Check') !== '1'
      )
        document.body.dataset.repeat = 'true'
      n++
      if (n === 1) return new Response('error', { status: 429 })
      if (n === 2) return Response.json({ code: 'rejected', field: 'message' }, { status: 502 })
      if (n === 3) return Response.json({ code: 'sent', field: 'message' })
      return Response.json({ code: 'sent' })
    }
  })
  await page.goto('/#contact')
  await fill(page)
  for (let i = 0; i < 3; i++) {
    await page.locator('#review').click()
    await expect(page.locator('.line p')).toHaveText(copy.uk.unknown, { timeout: 1500 })
    await privateDraft(page)
  }
  await page.locator('#review').click()
  await expect(page.locator('.receipt')).toBeVisible()
  await expect(page.locator('body')).not.toHaveAttribute('data-repeat', 'true')
})
