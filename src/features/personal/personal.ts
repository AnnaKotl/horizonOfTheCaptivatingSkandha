import { ribbon } from '../../browser/ribbon'
import type { Motion } from '../../browser/motion'
import { codeTrail } from './code-trail'
import { demo } from './demo'

export interface PersonalPosition {
  frames: Record<string, string>
  scroll: number
}

export function personal(root: HTMLElement, reduced: Motion, saved?: PersonalPosition) {
  const band = root.querySelector<HTMLElement>('.pastimes')!
  const cards = new Map(
    Array.from(
      root.querySelectorAll<HTMLElement>('[data-project]'),
      (card) => [card, demo(card, reduced)] as const,
    ),
  )
  const clear = codeTrail(root, reduced)
  ribbon(band, reduced, true, !!saved?.scroll)

  const visible = new Set<HTMLElement>()
  const observer = new IntersectionObserver(
    (entries) => {
      let delay = 0
      for (const entry of entries) {
        const card = entry.target as HTMLElement
        const preview = cards.get(card)!
        if (!entry.isIntersecting) {
          if (visible.delete(card)) preview.leave()
          continue
        }
        visible.add(card)
        if (entry.intersectionRatio >= 0.42) {
          preview.enter(delay)
          delay += 110
        }
      }
    },
    { threshold: [0, 0.42] },
  )
  for (const [card, preview] of cards) {
    observer.observe(card)
    const frame = saved?.frames?.[card.dataset.project!]
    if (frame) preview.restore(frame)
  }
  if (saved && Number.isFinite(saved.scroll)) {
    const ratio = Math.min(1, Math.max(0, saved.scroll))
    const restore = () => {
      band.scrollLeft = ratio * (band.scrollWidth - band.clientWidth)
    }
    restore()
    void document.fonts.ready.then(restore)
  }
  function pause() {
    clear()
    for (const preview of cards.values()) preview.pause()
  }
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) clear()
  })
  visibility.observe(root)
  reduced.signal.addEventListener('abort', () => {
    observer.disconnect()
    visibility.disconnect()
  })
  reduced.addEventListener('change', pause)
  reduced.addEventListener('pause', () => {
    if (reduced.paused) pause()
  })
  return () => ({
    frames: Object.fromEntries(
      Array.from(cards, ([card, preview]) => [card.dataset.project!, preview.current()]),
    ),
    scroll: band.scrollLeft / Math.max(1, band.scrollWidth - band.clientWidth),
  })
}
