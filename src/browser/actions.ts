import type { Locale } from '../domain/routes'
import { maxActions, validAction, type Action } from '../domain/events'

type RecordAction = (input: unknown) => void
export let record: RecordAction | undefined

export function observeActions(permission: () => boolean, signal: AbortSignal) {
  if (signal.aborted || record) return
  let timer: number | undefined
  const queue: Action[] = []
  function permitted() {
    try {
      return !signal.aborted && permission() === true
    } catch {
      return false
    }
  }
  function drain() {
    window.clearTimeout(timer)
    timer = undefined
    return queue.splice(0)
  }
  function flush() {
    const batch = drain()
    if (!batch.length || !permitted()) return
    try {
      void fetch('/api/events', {
        method: 'POST',
        body: JSON.stringify(batch),
        mode: 'same-origin',
        keepalive: true,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        referrerPolicy: 'origin',
        headers: { 'Content-Type': 'application/json' },
      }).catch(() => {})
    } catch {
      /* Discard unconfirmed batches. */
    }
  }
  record = (input) => {
    if (!permitted()) {
      drain()
      return
    }
    if (queue.length >= maxActions || !validAction(input)) return
    queue.push(input)
    timer ??= window.setTimeout(flush, 300)
  }
  const activate = (event: MouseEvent) => {
    if (!event.isTrusted || event.button !== (event.type === 'click' ? 0 : 1)) return
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (!link) return
    const locale = document.documentElement.lang as Locale
    if (link.matches('#top a[href="#contact"]')) record?.({ name: 'cta_click', locale })
    else if (link.matches('header a[download],#career a[download]'))
      record?.({ name: 'cv_download_click', locale })
    else if (link.dataset.channel)
      record?.({ name: 'contact_click', locale, channel: link.dataset.channel })
  }
  document.addEventListener('click', activate, { signal, capture: true })
  document.addEventListener('auxclick', activate, { signal, capture: true })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) flush()
    },
    { signal },
  )
  window.addEventListener('pagehide', flush, { signal })
  signal.addEventListener(
    'abort',
    () => {
      drain()
      record = undefined
    },
    { once: true },
  )
}
