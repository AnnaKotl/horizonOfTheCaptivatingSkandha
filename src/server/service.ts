import type { Inquiry } from '../domain/contact.ts'
import { reserve } from './attempts.ts'
import type { settings } from './config.ts'
import { notify } from './telegram.ts'

export async function deliver(
  config: NonNullable<ReturnType<typeof settings>>,
  source: string,
  id: string,
  value: Inquiry,
  checking: boolean,
) {
  const start = config.now()
  const attempt = await reserve(config.db, config.secret, source, id, value, start, checking)
  if (typeof attempt !== 'function') return attempt
  try {
    const remaining = Math.min(5500, 7500 - (config.now() - start))
    const state =
      remaining > 0 ? await notify(value, config.recipient, config.post, remaining) : 'unknown'
    return await attempt(state)
  } catch {
    // A failed final write leaves the claim intact. Never repeat the outbound call.
    return 'unknown' as const
  }
}
