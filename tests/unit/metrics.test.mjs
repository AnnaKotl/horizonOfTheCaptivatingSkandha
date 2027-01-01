import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { report, dictionary } from '../../scripts/report.mjs'
import { cases, approaches, channels, aggregate } from '../../src/domain/events.ts'
import { parsePortfolio, readPortfolio } from '../../src/content/catalogue.ts'
import { createEvents } from '../../functions/api/events.ts'
import { confirmed } from '../../src/server/metrics.ts'

const ddl = readFileSync('migrations/0002_metrics.sql', 'utf8')
const insert = "INSERT INTO daily_metrics VALUES(?,'cta_click','uk','',?)"
test('closed event dictionary stays in sync with ready content and SQL', () => {
  const portfolio = parsePortfolio(readPortfolio())
  assert.deepEqual(
    cases,
    portfolio.cases
      .filter((c) => c.ready)
      .map((c) => c.id)
      .sort(),
  )
  assert.deepEqual(
    approaches,
    [...new Set(portfolio.approach.map((a) => a.caseId).filter(Boolean))].sort(),
  )
  assert.deepEqual(
    [...channels].sort(),
    ['Email', ...portfolio.profile.channels.map((c) => c.name)].sort(),
  )
  const db = new DatabaseSync(':memory:')
  db.exec(ddl)
  const stmt = db.prepare("INSERT INTO daily_metrics VALUES('2024-02-29',?,?,?,1)")
  for (const { name, locale, dimension } of dictionary) stmt.run(name, locale, dimension)
  for (const row of [
    ['cta_click', 'uk', 'url'],
    ['contact_sent', 'en', 'vacancy'],
    ['case_open', 'en', 'private/gallery'],
    ['contact_click', 'uk', 'other'],
  ])
    assert.throws(() => stmt.run(...row))
  for (const value of [-1, 0.5, 'text', null])
    assert.throws(() => db.prepare(insert).run('2024-03-01', value))
  db.close()
})
for (const day of ['2024-03-01', '2027-01-01']) {
  test('period boundaries, unknown coverage and read-only totals at ' + day, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'relief-report-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const file = join(dir, 'local.sqlite')
    const db = new DatabaseSync(file)
    db.exec(ddl)
    assert(
      report(file, day).every((r) => r.current === null && r.previous === null && r.delta === null),
    )
    const date = (i) => new Date(Date.parse(day) - i * 86400000).toISOString().slice(0, 10)
    const put = db.prepare(insert)
    for (let i = 0; i <= 61; i++) put.run(date(i), i === 0 || i === 61 ? 99999 : i)
    db.prepare(
      "INSERT INTO daily_metrics VALUES(?,'contact_sent','en','',0),(?,'contact_sent','en','',3)",
    ).run(date(10), date(1))
    const before = readFileSync(file)
    const rows = report(file, day)
    assert.deepEqual(readFileSync(file), before)
    for (const n of [7, 30]) {
      const r = rows.find((r) => r.n === n && r.name === 'cta_click' && r.locale === 'uk')
      assert.deepEqual([r.start_day, r.split_day, r.end_day], [date(n * 2), date(n), day])
      const current = (n * (n + 1)) / 2,
        previous = (n * (3 * n + 1)) / 2
      assert.deepEqual(
        [r.current, r.previous, r.delta, r.change_pct],
        [
          current,
          previous,
          current - previous,
          Number(((100 * (current - previous)) / previous).toFixed(2)),
        ],
      )
      assert.equal(r.current_days, n)
    }
    const sent = rows.find((r) => r.n === 7 && r.locale === 'en' && r.name === 'contact_sent')
    assert.deepEqual([sent.previous, sent.current, sent.delta, sent.change_pct], [0, 3, 3, null])
    db.prepare('DELETE FROM daily_metrics WHERE day=?').run(date(7))
    assert.equal(
      report(file, day).find((r) => r.n === 7 && r.name === 'cta_click' && r.locale === 'uk')
        .current_days,
      6,
    )
    assert.throws(() => report(file, '2026-02-29'))
    db.close()
  })
}
const origin = 'http://127.0.0.1:8788'
const click = { name: 'cta_click', locale: 'en' }
test('malformed or forged batches never reach counters', async () => {
  for (const payload of [
    null,
    [],
    Array(9).fill(click),
    [click, null],
    [click, { ...click, name: 'contact_sent' }],
    ...['url', 'key', 'id', 'email', 'ip', 'time', '__proto__', 'timestamp', 'topic'].map((k) => [
      { ...click, [k]: 'fixture_marker' },
    ]),
  ])
    assert.equal(aggregate(payload), undefined)
  let writes = 0
  const env = {
    DB: {
      prepare() {
        writes++
        throw Error()
      },
    },
    SITE_ORIGIN: origin,
    APP_ENV: 'local',
    EVENTS_ENABLED: 'true',
  }
  const run = createEvents(() => true)
  const check = async (body, expected, headers = {}, path = '/api/events', method = 'POST') => {
    const request = new Request(origin + path, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
      body,
      duplex: 'half',
    })
    const response = await run({ env, request })
    assert.equal(response.status, expected)
    assert.equal(await response.text(), '')
  }
  const json = JSON.stringify([click])
  await check(json, 403, {}, '/api/events?x=y')
  await check(json, 405, {}, '/api/events', 'PUT')
  await check(json, 415, { 'Content-Type': 'application/json;charset=ascii' })
  await check(json, 415, { 'Content-Encoding': 'gzip' })
  await check(json, 400, { 'Content-Length': '1' })
  await check(new Uint8Array([255]), 400)
  await check('а'.repeat(1025), 413)
  await check(json, 413, { 'Content-Length': '2049' })
  await check(
    new globalThis.ReadableStream({
      start(c) {
        c.error(Error())
      },
    }),
    400,
  )
  await check(new globalThis.ReadableStream(), 408)
  assert.equal(writes, 0)
})
test('isolate limit does not spend a database call and cannot enable preview', async () => {
  const env = { DB: {}, SITE_ORIGIN: origin, APP_ENV: 'local', EVENTS_ENABLED: 'true' }
  const run = createEvents(
    () => true,
    () => 1,
  )
  const request = () =>
    new Request(origin + '/api/events', { method: 'POST', headers: { Origin: origin } })
  for (let i = 0; i < 60; i++) assert.equal((await run({ request: request(), env })).status, 415)
  assert.equal((await run({ request: request(), env })).status, 429)
  assert.equal((await createEvents()({ request: request(), env })).status, 503)
})
test('confirmed day uses UTC and rejected scheduling starts no work', async () => {
  let task
  const days = []
  const db = {
    prepare: () => ({
      bind(day) {
        days.push(day)
        return this
      },
      run: async () => {
        throw Error()
      },
    }),
  }
  assert.throws(() =>
    confirmed(db, 'uk', 0, () => {
      throw Error()
    }),
  )
  for (const now of [Date.parse('2024-03-01') - 1, Date.parse('2024-03-01')]) {
    confirmed(db, 'en', now, (p) => {
      task = p
    })
    await task
  }
  assert.deepEqual(days, ['2024-02-29', '2024-03-01'])
})
