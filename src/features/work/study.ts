import { readHead } from '../../browser/head'
import { casePath, type Locale } from '../../domain/routes'
import type { Selection } from './gallery'

export async function fetchStudy(locale: Locale, slug: string, signal: AbortSignal) {
  const path = casePath(locale, slug)
  const response = await fetch(path, { signal, redirect: 'error', mode: 'same-origin' })
  if (
    !response.ok ||
    new URL(response.url).pathname !== path ||
    response.headers.get('content-type')?.split(';')[0] !== 'text/html'
  )
    throw Error('Unexpected case response')
  // Keep scripts and images inert until the chosen frame is known.
  const page = document.createElement('template')
  page.innerHTML = await response.text()
  const studies = page.content.querySelectorAll<HTMLElement>('article[data-case]')
  const root = studies[0],
    title = page.content.querySelector('title')?.textContent
  if (studies.length !== 1 || !title || root?.dataset.case !== slug || root.lang !== locale)
    throw Error('Wrong case')
  for (const node of [root, ...Array.from(root.querySelectorAll('template'), (t) => t.content)]) {
    if (node.querySelector('script,iframe,object,embed,style,link,base,form'))
      throw Error('Unexpected active content')
  }
  for (const level of [2, 1]) {
    const heading = root.querySelector('h' + level)!
    const next = root.ownerDocument.createElement('h' + (level + 1))
    for (const a of heading.attributes) next.setAttribute(a.name, a.value)
    next.textContent = heading.textContent
    heading.replaceWith(next)
  }
  return { root, applyHead: readHead(page.content, locale, slug) }
}

export function selectFrame(root: HTMLElement, selected?: Selection) {
  const stage = root.querySelector<HTMLElement>('.screen-area')!
  const first = stage.querySelector<HTMLElement>('[data-shot]')!
  const initial = first.dataset.shot!
  if (!selected) return { initial, current: initial }
  if (selected.current !== initial) {
    const template = Array.from(root.querySelectorAll('template')).find(
      (t) => (t.content.firstElementChild as HTMLElement).dataset.shot === selected.current,
    )
    if (!template) return { initial, current: initial }
    stage.replaceChildren(template.content.firstElementChild!)
    template.content.append(first)
  }
  return selected
}

const easing = 'cubic-bezier(.21,.78,.23,1)'
export function unfold(root: HTMLElement, rect: DOMRect | undefined, reverse: boolean) {
  const target = root.querySelector<HTMLElement>('.screen-frame')!
  const dest = target.getBoundingClientRect()
  const transform =
    rect && rect.width
      ? `translate(${rect.left + rect.width / 2 - dest.left - dest.width / 2}px,${rect.top + rect.height / 2 - dest.top - dest.height / 2}px) scale(${Math.min(rect.width / dest.width, rect.height / dest.height)})`
      : 'translateY(10px)'
  target.animate(
    [
      { transform, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 540, easing },
  )
  const blocks = [
    ...root.querySelectorAll('.case-back,.study-head,.story-copy > *'),
    ...root.querySelectorAll('.frame-controls, .more-cases'),
  ]
  blocks.forEach((block, index) =>
    block.animate(
      [
        { opacity: 0, transform: `translate(${reverse ? -26 : 26}px,8px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 480, delay: 180 + index * 31, easing, fill: 'backwards' },
    ),
  )
}

export function fadeIndex(index: HTMLElement, source: HTMLElement, y: number) {
  const peers = Array.from(index.querySelectorAll<HTMLElement>('[data-piece]'), (tile) => ({
    tile,
    direction: tile.getBoundingClientRect().left < innerWidth / 2 ? -1 : 1,
  }))
  const wall = index.querySelector<HTMLElement>('.mosaic')!
  const pinned = wall.offsetTop - parseFloat(getComputedStyle(index).paddingTop)
  index.inert = true
  index.style.top = y + Math.max(0, pinned) + 'px'
  index.classList.add('leaving')
  const timing = { duration: 340, easing: 'cubic-bezier(.32,.08,.32,1)', fill: 'forwards' } as const
  const fade = [{ opacity: 1 }, { opacity: 0 }]
  const animations = peers.map(({ tile, direction }) =>
    tile === source
      ? tile.animate(fade, { duration: 185, fill: 'forwards' })
      : tile.animate(
          [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: `translateX(${direction * 34}px) scale(.97)` },
          ],
          timing,
        ),
  )
  const last =
    animations.find((a) => a.effect?.getTiming().duration === timing.duration) ?? animations[0]!
  function end() {
    last.onfinish = null
    for (const animation of animations) animation.cancel()
    index.hidden = true
    index.inert = false
    index.classList.remove('leaving')
    index.style.removeProperty('top')
  }
  last.onfinish = end
  return end
}

export function fold(root: HTMLElement, index: HTMLElement, done: () => void) {
  const rect = root.getBoundingClientRect()
  root.inert = true
  root.classList.add('leaving')
  root.style.top = rect.top + 'px'
  root.style.width = rect.width + 'px'
  const fade = root.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 310,
    easing: 'cubic-bezier(.38,0,.45,1)',
    fill: 'forwards',
  })
  const enter = index.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 375,
    easing: 'cubic-bezier(.28,.08,.34,1)',
  })
  fade.onfinish = () => {
    root.remove()
    done()
  }
  return () => {
    fade.cancel()
    enter.cancel()
    root.remove()
  }
}
