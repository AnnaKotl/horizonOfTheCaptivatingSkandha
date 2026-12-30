import { stage } from '../features/contact/stage'
import type { Motion } from './motion'
import { personal } from '../features/personal/personal'
import { career } from '../features/career/career'
import { approach } from '../features/approach/approach'
import { studies } from './studies'
import { home, type Locale } from '../domain/routes'
import { sections } from '../domain/sections'
import { localePosition, rememberLocale } from './locale'

export type Position = ReturnType<typeof localePosition> & { section?: string }
export function navigation(
  header: HTMLElement,
  reduced: Motion,
  translate: (url: URL, state: Position, back: boolean) => void,
  restored?: Position,
) {
  const { signal } = reduced
  const locale = document.documentElement.lang as Locale
  const contact = document.getElementById('contact')
  const meeting = contact ? stage(contact, reduced) : undefined
  const rail = header.querySelector<HTMLElement>('.rail')!
  const language = header.querySelector<HTMLAnchorElement>('[hreflang]')!
  const links = header.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')
  const targets = ['top', ...sections]
    .map((id) => document.getElementById(id))
    .filter((node): node is HTMLElement => !!node)
  const destination = (hash: string) => targets.find((node) => '#' + node.id === hash)
  const initial = performance.getEntriesByType('navigation')[0] as
    PerformanceNavigationTiming | undefined
  let pinned = restored
    ? destination(restored.section ? '#' + restored.section : location.hash || '#top')
    : initial?.type === 'navigate'
      ? destination(location.hash)
      : undefined
  const contactIndex = contact ? targets.indexOf(contact) : -1
  const about = document.getElementById('about')
  const aboutIndex = about ? targets.indexOf(about) : -1
  const interview = about ? approach(about, reduced) : undefined
  const position = restored ?? localePosition(pinned)
  const projects = document.getElementById('personal')
  const projectState = projects ? personal(projects, reduced, position.personal) : undefined
  const scene = document.querySelector<HTMLElement>('.flash')
  let returning = pinned === projects
  let offset = position.offset
  if (position.reading) interview?.restore(position.reading)
  const experience = document.getElementById('career')
  const careerIndex = experience ? targets.indexOf(experience) : -1
  const path = experience ? career(experience, reduced, position.career) : undefined
  let aboutHeight = 0
  let positions: number[] = []
  let current = ''
  let frame = 0
  let transition: ViewTransition | undefined
  let version = 0
  const refresh = () => {
    frame = 0
    const y = window.scrollY,
      h = window.innerHeight
    const limit = Math.max(1, document.documentElement.scrollHeight - h)
    const atEnd = y >= limit - 1
    const next = atEnd
      ? targets.at(-1)!
      : (targets[positions.findLastIndex((top) => top <= y + h * 0.38)] ?? targets[0]!)
    const start = Math.max(81, Math.min(h * 0.132, positions[1]! * 0.36 - 158))
    const travel = Math.max(0, h - 192 - start)
    const railY = start + (reduced.matches ? 0 : travel * Math.min(1, Math.max(0, y) / limit))
    interview?.update(y - positions[aboutIndex]!, h, aboutHeight)
    meeting?.update(y - positions[contactIndex]!, h)
    path?.update(y - positions[careerIndex]!)
    header.toggleAttribute('data-compact', y > 24)
    if (rail.style.getPropertyValue('--rail-y') !== railY + 'px')
      rail.style.setProperty('--rail-y', railY + 'px')
    if (next.id === current) return
    current = next.id
    for (const link of links) {
      if (link.hash === '#' + current) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(refresh)
  }
  function measure() {
    meeting?.measure()
    interview?.measure()
    path?.measure()
    aboutHeight = about?.offsetHeight ?? 0
    positions = targets.map((node) => node.getBoundingClientRect().top + scrollY)
    if (pinned) {
      let top = positions[targets.indexOf(pinned)]! + Math.min(offset, pinned.offsetHeight - 1)
      if (returning && scene) {
        if (position.atEnd) top = document.documentElement.scrollHeight - innerHeight
        else if (position.windowTop !== undefined)
          top = scene.getBoundingClientRect().top + scrollY - position.windowTop
      }
      if (Math.abs(scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' })
    }
    schedule()
  }
  const stop = () => {
    path?.interrupt()
    version++
    transition?.skipTransition()
    transition = undefined
    pinned = undefined
    returning = false
    offset = 0
  }
  const cases = studies(header, reduced, stop, interview)
  if (restored && history.state?.study) cases.pop()
  document.addEventListener('keydown', cases.key, { signal })
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      if (
        !link ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        link.target ||
        link.hasAttribute('download')
      )
        return
      const transferDraft = link === language && contact?.hasAttribute('data-draft')
      if (!transferDraft && cases.click(link, event)) return
      if (link === language) {
        const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1
        const index = atEnd
          ? positions.length - 1
          : Math.max(
              0,
              positions.findLastIndex((top) => top <= scrollY + 1),
            )
        const target = targets[index]!
        const delta = scrollY - positions[index]!
        const windowTop = scene?.getBoundingClientRect().top
        const state = {
          atEnd: target === projects && atEnd,
          windowTop:
            target === projects && windowTop !== undefined && windowTop < innerHeight
              ? windowTop
              : undefined,
          reading: transferDraft || target === about ? interview?.reading() : undefined,
          career: transferDraft || target === experience ? path?.reading() : undefined,
          personal: transferDraft || target === projects ? projectState?.() : undefined,
        }
        if (transferDraft) {
          event.preventDefault()
          const url = new URL(language.href)
          if (!cases.current()) url.hash = target.id === 'top' && delta < 1 ? '' : target.id
          translate(url, { ...state, section: target.id, offset: delta }, false)
        } else rememberLocale(language, target, delta, state)
        return
      }
      if (!link.getAttribute('href')?.startsWith('#')) return
      const node = destination(link.hash)
      if (!node) return
      event.preventDefault()
      stop()
      const intent = version
      const move = () => {
        if (intent !== version) return
        const fromFooter = link.closest('footer')
        if (fromFooter || history.state?.footer) {
          history.replaceState({ ...history.state, footer: !!fromFooter }, '')
        }
        if (fromFooter || location.hash !== link.hash)
          history.pushState(null, '', home(document.documentElement.lang as Locale) + link.hash)
        if (node === about) interview?.reset()
        if (node === experience) path?.reset()
        pinned = node
        node.focus({ preventScroll: true })
        measure()
      }
      if (reduced.matches || !document.startViewTransition) {
        move()
        return
      }
      const active = document.startViewTransition(move)
      transition = active
      active.ready.catch(() => {})
      void active.finished.then(() => {
        if (transition === active) transition = undefined
      })
    },
    { signal },
  )
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide']) {
    window.addEventListener(type, stop, { passive: true, signal })
  }
  window.addEventListener(
    'popstate',
    () => {
      stop()
      if (contact && location.pathname.startsWith('/en/') !== (locale === 'en')) {
        translate(new URL(location.href), history.state?.position ?? { offset: 0 }, true)
        return
      }
      if (path?.dialog.open) path.dialog.close()
      if (cases.pop()) return
      if (history.state?.footer) {
        const up = document.querySelector<HTMLElement>('.to-top')
        requestAnimationFrame(() => {
          if (!history.state?.footer) return
          up?.focus({ preventScroll: true })
          scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
        })
      } else destination(location.hash)?.focus({ preventScroll: true })
      schedule()
    },
    { signal },
  )
  language.addEventListener('pointerenter', () => language.removeAttribute('data-quiet'))
  language.addEventListener('focus', () => language.removeAttribute('data-quiet'))
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        language.matches(':hover,:focus-visible')
      )
        language.toggleAttribute('data-quiet', true)
    },
    { signal },
  )
  if (!document.getElementById('top')) return
  reduced.addEventListener('change', () => {
    const keepProjects = pinned === projects && !offset
    stop()
    if (keepProjects && projects) pinned = projects
    measure()
  })
  window.addEventListener('scroll', schedule, { passive: true, signal })
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) stop()
      measure()
      // WebKit can apply the fragment again after pageshow.
      if (offset) requestAnimationFrame(() => requestAnimationFrame(measure))
    },
    { signal },
  )
  window.addEventListener('resize', measure, { signal })
  // Reflowing sticky sections inside a resize callback can resize their observed ancestors.
  let resizeFrame = 0
  const observer = new ResizeObserver(() => {
    if (!resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0
        measure()
      })
  })
  for (const node of targets) observer.observe(node)
  if (scene) observer.observe(scene)
  const footer = document.querySelector('footer')
  if (footer) observer.observe(footer)
  if (interview) observer.observe(interview.stage)
  if (path) observer.observe(path.stage)
  if (meeting) observer.observe(meeting.panel)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    cancelAnimationFrame(resizeFrame)
    stop()
  })
  measure()
}
