import { record } from './actions'
import { navigation, type Position } from './navigation'
import { hero } from '../features/hero/hero'
import { Motion } from './motion'
import { translation } from './translate'
import type { Draft } from '../features/contact/form'

const draft: Draft = {}
function mount(position?: Position) {
  const motion = new Motion()
  const { signal } = motion
  const header = document.querySelector('header')
  const top = document.getElementById('top')
  const contact = document.getElementById('contact')
  const flash = document.querySelector<HTMLElement>('.flash')
  const near = new IntersectionObserver(
    (entries) => {
      for (const item of entries) {
        if (!item.isIntersecting || signal.aborted) continue
        near.unobserve(item.target)
        if (item.target === contact) enable()
        if (item.target === flash) {
          const life = new AbortController()
          signal.addEventListener('abort', () => life.abort())
          void import('../features/flash/window')
            .then((module) => {
              return life.signal.aborted ? undefined : module.mount(flash, motion, life)
            })
            .catch(() => life.abort())
        }
      }
    },
    { rootMargin: '650px 0px' },
  )
  let enabled = false
  function enable() {
    if (!contact || enabled) return
    enabled = true
    void import('../features/contact/form')
      .then((module) => {
        if (!signal.aborted) {
          contact.removeAttribute('data-unavailable')
          module.mount(contact, motion, draft)
        }
      })
      .catch(() => {
        enabled = false
        contact.toggleAttribute('data-unavailable', true)
      })
  }
  let switching: AbortController | undefined
  const cancel = () => switching?.abort()
  async function translate(url: URL, state: Position, back: boolean) {
    cancel()
    const observer = record
    const job = new AbortController()
    switching = job
    const link = header!.querySelector('a[hreflang]')!
    const alert = contact!.querySelector<HTMLElement>('[data-translation-error]')!
    alert.textContent = ''
    link.setAttribute('aria-busy', 'true')
    try {
      const commit = await translation(url, job.signal)
      if (job.signal.aborted) return
      if (!back) {
        const visit = history.state?.study
        if (visit?.origin) {
          const section = visit.origin.about ? 'about' : 'work'
          history.replaceState(
            { origin: visit.origin },
            '',
            (url.pathname.startsWith('/en/') ? '/en/' : '/') + '#' + section,
          )
        } else history.replaceState({ ...history.state, position: state }, '')
        history.pushState({ position: state, study: visit }, '', url)
      }
      motion.destroy()
      commit()
      mount(state)
      if (!back && observer === record)
        record?.({ name: 'locale_change', locale: document.documentElement.lang })
      document.querySelector<HTMLElement>('header [hreflang]')?.focus({ preventScroll: true })
    } catch {
      if (!job.signal.aborted) {
        if (back)
          history.replaceState(
            null,
            '',
            document.documentElement.lang === 'uk' ? '/#contact' : '/en/#contact',
          )
        alert.textContent = alert.dataset.translationError!
      }
    } finally {
      if (switching === job) link.removeAttribute('aria-busy')
    }
  }
  if (header) navigation(header, motion, translate, position)
  if (top) hero(top, motion)
  if (contact) {
    if (position || location.hash === '#contact') enable()
    else near.observe(contact)
    contact.addEventListener('focusin', enable)
  }
  if (
    flash &&
    !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  )
    near.observe(flash)
  signal.addEventListener('abort', () => {
    cancel()
    near.disconnect()
  })
  window.addEventListener(
    'pagehide',
    (event) => {
      cancel()
      if (!event.persisted) motion.destroy()
    },
    { signal },
  )
  document.addEventListener('click', cancel, { capture: true, signal })
  window.addEventListener('popstate', cancel, { capture: true, signal })
}
mount()
