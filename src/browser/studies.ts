import { record } from './actions'
import { readHead } from './head'
import type { Motion } from './motion'
import type { Approach } from '../features/approach/approach'
import { alternate, casePath, home, type Locale } from '../domain/routes'
import { gallery, type Selection } from '../features/work/gallery'
import { mosaic, visibleFrame } from '../features/work/mosaic'
import { fetchStudy, selectFrame, unfold, fadeIndex, fold } from '../features/work/study'

interface Origin {
  id: string
  top: number
  workOffset: number
  height: number
  width: number
  about: boolean
  aboutOffset?: number | undefined
}
interface Visit {
  slug: string
  selection: Selection
  right: boolean
  origin?: Origin | undefined
  embedded: boolean
}
interface Transfer {
  visit?: Visit
  origin?: Origin
}
const transferKey = 'relief:case'
function transfer(url: string, data: Transfer) {
  try {
    sessionStorage.setItem(transferKey, JSON.stringify({ url, ...data, time: Date.now() }))
  } catch {
    /* Links work without storage. */
  }
}
function receive(): Transfer {
  try {
    const raw = sessionStorage.getItem(transferKey)
    sessionStorage.removeItem(transferKey)
    if (raw) {
      const data = JSON.parse(raw)
      if (data.url === location.href && Date.now() - data.time < 15000) return data
    }
  } catch {
    return {}
  }
  return {}
}

export function studies(
  header: HTMLElement,
  reduced: Motion,
  stop: () => void,
  interview: Approach | undefined,
) {
  const { signal } = reduced
  const locale = document.documentElement.lang as Locale
  const language = header.querySelector<HTMLAnchorElement>('.language')!
  const work = document.getElementById('work')
  const index = work?.querySelector<HTMLElement>('.work-index')
  const direct = document.querySelector<HTMLElement>('main > [data-case]')
  const refresh = index ? mosaic(index, reduced) : undefined
  let restoreHead: (() => void) | undefined
  if (!direct) {
    try {
      restoreHead = readHead(document.head, locale)
    } catch {
      /* Keep static links and form available. */
    }
  }
  const transferred = receive()
  let request: AbortController | undefined
  let visit: Visit | undefined
  let album: ReturnType<typeof gallery> | undefined
  let article: HTMLElement | undefined
  let endExit: (() => void) | undefined
  let endFade: (() => void) | undefined
  function cancel() {
    request?.abort()
    request = undefined
    work?.removeAttribute('aria-busy')
  }
  function mount(node: HTMLElement, entry: Visit) {
    endExit?.()
    endExit = undefined
    visit = entry
    article = node
    function save() {
      try {
        history.replaceState({ ...history.state, study: entry }, '')
      } catch (error) {
        // WebKit can rate-limit history writes during rapid gallery input.
        if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
      }
    }
    node.classList.toggle('from-right', entry.right)
    const back = node.querySelector<HTMLAnchorElement>('.case-back')!
    if (entry.origin?.about) {
      back.hash = 'about'
      back.querySelector('span')!.textContent = back.dataset.about!
    }
    language.href = casePath(alternate(locale), entry.slug)
    album = gallery(node, reduced, entry.selection, save)
    if (direct && transferred.visit) {
      save()
      if (
        (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type ===
        'navigate'
      )
        record?.({ name: 'locale_change', locale })
    }
  }
  function restore(origin: Origin) {
    if (origin.about && interview) {
      const same = innerWidth === origin.width && innerHeight === origin.height
      interview.restoreLink(
        origin.id,
        same ? origin.aboutOffset : undefined,
        same ? origin.top : undefined,
      )
      return
    }
    let source = document.getElementById(origin.id)
    if (!origin.about && source && !source.offsetWidth)
      source =
        index?.querySelector<HTMLElement>(
          '[data-piece="' + source.dataset.piece + '"]:not(.desktop-only)',
        ) ?? null
    if (!source) return
    const target =
      innerWidth === origin.width
        ? origin.top
        : Math.max(85, (innerHeight - source.offsetHeight) / 2)
    const rect = source.getBoundingClientRect()
    window.scrollBy({
      top:
        !origin.about && innerWidth === origin.width && innerHeight === origin.height
          ? work!.getBoundingClientRect().top + origin.workOffset
          : rect.top + (rect.height - source.offsetHeight) / 2 - target,
      behavior: 'instant',
    })
    source.focus({ preventScroll: true })
    refresh?.()
  }
  function close(restoreIndex = false) {
    if (!work || !index || !visit) return
    endFade?.()
    endFade = undefined
    album?.destroy()
    album = undefined
    if (article && restoreIndex && !visit.origin?.about && !reduced.matches)
      endExit = fold(article, index, () => {
        endExit = undefined
      })
    else article?.remove()
    index.hidden = false
    article = undefined
    work.setAttribute('aria-labelledby', 'work-title')
    restoreHead?.()
    language.href = home(alternate(locale))
    visit = undefined
    refresh?.()
  }
  let styleReady: Promise<void> | undefined
  function loadStudyStyles() {
    return (styleReady ??= new Promise<void>((resolve, reject) => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = index!.dataset.styles!
      link.dataset.studyStyle = ''
      link.onload = () => resolve()
      link.onerror = () => {
        link.remove()
        styleReady = undefined
        reject(new Error('Case styles unavailable'))
      }
      document.head.append(link)
      signal.addEventListener('abort', () => link.remove())
    }))
  }
  async function open(link: HTMLAnchorElement, existing?: Visit) {
    if (!work || !index) return
    cancel()
    const observer = record
    const pending = new AbortController()
    request = pending
    const slug = link.dataset.study!
    const initial = visibleFrame(link)
    const bounds = link.getBoundingClientRect()
    const top = bounds.top + (bounds.height - link.offsetHeight) / 2
    const workOffset = -work.getBoundingClientRect().top
    const section = link.closest('#about')
    const about = !!section
    const aboutOffset = section ? -section.getBoundingClientRect().top : undefined
    work.setAttribute('aria-busy', 'true')
    try {
      if (!restoreHead) throw Error('Missing original page metadata')
      const key = existing?.selection.current ?? initial
      const src = key && link.dataset.full ? JSON.parse(link.dataset.full)[key] : undefined
      const preload = src ? new Image() : null
      if (preload) {
        preload.fetchPriority = 'high'
        preload.src = src
        pending.signal.addEventListener('abort', () => preload.removeAttribute('src'), {
          once: true,
        })
      }
      const [page] = await Promise.all([
        fetchStudy(locale, slug, pending.signal),
        loadStudyStyles(),
      ])
      if (pending.signal.aborted) return
      const selection = selectFrame(
        page.root,
        existing?.selection ?? (initial ? { initial, current: initial } : undefined),
      )
      const node = document.importNode(page.root, true)
      const image = node.querySelector<HTMLImageElement>('.screen-area img')!
      await image.decode()
      if (pending.signal.aborted) return
      const rect = link.getBoundingClientRect()
      const origin = existing?.origin ?? {
        id: link.id,
        top,
        width: innerWidth,
        height: innerHeight,
        workOffset,
        aboutOffset,
        about,
      }
      const entry: Visit = {
        slug,
        selection,
        origin,
        right: existing?.right ?? (!about && rect.left + rect.width / 2 > innerWidth / 2),
        embedded: true,
      }
      stop()
      close()
      const y = index.getBoundingClientRect().top
      if (!existing) {
        history.replaceState({ ...history.state, origin }, '')
        history.pushState({ study: entry }, '', casePath(locale, slug))
      }
      history.scrollRestoration = 'manual'
      page.applyHead()
      if (!reduced.matches && !existing && !about) endFade = fadeIndex(index, link, y)
      else index.hidden = true
      work.append(node)
      work.setAttribute('aria-labelledby', 'case-name')
      mount(node, entry)
      work.scrollIntoView({ behavior: 'instant' })
      node.querySelector<HTMLElement>('#case-name')!.focus({ preventScroll: true })
      if (!existing && observer === record)
        record?.({
          name: 'case_open',
          locale,
          caseId: node.dataset.caseId,
          source: about ? 'approach' : 'gallery',
        })
      if (!reduced.matches && !existing) unfold(node, about ? undefined : rect, entry.right)
    } catch {
      if (!pending.signal.aborted) {
        const draft = document.querySelector('#contact[data-draft]')
        if (draft) {
          if (existing) history.replaceState(null, '', home(locale) + '#work')
          const alert = draft.querySelector<HTMLElement>('[data-translation-error]')!
          alert.textContent = alert.dataset.translationError!
          link.focus({ preventScroll: true })
        } else if (existing) location.reload()
        else location.assign(link.href)
      }
    } finally {
      if (request === pending) cancel()
    }
  }
  const restored: Origin | undefined = transferred.origin ?? history.state?.origin
  if (direct) {
    const slug = direct.dataset.case!
    const saved: Visit | undefined = transferred.visit ?? history.state?.study
    const previous = saved?.slug === slug ? saved : undefined
    const selection = selectFrame(direct, previous?.selection)
    mount(direct, {
      slug,
      selection,
      origin: previous?.origin,
      right: previous?.right ?? false,
      embedded: previous?.embedded ?? false,
    })
  } else if (restored) {
    window.addEventListener(
      'pageshow',
      () => {
        stop()
        requestAnimationFrame(() => restore(restored))
      },
      { once: true, signal },
    )
  }
  function back() {
    if (!visit) return
    if (visit.embedded) {
      history.back()
      return
    }
    const link = article!.querySelector<HTMLAnchorElement>('.case-back')!
    if (visit.origin) transfer(link.href, { origin: visit.origin })
    location.assign(link.href)
  }
  function click(link: HTMLAnchorElement, event: MouseEvent) {
    cancel()
    if (link.dataset.study && work) {
      event.preventDefault()
      void open(link)
      return true
    }
    if (!visit) return false
    if (link === language) {
      album?.pause()
      transfer(link.href, { visit: { ...visit, embedded: false } })
      return true
    }
    if (link.classList.contains('case-back') || (link.hash === '#work' && work)) {
      event.preventDefault()
      back()
      return true
    }
    if (work && (header.contains(link) || link.closest('footer')) && link.hash) close()
    return false
  }
  function pop() {
    cancel()
    if (direct) {
      // Reloading a pushed URL can leave home in the same document history.
      if (location.pathname !== casePath(locale, direct.dataset.case!)) location.reload()
      return true
    }
    const next: Visit | undefined = history.state?.study
    const origin: Origin | undefined = history.state?.origin
    if (next) {
      const link = next.origin && document.getElementById(next.origin.id)
      if (link instanceof HTMLAnchorElement) void open(link, next)
      else location.reload()
      return true
    }
    if (!visit) return false
    close(!!origin)
    if (origin) {
      // Chromium may focus the original fragment after popstate dispatch.
      requestAnimationFrame(() => {
        if (!visit && !request && history.state?.origin?.id === origin.id) restore(origin)
      })
    }
    return !!origin
  }
  function dismiss(event: Event) {
    const menu = article?.querySelector<HTMLDetailsElement>('.more-cases[open]')
    const target = event.target as Node
    // WebKit focuses the enclosing section on pointerdown before a link receives its click.
    if (menu && !menu.contains(target) && !(event.type === 'focusin' && target.contains(menu)))
      menu.open = false
  }
  document.addEventListener('pointerdown', dismiss, { signal })
  document.addEventListener('focusin', dismiss, { signal })
  function key(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey ||
      document.querySelector('dialog[open]')
    )
      return
    if (event.key === 'Escape' && (request || visit)) {
      event.preventDefault()
      const menu = article?.querySelector<HTMLDetailsElement>('.more-cases[open]')
      if (menu) {
        menu.open = false
        menu.querySelector('summary')!.focus()
      } else if (request) cancel()
      else back()
    } else if (
      album &&
      article &&
      !article.querySelector('.more-cases[open]') &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      const rect = article.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return
      event.preventDefault()
      void album.step(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      endFade?.()
      endExit?.()
      for (const animation of article?.getAnimations({ subtree: true }) ?? []) animation.cancel()
    }
  })
  window.addEventListener(
    'pagehide',
    () => {
      cancel()
      album?.pause()
    },
    { signal },
  )
  signal.addEventListener('abort', () => {
    cancel()
    album?.destroy()
  })
  return { click, pop, key, current: () => visit }
}
