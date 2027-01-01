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
  start: number,
  onConfirmed?: (locale: Inquiry['locale'], at: number) => void,
) {
  // D1 operations cannot be cancelled. A late commit is resolved by a read-only check.
  let timer: ReturnType<typeof setTimeout> | null = null
  let expired = false
  const remaining = 9000 - (config.now() - start)
  if (remaining <= 0) return 'unknown'
  const deadline = new Promise<'unknown'>((resolve) => {
    timer = setTimeout(() => {
      expired = true
      resolve('unknown')
    }, remaining)
  })
  try {
    return await Promise.race([deadline, run()])
  } finally {
    clearTimeout(timer)
  }

  async function run() {
    const attempt = await reserve(
      config.db,
      config.secret,
      source,
      id,
      value,
      config.now(),
      checking,
    )
    if (expired) return 'unknown' as const
    if (typeof attempt !== 'function') return attempt
    try {
      const remaining = Math.min(5500, 7500 - (config.now() - start))
      const state =
        remaining > 0 ? await notify(value, config.recipient, config.post, remaining) : 'unknown'
      const saved = await attempt(state)
      if (saved === 'sent' && !expired) {
        try {
          onConfirmed?.(value.locale, config.now())
        } catch {
          /* The confirmed write is authoritative. */
        }
      }
      return saved
    } catch {
      // A failed final write leaves the claim intact. Never repeat the outbound call.
      return 'unknown' as const
    }
  }
}
