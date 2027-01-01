import { test as base, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { lab } from './lab.mjs'
import { limits, batchSql } from '../../src/server/metrics.ts'

const test = base.extend({
  server: [
    async ({ playwright }, use) => {
      expect(playwright.chromium).toBeDefined()
      const server = await lab({ actions: true })
      try {
        await use(server)
      } finally {
        await server.close()
      }
    },
    { scope: 'worker', timeout: 60000 },
  ],
})
const click = { name: 'cta_click', locale: 'uk' }
async function events(server, packet = [click], headers = {}) {
  const r = await fetch(server.origin + '/api/events', {
    method: 'POST',
    headers: { Origin: server.origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(packet),
  })
  expect(r.headers.get('cache-control')).toBe('no-store')
  expect(r.headers.get('x-robots-tag')).toContain('noindex')
  expect(r.headers.has('access-control-allow-origin')).toBe(false)
  expect(await r.text()).toBe('')
  return r.status
}
async function send(server, key = randomUUID(), check = false, locale = 'uk') {
  const r = await fetch(server.origin + '/api/contact', {
    method: 'POST',
    headers: {
      Origin: server.origin,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
      ...(check ? { 'Idempotency-Check': '1' } : {}),
    },
    body: JSON.stringify({
      locale,
      website: '',
      topic: 'project',
      message: 'fixture_marker',
      replyTo: '@synthetic_user',
    }),
  })
  return r.status
}
const rows = (server) => server.read('SELECT * FROM daily_metrics ORDER BY name,locale')
const sum = (server, name) =>
  rows(server)
    .filter((r) => r.name === name)
    .reduce((n, r) => n + r.total, 0)
const sent = (server) => sum(server, 'contact_sent')
test.beforeEach(async ({ server }) => {
  server.calls.length = 0
  server.mode('sent')
  Object.assign(server.setup, {
    enabled: true,
    permit: true,
    events: true,
    measure: false,
    offset: 0,
    metricFault: undefined,
    fault: undefined,
    seed: 'DELETE FROM contact_attempts; DELETE FROM daily_metrics;',
  })
  await send(server, randomUUID(), true)
  server.records.length = 0
  expect(rows(server)).toEqual([])
})
test('closed batches and independent permissions', async ({ server }) => {
  for (const extra of [
    { name: 'contact_sent' },
    { channel: 'fixture_marker' },
    { name: 'case_open', caseId: 'bokko', source: 'other' },
    { name: 'case_open', caseId: 'alpaca-expo', source: 'approach' },
    { name: 'contact_click', channel: 'other' },
    { count: 5 },
    { url: 'fixture_marker' },
    { locale: 'ua' },
  ]) {
    expect(await events(server, [click, { ...click, ...extra }])).toBe(400)
  }
  expect(await events(server, [click], { Origin: 'null' })).toBe(403)
  server.setup.events = false
  expect(await events(server)).toBe(503)
  expect(await send(server)).toBe(200)
  server.setup.events = true
  server.setup.permit = false
  expect(await events(server)).toBe(503)
  expect(await send(server)).toBe(200)
  expect(rows(server)).toEqual([])
  server.setup.permit = true
  server.setup.enabled = false
  expect(await events(server, [click, click])).toBe(204)
  expect(sum(server, 'cta_click')).toBe(2)
  expect(await send(server)).toBe(503)
})
test('concurrent increments, both last slots and a failing final row', async ({ server }) => {
  const packet = [click, click, { locale: 'en', name: 'contact_click', channel: 'GitHub' }]
  const parallel = () => Promise.all(Array.from({ length: 8 }, () => events(server, packet)))
  expect(await parallel()).toEqual(Array(8).fill(204))
  expect(sum(server, 'cta_click')).toBe(16)
  expect(sum(server, 'contact_click')).toBe(8)
  console.log(
    'packet',
    server.records.at(-1).stats,
    server
      .read('EXPLAIN QUERY PLAN ' + batchSql, '2024-03-01', '[]', 3000, 8000)
      .map((row) => row.detail),
  )
  for (const [name, remain] of [
    ['batches', 1],
    ['actions', 3],
  ]) {
    server.setup.seed =
      'UPDATE daily_metrics SET total=0; UPDATE daily_metrics SET total=' +
      (limits[name] - remain) +
      " WHERE name='" +
      name +
      "'"
    await send(server, randomUUID(), true)
    expect((await parallel()).sort()).toEqual([204, ...Array(7).fill(429)])
    expect(sum(server, 'cta_click')).toBe(2)
    expect(sum(server, name)).toBe(limits[name])
  }
  console.log('limited', server.records.at(-1).stats)
  expect(await send(server)).toBe(200)
  await expect.poll(() => sent(server)).toBe(1)
  server.setup.seed =
    "UPDATE daily_metrics SET total=0; CREATE TRIGGER fail_last BEFORE INSERT ON daily_metrics WHEN NEW.name='actions' BEGIN SELECT RAISE(ABORT,'limit'); END;"
  expect(await events(server, packet)).toBe(503)
  expect(sum(server, 'cta_click')).toBe(0)
  server.setup.seed = 'DROP TRIGGER fail_last'
  expect(await events(server, packet)).toBe(204)
})
test('only a new committed sent counts despite concurrency, expiry and replay', async ({
  server,
}) => {
  for (const count of [2, 12]) {
    const key = randomUUID()
    const results = await Promise.all(Array.from({ length: count }, () => send(server, key)))
    expect(results).toContain(200)
    expect(await send(server, key)).toBe(200)
    expect(await send(server, key, true)).toBe(200)
    expect(await send(server, key, false, 'en')).toBe(409)
    expect(server.calls.length).toBe(count === 2 ? 1 : 2)
    await expect.poll(() => sent(server)).toBe(server.calls.length)
    server.setup.seed = 'DELETE FROM contact_attempts'
    expect(await send(server, key, true)).toBe(202)
    expect(sent(server)).toBe(server.calls.length)
  }
  expect(rows(server)).toEqual([expect.objectContaining({ locale: 'uk', dimension: '', total: 2 })])
})
for (const fault of [
  'lost',
  'uncertain-write',
  'zero',
  'write',
  'unconfirmed',
  'reject',
  'broken',
]) {
  test('no confirmation count on ' + fault, async ({ server }) => {
    const key = randomUUID()
    server.setup.fault = fault
    server.mode(fault)
    expect(await send(server, key)).toBe(fault === 'reject' ? 502 : 202)
    server.setup.fault = undefined
    await send(server, key, true)
    expect(sent(server)).toBe(0)
    expect(server.calls.length).toBe(fault === 'unconfirmed' ? 0 : 1)
  })
}
for (const fault of ['throw', 'schedule', 'lost', 'stall']) {
  test('independent confirmation when metric fails at ' + fault, async ({ server }) => {
    server.setup.metricFault = fault
    const key = randomUUID()
    expect(await send(server, key)).toBe(200)
    expect(await send(server, key)).toBe(200)
    expect(await send(server, key, true)).toBe(200)
    expect(server.calls).toHaveLength(1)
    expect(sent(server)).toBe(fault === 'lost' ? 1 : 0)
  })
}

const browserTest = test.extend({
  page: async ({ page, server }, use) => {
    const unexpected = []
    await page.context().route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (
        url.origin === server.origin &&
        (req.method() === 'GET' ||
          (req.method() === 'POST' &&
            ['/api/contact', '/api/events'].includes(url.pathname + url.search)))
      )
        return route.continue()
      unexpected.push(req.method())
      return route.abort()
    })
    page.on('pageerror', (e) => unexpected.push(e.name))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await use(page)
    expect(unexpected).toEqual([])
  },
})
const permission = (page, value) =>
  page.evaluate((value) => {
    globalThis.window.syntheticPermission = value
    globalThis.window.dispatchEvent(new globalThis.Event('permission'))
  }, value)
for (const locale of ['uk', 'en']) {
  browserTest('browser actions match network and counters ' + locale, async ({ page, server }) => {
    const packets = []
    page.on('request', (req) => {
      if (req.url() === server.origin + '/api/events')
        packets.push({ body: req.postDataJSON(), headers: req.headers() })
    })
    const path = locale === 'uk' ? '/' : '/en/'
    await page.goto(server.origin + path + '?ignored=yes')
    const cta = page.locator('#top a')
    await cta.press('Enter')
    await permission(page, false)
    await cta.press('Enter')
    await permission(page, true)
    await cta.press('Enter')
    await permission(page, false)
    await page.waitForTimeout(380)
    expect(packets).toEqual([])
    await permission(page, true)
    await cta.press('Enter')
    await page.locator('[data-cv]').press('Enter')
    await page.locator('dialog [download]').press('Enter')
    await page.keyboard.press('Escape')
    await page.evaluate(() =>
      globalThis.document
        .querySelector('address a')
        .addEventListener('click', (event) => event.preventDefault()),
    )
    await page.locator('address a').first().press('Enter')
    await page.locator('#note').fill('fixture_marker')
    await page.locator('nav a[href="#work"]').click()
    const tile = page.locator('#caviar-berry-entry-opening')
    await tile.press('Enter')
    await expect(page.locator('#case-name')).toBeFocused()
    await page.goBack()
    await expect(tile).toBeFocused()
    await page.goForward()
    await expect(page.locator('#case-name')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(tile).toBeFocused()
    await page.locator('.language').click()
    const next = locale === 'en' ? 'uk' : 'en'
    await expect(page.locator('html')).toHaveAttribute('lang', next)
    await page.locator('#top a').press('Enter')
    await expect.poll(() => sum(server, 'actions')).toBe(6)
    expect(sum(server, 'batches')).toBe(packets.length)
    expect(packets.flatMap((p) => p.body)).toEqual([
      { name: 'cta_click', locale },
      { name: 'cv_download_click', locale },
      { name: 'contact_click', locale, channel: 'Email' },
      { name: 'case_open', locale, caseId: 'caviar-berry', source: 'gallery' },
      { name: 'locale_change', locale: next },
      { name: 'cta_click', locale: next },
    ])
    for (const { headers } of packets) {
      expect(headers.cookie).toBeUndefined()
      expect(headers.origin).toBe(server.origin)
      if (headers.referer) expect(headers.referer).toBe(server.origin + '/')
    }
    await page.locator('#reach').fill('@synthetic_user')
    await page.locator('#review').dblclick()
    await expect(page.locator('.receipt')).toBeVisible()
    await expect.poll(() => sent(server)).toBe(1)
    expect(rows(server).find((r) => r.name === 'contact_sent').locale).toBe(next)
    expect(server.calls.length).toBe(1)
  })
}

browserTest(
  'browser document language transfer, explicit approach visit and restore',
  async ({ page, server }) => {
    await page.addInitScript(() => {
      globalThis.window.syntheticPermission = true
    })
    await page.goto(server.origin + '/')
    await page.locator('.language').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect.poll(() => sum(server, 'locale_change')).toBe(1)
    await page.locator('nav a[href="#about"]').click()
    const answer = page.locator('#answer-scope')
    await answer.press('Enter')
    await expect(page.locator('#case-name')).toBeFocused()
    await expect.poll(() => sum(server, 'case_open')).toBe(1)
    expect(rows(server).find((r) => r.name === 'case_open').dimension).toBe('caviar-berry/approach')
    await page.locator('.language').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
    await expect.poll(() => sum(server, 'locale_change')).toBe(2)
    await page.reload()
    await page.goBack()
    await expect(page.locator('#case-name')).toBeVisible()
    expect(sum(server, 'case_open')).toBe(1)
    expect(sum(server, 'locale_change')).toBe(2)
  },
)

browserTest(
  'browser interruption, denied storage and disabled old tab',
  async ({ page, server }) => {
    await page.addInitScript(() => {
      Object.defineProperty(globalThis.window, 'sessionStorage', {
        get() {
          throw new Error()
        },
      })
    })
    await page.goto(server.origin + '/')
    const cta = page.locator('#top a')
    await cta.click()
    await page.locator('.language').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(rows(server)).toEqual([])
    await permission(page, true)
    await page.locator('nav a[href="#work"]').click()
    const gate = Promise.withResolvers()
    await page.route('**/en/cases/caviar-berry/', async (route) => {
      await gate.promise
      await route.continue()
    })
    await page.locator('#caviar-berry-entry-opening').press('Enter')
    await expect(page.locator('#work')).toHaveAttribute('aria-busy', 'true')
    await page.keyboard.press('Escape')
    gate.resolve()
    server.setup.events = false
    const pending = page.waitForResponse((r) => r.url() === server.origin + '/api/events')
    await cta.click()
    const response = await pending
    expect(response.status()).toBe(503)
    expect(response.request().postDataJSON()).toEqual([{ name: 'cta_click', locale: 'en' }])
    expect(rows(server)).toEqual([])
    expect(await send(server)).toBe(200)
    expect(server.calls.length).toBe(1)
  },
)

test('withdrawing permission during delivery suppresses the optional write', async ({ server }) => {
  server.setup.revoke = true
  try {
    expect(await send(server)).toBe(200)
    expect(server.calls).toHaveLength(1)
    expect(sent(server)).toBe(0)
  } finally {
    delete server.setup.revoke
  }
})

test('concurrent event traffic cannot consume a contact slot', async ({ server }) => {
  // Start with a fresh isolate so the preceding quota tests cannot consume these slots.
  await server.start()
  const work = Array.from({ length: 25 }, () => events(server, [click, click]))
  expect(await send(server)).toBe(200)
  expect(await Promise.all(work)).toEqual(Array(25).fill(204))
  await expect.poll(() => sent(server)).toBe(1)
  expect(sum(server, 'cta_click')).toBe(50)
  expect(server.calls.length).toBe(1)
})

test('missing counters do not roll back a delivery', async ({ server }) => {
  server.setup.seed = 'ALTER TABLE daily_metrics RENAME TO paused_metrics'
  try {
    expect(await events(server)).toBe(503)
    expect(await send(server)).toBe(200)
    expect(server.calls).toHaveLength(1)
  } finally {
    server.setup.seed = 'ALTER TABLE paused_metrics RENAME TO daily_metrics'
    await send(server, randomUUID(), true)
  }
  expect(sent(server)).toBe(0)
})
