// Only copied into the temporary test project. No visitor-controlled switches.
import { createContact } from '../../app/api/contact.ts'

const control = 'STUB_ORIGIN'
const info = async (path, body) =>
  (await fetch(control + path, { method: 'POST', body: JSON.stringify(body) })).json()
const post = (_url, init) => fetch(control + '/provider', init)
const handler = createContact({ post, now: Date.now })

export async function onRequest(ctx) {
  const setup = await info('/setup', {})
  const db = ctx.env.DB
  if (setup.seed) await db.exec(setup.seed)
  const stats = { read: 0, written: 0, sql: 0, wall: 0, provider: 0 }
  async function measureSQL(action) {
    const start = Date.now()
    try {
      return await action
    } finally {
      stats.wall += Date.now() - start
    }
  }
  function record(result) {
    stats.read += result.meta.rows_read
    stats.written += result.meta.rows_written
    stats.sql += result.meta.duration
  }
  const plans = []
  const observed = {
    prepare(sql) {
      if (sql.includes('daily_metrics')) {
        return {
          bind(...args) {
            return {
              async run() {
                if (setup.metricFault === 'throw') throw Error()
                if (setup.metricFault === 'stall') return new Promise(() => {})
                const result = await db
                  .prepare(sql)
                  .bind(...args)
                  .run()
                if (setup.metricFault === 'lost') throw Error()
                return result
              },
            }
          },
        }
      }
      return {
        bind(...args) {
          const stmt = db.prepare(sql).bind(...args)
          if (setup.plan)
            plans.push(
              db
                .prepare('EXPLAIN QUERY PLAN ' + sql)
                .bind(...args)
                .all(),
            )
          if (sql.startsWith('SELECT'))
            return {
              stmt,
              async first() {
                const result = await measureSQL(stmt.all())
                record(result)
                return result.results[0] ?? null
              },
            }
          if (sql.startsWith('UPDATE'))
            return {
              async run() {
                if (setup.fault === 'write') throw Error()
                if (setup.fault === 'zero')
                  return db
                    .prepare(sql + ' AND 0')
                    .bind(...args)
                    .run()
                const result = await measureSQL(stmt.run())
                if (setup.fault === 'lost') throw Error()
                if (setup.fault === 'uncertain-write') return { ...result, success: false }
                record(result)
                return result
              },
            }
          return { stmt }
        },
      }
    },
    async batch(entries) {
      if (setup.fault === 'unavailable') throw Error()
      if (setup.fault === 'rollback')
        entries.push({ stmt: db.prepare("INSERT INTO contact_attempts (state) VALUES ('broken')") })
      const results = await measureSQL(db.batch(entries.map((e) => e.stmt)))
      if (setup.fault === 'reserved') throw Error()
      if (setup.fault === 'missing-readback') results[1].results = []
      if (setup.fault === 'unconfirmed') results[0].success = false
      results.forEach(record)
      return results
    },
  }
  const env = {
    ...ctx.env,
    DB: setup.measure || setup.fault || setup.plan || setup.metricFault ? observed : db,
    EVENTS_ENABLED: setup.events ? 'true' : 'false',
    CONTACT_ENABLED: setup.enabled ? 'true' : 'false',
  }
  const start = Date.now()
  const run =
    setup.events || setup.offset || setup.source || setup.fault || setup.measure
      ? createContact({
          permit: () => setup.permit,
          now: () => Date.now() + setup.offset,
          post: async (url, init) => {
            if (setup.fault === 'before') throw Error()
            const t = Date.now()
            const result = await post(url, init)
            if (setup.revoke) setup.permit = false
            stats.provider = Date.now() - t
            return result
          },
        })
      : handler
  const request = new Request(ctx.request)
  if (setup.source) request.headers.set('CF-Connecting-IP', setup.source)
  const referrer = request.headers.get('Referer')
  if (referrer && referrer !== env.SITE_ORIGIN + '/') throw Error('Unexpected path in referrer')
  const result = await run({
    ...ctx,
    request,
    env,
    waitUntil(task) {
      if (setup.metricFault === 'schedule') throw Error()
      ctx.waitUntil(task)
    },
  })
  stats.total = Date.now() - start
  stats.status = result.status
  const rows = await db
    .prepare('SELECT state,COUNT(*) AS n FROM contact_attempts GROUP BY state')
    .all()
  const sample = await db
    .prepare('SELECT * FROM contact_attempts ORDER BY created_ms DESC LIMIT 1')
    .first()
  const safe =
    !sample ||
    (/^[a-f0-9-]{36}$/.test(sample.id) &&
      /^v1\.[\w+/]{43}=$/.test(sample.fingerprint) &&
      /^[\w+/]{43}=$/.test(sample.source_tag) &&
      Object.keys(sample).length === 5)
  const detail = (await Promise.all(plans)).flatMap((p) => p.results.map((r) => r.detail))
  await info('/record', { stats, rows: rows.results, safe, detail })
  return result
}
