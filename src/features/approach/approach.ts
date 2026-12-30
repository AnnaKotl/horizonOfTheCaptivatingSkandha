import { ribbon } from '../../browser/ribbon'
import type { Motion } from '../../browser/motion'
import { distance, questionIndex, type Reading } from './steps'

function prepareLogos(root: HTMLElement, signal: AbortSignal) {
  const logos = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[data-logo]'), (link) => {
    const image = new Image()
    image.alt = ''
    image.decoding = 'async'
    link.prepend(image)
    return { image, src: link.dataset.logo! }
  })
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      for (const { image, src } of logos) image.src = src
    },
    { rootMargin: '240px 0px' },
  )
  observer.observe(root)
  signal.addEventListener('abort', () => observer.disconnect())
}

export function approach(root: HTMLElement, reduced: Motion) {
  const stage = root.querySelector<HTMLElement>('.approach-stage')!
  const questions = root.querySelector<HTMLElement>('.questions')!
  const compact = matchMedia(
    '(max-width:760px), (max-width:960px) and (max-height:510px) and (pointer:coarse)',
  )
  const wide = matchMedia('(min-width:940px) and (min-height:680px)')
  const items = Array.from(root.querySelectorAll('article'), (article) => {
    const id = article.dataset.question!
    const heading = article.querySelector('h3')!
    const panel = article.querySelector<HTMLElement>('.answer-panel')!
    const button = document.createElement('button')
    button.type = 'button'
    button.id = 'question-' + id
    button.setAttribute('aria-controls', panel.id)
    panel.setAttribute('aria-labelledby', button.id)
    panel.setAttribute('role', 'region')
    button.append(...heading.childNodes)
    heading.append(button)
    return { id, article, heading, button, panel, link: article.querySelector('a') }
  })
  let selected = items[0]!
  let folded = false
  let manual = false
  let travel = 0
  let accordion = compact.matches
  type Item = (typeof items)[number]

  function select(next: Item, collapse = false) {
    selected = next
    folded = accordion && collapse
    root.dataset.tone = folded ? 'neutral' : next.article.dataset.tone!
    for (const item of items) {
      const active = item === selected && !folded
      item.button.setAttribute(accordion ? 'aria-expanded' : 'aria-pressed', String(active))
      item.article.inert = !accordion && !active
      item.panel.inert = accordion && !active
    }
  }
  function arrange() {
    const focus = document.activeElement
    root.removeAttribute('data-animate')
    accordion = compact.matches
    root.dataset.mode = accordion ? 'accordion' : 'columns'
    for (const { heading, article, button } of items) {
      if (accordion) article.prepend(heading)
      else questions.append(heading)
      button.removeAttribute(accordion ? 'aria-pressed' : 'aria-expanded')
    }
    select(selected, folded)
    if (focus instanceof HTMLElement && items.some((item) => item.button === focus))
      focus.focus({ preventScroll: true })
  }
  function measure() {
    if (accordion !== compact.matches) arrange()
    const next =
      wide.matches && !reduced.matches && stage.offsetHeight <= innerHeight + 1
        ? distance(innerHeight)
        : 0
    if (travel === next) return
    const top = root.getBoundingClientRect().top
    const leavingPin = travel > 0 && !next && top < 0 && -top <= travel
    travel = next
    root.toggleAttribute('data-pinned', !!travel)
    root.style.setProperty('--distance', travel + 'px')
    if (leavingPin) {
      manual = true
      scrollBy({ top, behavior: 'instant' })
    }
  }
  function update(offset: number, height: number, sectionHeight: number) {
    if (offset <= 1 - height || offset >= sectionHeight - 1) {
      manual = false
      return
    }
    if (!travel || manual || selected.panel.contains(document.activeElement)) return
    const next = items[questionIndex(offset, travel, items.length)]!
    if (next === selected) return
    root.setAttribute('data-animate', '')
    select(next)
  }
  let motion = 0
  function choose(item: Item) {
    manual = true
    if (!accordion && item === selected) return
    const close = accordion && item === selected && !folded
    let move = 0
    if (accordion && !close) {
      // Account for the panels above the new question that are still collapsing.
      const before = items
        .slice(0, items.indexOf(item))
        .reduce((sum, entry) => sum + entry.panel.getBoundingClientRect().height, 0)
      const box = item.button.getBoundingClientRect()
      const top = box.top - before
      const bottomBar = innerWidth < 670
      const low = bottomBar ? 18 : 86
      const high = innerHeight - (bottomBar ? 90 : 16)
      const needed =
        box.height + item.panel.querySelector<HTMLElement>('.response')!.offsetHeight + 10
      move = top - Math.max(low, Math.min(top, high - needed))
    }
    root.setAttribute('data-animate', '')
    if (accordion) document.documentElement.classList.add('moving-question')
    select(item, close)
    if (accordion) {
      // Disable document anchoring only while the panels change height.
      const current = ++motion
      const transitions = items.flatMap(({ panel }) => panel.getAnimations().map((a) => a.finished))
      void Promise.allSettled(transitions).then(() => {
        if (current === motion) document.documentElement.classList.remove('moving-question')
      })
    }
    if (Math.abs(move) > 2)
      scrollBy({ top: move, behavior: reduced.matches ? 'instant' : 'smooth' })
  }
  function restore(reading: Reading) {
    const item = items.find((entry) => entry.id === reading.id)
    if (!item) return
    root.removeAttribute('data-animate')
    manual = true
    select(item, reading.folded === true)
  }
  function restoreLink(id: string, offset: number | undefined, target: number | undefined) {
    const item = items.find((entry) => entry.link?.id === id)
    if (!item?.link) {
      root.scrollIntoView()
      root.focus({ preventScroll: true })
      return
    }
    restore({ id: item.id, folded: false })
    const rect = item.link.getBoundingClientRect()
    const y = travel
      ? root.getBoundingClientRect().top + (offset ?? travel / 2)
      : rect.top +
        (rect.height - item.link.offsetHeight) / 2 -
        (target ?? (innerHeight - item.link.offsetHeight) / 2)
    scrollBy({ top: y, behavior: 'instant' })
    item.link.focus({ preventScroll: true })
  }
  for (const item of items) item.button.addEventListener('click', () => choose(item))
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return
    root.removeAttribute('data-animate')
    for (const animation of root.getAnimations({ subtree: true })) animation.cancel()
  })
  arrange()
  prepareLogos(root, reduced.signal)
  ribbon(root.querySelector<HTMLElement>('.technologies')!, reduced)
  return {
    stage,
    measure,
    update,
    restore,
    restoreLink,
    reading: (): Reading => ({ id: selected.id, folded }),
    reset() {
      root.removeAttribute('data-animate')
      manual = false
      select(items[0]!)
    },
  }
}
export type Approach = ReturnType<typeof approach>
