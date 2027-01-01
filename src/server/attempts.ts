import type { Inquiry } from '../domain/contact.ts'

const windowMs = 600_000
const lifetime = 86_400_000
type State = 'pending' | 'sent' | 'failed' | 'unknown'
interface Row {
  fingerprint: string
  state: State
  created_ms: number
}

async function signer(secret: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return async (...values: unknown[]) => {
    const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(values)))
    return btoa(String.fromCharCode(...new Uint8Array(bytes)))
  }
}

export async function reserve(
  db: D1Database,
  secret: string,
  source: string,
  id: string,
  value: Inquiry,
  now: number,
  checking: boolean,
) {
  const sign = await signer(secret)
  const fingerprint =
    'v1.' +
    (await sign('contact:v1', id, value.locale, value.topic ?? null, value.replyTo, value.message))
  const lookup = db
    .prepare('SELECT fingerprint,state,created_ms FROM contact_attempts WHERE id=?')
    .bind(id)
  const previous = (row: Row | null | undefined) => {
    if (!row || !Number.isSafeInteger(row.created_ms) || row.created_ms <= now - lifetime)
      return 'unknown'
    return row.fingerprint === fingerprint ? row.state : 'conflict'
  }
  // A status check is read-only, including after expiry or a missing reservation.
  if (checking) return previous(await lookup.first<Row>())

  const bucket = Math.floor(now / windowMs)
  const tag = (n: number) => sign('source:v1', n, source)
  // A request stamped just before rollover can reach D1 after newer requests.
  const [current, prior, next] = await Promise.all([tag(bucket), tag(bucket - 1), tag(bucket + 1)])
  const insert = db
    .prepare(
      `
    INSERT INTO contact_attempts (id,fingerprint,source_tag,created_ms,state)
    SELECT ?1,?2,?3,?4,'pending'
    WHERE NOT EXISTS (SELECT 1 FROM contact_attempts WHERE id=?1)
      AND NOT EXISTS (SELECT 1 FROM contact_attempts
        WHERE source_tag IN (?3,?5,?7) AND created_ms > ?6 LIMIT 1 OFFSET 4)
      AND NOT EXISTS (SELECT 1 FROM contact_attempts
        WHERE created_ms > ?6 LIMIT 1 OFFSET 29)
  `,
    )
    .bind(id, fingerprint, current, now, prior, now - windowMs, next)
  const cleanup = db
    .prepare(
      `DELETE FROM contact_attempts WHERE id IN (
    SELECT id FROM contact_attempts WHERE created_ms <= ? ORDER BY created_ms LIMIT 8
  )`,
    )
    .bind(now - lifetime)
  // Observe a stale key before cleanup. A zero-change INSERT is not a rollback.
  const [claimed, read, cleaned] = await db.batch<Row>([insert, lookup, cleanup])
  if (claimed?.success !== true || read?.success !== true || cleaned?.success !== true)
    return 'unknown'
  const found = read.results[0]
  if (claimed.meta.changes === 0) return found ? previous(found) : 'limited'
  // Reuse the batch readback before allowing any external side effect.
  if (
    claimed.meta.changes !== 1 ||
    read.results.length !== 1 ||
    found?.created_ms !== now ||
    previous(found) !== 'pending'
  )
    return 'unknown'
  return async (state: Exclude<State, 'pending'>) => {
    const result = await db
      .prepare(
        `UPDATE contact_attempts SET state=?
      WHERE id=? AND fingerprint=? AND created_ms=? AND state='pending'`,
      )
      .bind(state, id, fingerprint, now)
      .run()
    return result.success === true && result.meta.changes === 1 ? state : 'unknown'
  }
}
