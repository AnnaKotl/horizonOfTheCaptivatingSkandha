import type { aggregate } from '../domain/events.ts'
import type { Locale } from '../domain/routes.ts'
import type { Bindings } from './config.ts'

export const limits = { batches: 3000, actions: 8000 }
export type Permission = () => boolean
export function allowed(env: Bindings, permit?: Permission) {
  const origin = env.SITE_ORIGIN
  if (
    env.EVENTS_ENABLED === 'true' &&
    env.APP_ENV === 'local' &&
    origin &&
    /^http:\/\/(127[.]0[.]0[.]1|localhost):[0-9]{1,5}$/.test(origin) &&
    env.DB &&
    permit?.() === true
  )
    return { origin, db: env.DB }
  return undefined
}
function day(now: number) {
  return new Date(now).toISOString().slice(0, 10)
}

export async function bounded<T>(operation: Promise<T>, timeout = 1000) {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    return await Promise.race([
      operation,
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), timeout)
      }),
    ])
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

// Materialize the decision before changing either quota or any counter.
export const batchSql = `WITH admission AS MATERIALIZED (
 SELECT 1 WHERE NOT EXISTS (
  SELECT 1 FROM daily_metrics WHERE day=?1 AND name='batches' AND locale='' AND dimension='' AND total>=?3
 ) AND NOT EXISTS (
  SELECT 1 FROM daily_metrics WHERE day=?1 AND name='actions' AND locale='' AND dimension='' AND total>?4
 )
)
INSERT INTO daily_metrics(day,name,locale,dimension,total)
SELECT ?1,value->>'name',value->>'locale',value->>'dimension',value->>'total'
FROM admission CROSS JOIN json_each(?2) WHERE true
ON CONFLICT(day,name,locale,dimension) DO UPDATE SET total=total+excluded.total`
export async function countActions(
  db: D1Database,
  packet: NonNullable<ReturnType<typeof aggregate>>,
  now: number,
) {
  const rows = [
    ...packet.rows,
    { name: 'batches', locale: '', dimension: '', total: 1 },
    { name: 'actions', locale: '', dimension: '', total: packet.count },
  ]
  const result = await bounded(
    db
      .prepare(batchSql)
      .bind(day(now), JSON.stringify(rows), limits.batches, limits.actions - packet.count)
      .run(),
  )
  if (result?.success !== true) return 503
  return result.meta.changes === rows.length ? 204 : result.meta.changes === 0 ? 429 : 503
}

export function confirmed(
  db: D1Database,
  locale: Locale,
  now: number,
  waitUntil: (task: Promise<unknown>) => void,
) {
  // A failed registration must not start a write or affect delivery.
  let accepted = false
  const task = Promise.resolve()
    .then(() => {
      if (!accepted) return
      return bounded(
        db
          .prepare(
            `INSERT INTO daily_metrics(day,name,locale,dimension,total)
 VALUES(?,'contact_sent',?,'',1)
 ON CONFLICT(day,name,locale,dimension) DO UPDATE SET total=total+1`,
          )
          .bind(day(now), locale)
          .run(),
      )
    })
    .catch(() => {})
  waitUntil(task)
  accepted = true
}
