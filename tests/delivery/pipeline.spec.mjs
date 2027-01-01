import { test as base, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { lab } from './lab.mjs'
const test = base.extend({
  server: [
    async ({ playwright }, use) => {
      expect(playwright.chromium).toBeDefined()
      const server = await lab()
      try {
        await use(server)
      } finally {
        await server.close()
      }
    },
    { scope: 'worker', timeout: 60000 },
  ],
})
const sample = { locale: 'uk', website: '', replyTo: '@synthetic_user', message: 'fixture_marker' }
async function send(server, key = randomUUID(), data = sample, extra = {}) {
  const response = await fetch(server.origin + '/api/contact', {
    method: 'POST',
    headers: {
      Origin: server.origin,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
      ...extra,
    },
    body: JSON.stringify(data),
  })
  expect(response.headers.get('x-robots-tag')).toContain('noindex')
  expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  expect(response.headers.has('access-control-allow-origin')).toBe(false)
  expect(response.headers.get('cache-control')).toContain('no-store')
  const body = await response.json()
  expect(Object.keys(body).every((k) => ['code', 'field'].includes(k))).toBe(true)
  return [response.status, body.code]
}
test.beforeEach(async ({ server }) => {
  server.calls.length = 0
  server.records.length = 0
  server.mode('sent')
  Object.assign(server.setup, {
    enabled: true,
    events: false,
    permit: false,
    source: undefined,
    offset: 0,
    measure: false,
    seed: 'DELETE FROM contact_attempts',
    fault: undefined,
    plan: false,
  })
  await send(server, randomUUID(), sample, { 'Idempotency-Check': '1' })
  server.records.length = 0
})
test.afterEach(async ({ server }) => {
  expect(server.calls.every((c) => c.valid)).toBe(true)
  expect(server.records.every((r) => r.safe)).toBe(true)
})
test('D1 reservation and provider acceptance', async ({ server }) => {
  server.setup.measure = true
  const key = randomUUID()
  expect(await send(server, key)).toEqual([200, 'sent'])
  expect(await send(server, key)).toEqual([200, 'sent'])
  expect(server.calls.length).toBe(1)
  expect(server.records.at(-1).stats.written).toBe(0)
})
const check = { 'Idempotency-Check': '1' }
const states = (server) => Object.fromEntries(server.records.at(-1).rows.map((r) => [r.state, r.n]))
test('invalid inputs have no side effects', async ({ server }) => {
  const key = randomUUID()
  for (const [headers, status] of [
    [{ Origin: 'null' }, 403],
    [{ Origin: server.origin + '0' }, 403],
    [{ 'Content-Type': 'text/plain' }, 415],
    [{ 'Idempotency-Key': 'bad' }, 400],
    [{ 'Idempotency-Check': '0' }, 400],
  ]) {
    expect((await send(server, key, sample, headers))[0]).toBe(status)
  }
  for (const [patch, status] of [
    [{ website: 'bad' }, 400],
    [{ message: '   ' }, 422],
    [{ locale: 'de' }, 400],
    [{ chat: 1 }, 400],
    [{ message: '🍏'.repeat(2200) }, 413],
  ]) {
    expect((await send(server, key, { ...sample, ...patch }))[0]).toBe(status)
  }
  expect(server.calls).toHaveLength(0)
  expect(states(server)).toEqual({})
})
test('one reservation during two and twelve concurrent requests, including a conflicting payload', async ({
  server,
}) => {
  server.mode('slow')
  for (const count of [2, 12]) {
    const key = randomUUID()
    const results = await Promise.all(Array.from({ length: count }, () => send(server, key)))
    expect(results.filter(([s]) => s === 200)).toHaveLength(1)
    expect(results.filter(([s]) => s === 202)).toHaveLength(count - 1)
    expect(await send(server, key, { ...sample, locale: 'en' })).toEqual([409, 'conflict'])
    expect(await send(server, key, { ...sample, message: ' ' + sample.message + ' ' })).toEqual([
      200,
      'sent',
    ])
  }
  expect(server.calls).toHaveLength(2)
  expect(states(server)).toEqual({ sent: 2 })
})
test('the last slot is atomic across keys and a shared source, even across bucket boundaries', async ({
  server,
}) => {
  const id = randomUUID()
  server.setup.offset = 600000 - (Date.now() % 600000) - 3000
  await send(server, id)
  for (let i = 0; i < 3; i++) await send(server)
  server.setup.offset += 4000
  const result = await Promise.all(Array.from({ length: 8 }, () => send(server)))
  expect(result.filter(([s]) => s === 200)).toHaveLength(1)
  expect(result.filter(([s]) => s === 429)).toHaveLength(7)
  expect(await send(server, id)).toEqual([200, 'sent'])
  expect(server.calls).toHaveLength(5)
  expect(states(server)).toEqual({ sent: 5 })
  server.setup.offset += 600000
  expect(await send(server)).toEqual([200, 'sent'])
})
test('global cap applies across distinct sources', async ({ server }) => {
  for (let n = 1; n <= 31; n++) {
    server.setup.source = '192.0.2.' + n
    expect((await send(server))[0]).toBe(n <= 30 ? 200 : 429)
  }
  expect(server.calls).toHaveLength(30)
  expect(states(server)).toEqual({ sent: 30 })
})
for (const [mode, status, state, calls] of [
  ['reject', 502, 'failed', 1],
  ['broken', 202, 'unknown', 1],
  ['disconnect', 202, 'unknown', 1],
  ['timeout', 202, 'unknown', 1],
  ['rollback', 503, null, 0],
  ['unavailable', 503, null, 0],
  ['reserved', 503, 'pending', 0],
  ['before', 202, 'unknown', 0],
  ['write', 202, 'pending', 1],
  ['zero', 202, 'pending', 1],
  ['lost', 202, 'sent', 1],
  ['uncertain-write', 202, 'sent', 1],
  ['missing-readback', 202, 'pending', 0],
  ['unconfirmed', 202, 'pending', 0],
]) {
  test('delivery failure at ' + mode, async ({ server }) => {
    const key = randomUUID()
    server.mode(mode)
    server.setup.fault = mode
    expect((await send(server, key))[0]).toBe(status)
    expect(states(server)).toEqual(state ? { [state]: 1 } : {})
    server.setup.fault = undefined
    server.mode('sent')
    expect((await send(server, key, sample, check))[0]).toBe(
      state === 'sent' ? 200 : state === 'failed' ? 502 : 202,
    )
    expect(server.calls).toHaveLength(calls)
    if (state === 'failed' || !state) expect(await send(server)).toEqual([200, 'sent'])
  })
}
test('expiry, no traffic, bounded concurrent cleanup and read-only checks after deletion', async ({
  server,
}) => {
  const key = randomUUID()
  await send(server, key)
  server.setup.offset = 86400000
  expect(await send(server, key, sample, check)).toEqual([202, 'unknown'])
  expect(states(server)).toEqual({ sent: 1 })
  expect(await send(server, key)).toEqual([202, 'unknown'])
  expect(states(server)).toEqual({})
  expect(await send(server, key, sample, check)).toEqual([202, 'unknown'])
  expect(server.calls).toHaveLength(1)
  server.setup.seed = `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<1000) INSERT INTO contact_attempts SELECT printf('%036d',i),'old','old',i,'sent' FROM n`
  server.setup.plan = true
  expect(await send(server)).toEqual([200, 'sent'])
  const report = server.records.at(-1)
  expect(states(server)).toEqual({ sent: 993 })
  expect(report.detail.join()).toContain('contact_time')
  expect(report.detail.join()).toContain('contact_source_time')
  console.log('cleanup', report.stats, report.detail)
  server.setup.plan = false
  await Promise.all([send(server), send(server)])
  expect(states(server)).toEqual({ sent: 979 })
})
test('a restart, disabled entry point, then compatible restore retain pending and sent', async ({
  server,
}) => {
  const id = randomUUID(),
    other = randomUUID()
  await send(server, id)
  server.setup.fault = 'write'
  await send(server, other)
  server.setup.fault = undefined
  await server.start(true)
  expect(await send(server, id)).toEqual([503, 'failed'])
  await server.start()
  expect(await send(server, id)).toEqual([200, 'sent'])
  expect(await send(server, other)).toEqual([202, 'unknown'])
  expect(server.calls).toHaveLength(2)
  expect(states(server)).toEqual({ pending: 1, sent: 1 })
})

test('cold and warm synthetic timings with a 25 ms provider', async ({ server }) => {
  server.setup.measure = true
  const cold = [],
    warm = []
  for (let i = 0; i < 5; i++) {
    await server.start()
    server.setup.offset += 600001
    for (let j = 0; j < 5; j++) {
      const key = randomUUID()
      expect(await send(server, key)).toEqual([200, 'sent'])
      const row = server.records.at(-1).stats
      expect(row.written).toBeGreaterThanOrEqual(2)
      if (!j) cold.push(row)
      else warm.push(row)
      if (i === 4 && j === 4) {
        await send(server, key, sample, check)
        await send(server)
        console.log(
          'status check and limited',
          server.records.slice(-2).map((r) => r.stats),
        )
      }
    }
  }
  for (const [name, series] of Object.entries({ cold, warm })) {
    console.log(
      name,
      series.length,
      'p50 / p95',
      Object.fromEntries(
        ['total', 'wall', 'sql', 'provider', 'read', 'written'].map((key) => {
          const a = series.map((r) => r[key]).sort((a, b) => a - b)
          return [key, [a[Math.ceil(a.length * 0.5) - 1], a[Math.ceil(a.length * 0.95) - 1]]]
        }),
      ),
    )
  }
  expect(server.calls.length).toBe(25)
})

const browserTest = test.extend({
  page: async ({ page, server }, use) => {
    const unexpected = []
    const endpoint = server.origin + '/api/contact'
    await page.route('**/*', (route) => {
      const request = route.request()
      if (
        new URL(request.url()).origin === server.origin &&
        (request.method() === 'GET' || (request.method() === 'POST' && request.url() === endpoint))
      )
        return route.continue()
      unexpected.push('unexpected request')
      return route.abort()
    })
    page.on('pageerror', (err) => unexpected.push(err.name))
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return
      if (
        msg.location().url === endpoint &&
        /Failed to load resource.*(503|502|429)/i.test(msg.text())
      )
        return
      unexpected.push('console error')
    })
    await use(page)
    expect(unexpected).toEqual([])
  },
})

async function compose(server, page, locale, topic) {
  await page.goto(server.origin + (locale === 'uk' ? '/' : '/en/') + '#contact')
  await expect(page.locator('address a')).toHaveCount(4)
  if (topic) await page.locator('[data-topic=' + topic + ']').press('Enter')
  await page.locator('#reach').fill(sample.replyTo)
  await page.locator('#note').fill(sample.message)
  return page.locator('#review')
}
for (const [locale, topic] of [
  ['uk', 'vacancy'],
  ['en', 'project'],
  ['uk', 'consultation'],
  ['en', undefined],
]) {
  browserTest(
    'browser ' + locale + ' ' + (topic ?? 'without topic') + ' delivers once across translation',
    async ({ server, page }) => {
      server.mode('slow')
      const button = await compose(server, page, locale, topic)
      await button.press('Enter')
      await expect(button).toHaveAttribute('aria-busy', 'true')
      await page.locator('#compose').evaluate((form) => form.requestSubmit())
      await page.locator('.language').click()
      await expect(page.locator('html')).toHaveAttribute('lang', locale === 'uk' ? 'en' : 'uk')
      await expect(page.locator('.receipt')).toBeVisible()
      await expect(page.locator('#note')).toHaveValue('')
      expect(server.calls).toEqual([{ valid: true, locale: 'Мова: ' + locale, topic }])
      expect(states(server)).toEqual({ sent: 1 })
      expect(
        await page.evaluate(() =>
          JSON.stringify([
            globalThis.location.href,
            globalThis.history.state,
            globalThis.sessionStorage,
            globalThis.localStorage,
          ]).includes('fixture_marker'),
        ),
      ).toBe(false)
      await page.reload()
      await expect(page.locator('.receipt')).toBeVisible()
      expect(server.calls.length).toBe(1)
    },
  )
}
browserTest(
  'browser lost confirmation, disabled old tab, translated check restores sent',
  async ({ server, page }) => {
    const button = await compose(server, page, 'uk')
    server.setup.fault = 'lost'
    await button.click()
    const feedback = page.locator('.line p')
    await expect(feedback).toHaveText(await feedback.getAttribute('data-unknown'))
    server.setup.fault = undefined
    server.setup.enabled = false
    await page.locator('.language').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    const refused = page.waitForResponse((r) => r.status() === 503)
    await button.click()
    await refused
    await expect(feedback).toHaveText(await feedback.getAttribute('data-unknown'))
    await expect(page.locator('#note')).toHaveValue(sample.message)
    server.setup.enabled = true
    await button.click()
    await expect(page.locator('.receipt')).toBeVisible()
    expect(server.calls.length).toBe(1)
    expect(server.records.map((r) => r.stats.status)).toEqual([202, 503, 200])
  },
)
browserTest(
  'browser offline and disabled after opening keep both fields and direct contact',
  async ({ server, page }) => {
    const button = await compose(server, page, 'en')
    await page.waitForLoadState('networkidle')
    await page.context().setOffline(true)
    await button.click()
    const feedback = page.locator('.line p')
    await expect(feedback).toHaveText(await feedback.getAttribute('data-failed'))
    expect(server.records.length).toBe(0)
    await page.context().setOffline(false)
    server.setup.enabled = false
    const refused = page.waitForResponse((r) => r.status() === 503)
    await button.click()
    await refused
    await expect(feedback).toHaveText(await feedback.getAttribute('data-failed'))
    await expect(page.locator('#note')).toHaveValue(sample.message)
    await expect(page.locator('#reach')).toHaveValue(sample.replyTo)
    await expect(page.locator('address a')).toHaveCount(4)
    expect(server.calls.length).toBe(0)
  },
)
browserTest.describe('no scripting', () => {
  browserTest.use({ javaScriptEnabled: false })
  browserTest('browser offers direct channels without an API call', async ({ server, page }) => {
    await page.goto(server.origin + '/en/')
    await page.locator('#top a').click()
    await expect(page.locator('address a')).toHaveCount(4)
    await expect(page.locator('address a').first()).toBeInViewport()
    expect(server.records.length).toBe(0)
  })
})

browserTest(
  'browser status check hit by 429 after lost confirmation never resends',
  async ({ server, page }) => {
    const submit = await compose(server, page, 'uk')
    server.setup.fault = 'lost'
    await submit.click()
    const feedback = page.locator('.line p')
    const unknown = await feedback.getAttribute('data-unknown')
    await expect(feedback).toHaveText(unknown)
    server.setup.fault = undefined
    await server.start()
    for (let i = 0; i < 12; i++) {
      await Promise.all(
        Array.from({ length: 10 }, () =>
          send(server, randomUUID(), { ...sample, website: 'filled' }),
        ),
      )
    }
    const refused = page.waitForResponse((r) => r.status() === 429, { timeout: 5000 })
    await submit.click()
    await refused
    await expect(feedback).toHaveText(unknown)
    await server.start()
    await submit.click()
    await expect(page.locator('.receipt')).toBeVisible()
    expect(server.calls.length).toBe(1)
    expect(states(server)).toEqual({ sent: 1 })
  },
)

for (const intermediate of ['disabled', 'lost']) {
  browserTest(
    'browser returns to an uncertain draft after another ' + intermediate + ' submission',
    async ({ server, page }) => {
      const submit = await compose(server, page, 'uk')
      server.setup.events = true
      server.setup.permit = true
      server.setup.fault = 'lost'
      const feedback = page.locator('.line p')
      await submit.click()
      await expect(feedback).toHaveText(await feedback.getAttribute('data-unknown'))
      await page.locator('#note').fill('changed draft')
      server.setup.enabled = intermediate !== 'disabled'
      await submit.click()
      await expect(feedback).toHaveText(
        await feedback.getAttribute(intermediate === 'disabled' ? 'data-failed' : 'data-unknown'),
      )
      server.setup.enabled = true
      server.setup.fault = undefined
      await page.locator('#note').fill('')
      await page.locator('#reach').fill('')
      expect(
        await page.evaluate(() => [
          globalThis.sessionStorage.length,
          globalThis.localStorage.length,
        ]),
      ).toEqual([0, 0])
      await page.locator('.language').click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await page.locator('#reach').fill(sample.replyTo)
      await page.locator('#note').fill(' ' + sample.message + ' ')
      const retry = page.waitForRequest((r) => r.method() === 'POST')
      await submit.click()
      const final = await retry
      await expect(page.locator('.receipt')).toBeVisible()
      expect.soft(server.calls.length).toBe(intermediate === 'disabled' ? 1 : 2)
      expect.soft(final.headers()['idempotency-check']).toBe('1')
      expect(final.postDataJSON().locale).toBe('uk')
      expect(server.read('SELECT name FROM daily_metrics')).toEqual([])
    },
  )
}

test('equivalent IPv6 representations share one source quota', async ({ server }) => {
  server.setup.source = '2001:db8::1'
  for (let i = 0; i < 5; i++) expect((await send(server))[0]).toBe(200)
  server.setup.source = '2001:0DB8:0:0:0:0:0:1'
  expect((await send(server))[0]).toBe(429)
  expect(server.calls.length).toBe(5)
})

test('IPv4 and its mapped IPv6 form share the same quota', async ({ server }) => {
  server.setup.source = '192.0.2.1'
  for (let i = 0; i < 5; i++) expect((await send(server))[0]).toBe(200)
  server.setup.source = '::ffff:192.0.2.1'
  expect((await send(server))[0]).toBe(429)
  expect(server.calls.length).toBe(5)
})

test('parallel changes of payload cannot steal a reservation or its confirmation', async ({
  server,
}) => {
  server.mode('slow')
  const key = randomUUID()
  const versions = [
    sample,
    { ...sample, topic: 'project' },
    { ...sample, message: 'different' },
    { ...sample, replyTo: '@other' },
    { ...sample, locale: 'en' },
  ]
  const results = await Promise.all(versions.map((value) => send(server, key, value)))
  expect(results.filter(([status]) => status === 200)).toHaveLength(1)
  expect(results.filter(([status]) => status === 409)).toHaveLength(4)
  for (const [i, value] of versions.entries())
    expect(await send(server, key, value, check)).toEqual(results[i])
  expect(server.calls).toHaveLength(1)
  expect(states(server)).toEqual({ sent: 1 })
})

test('a request arriving late from the previous bucket still shares the last slot', async ({
  server,
}) => {
  server.setup.offset = 3000 - (Date.now() % 600000)
  for (let i = 0; i < 5; i++) expect((await send(server))[0]).toBe(200)
  server.setup.offset -= 6000
  expect((await send(server))[0]).toBe(429)
  expect(server.calls).toHaveLength(5)
})
