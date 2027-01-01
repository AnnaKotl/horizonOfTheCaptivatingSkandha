import { createEvents } from '../../app/api/events.ts'
const control = 'STUB_ORIGIN'
const info = async (path, body) =>
  (await fetch(control + path, { method: 'POST', body: JSON.stringify(body) })).json()
const enabled = createEvents(() => true)
export async function onRequest(ctx) {
  const setup = await info('/setup', {})
  const db = ctx.env.DB
  if (setup.seed) await db.exec(setup.seed)
  const stats = { read: 0, written: 0, sql: 0, calls: 0 }
  const measured = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              stats.calls++
              const result = await db
                .prepare(sql)
                .bind(...args)
                .run()
              stats.read = result.meta.rows_read
              stats.written = result.meta.rows_written
              stats.sql = result.meta.duration
              return result
            },
          }
        },
      }
    },
  }
  const env = { ...ctx.env, EVENTS_ENABLED: setup.events ? 'true' : 'false', DB: measured }
  const start = Date.now()
  const run = setup.permit ? enabled : createEvents()
  const response = await run({ ...ctx, env })
  stats.total = Date.now() - start
  stats.status = response.status
  await info('/record', { safe: true, stats })
  return response
}
