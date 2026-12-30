import { codeTrail } from './code-trail'
import { demo } from './demo'

export interface PersonalPosition {
  frames: Record<string, string>
  scroll: number
}

function interests(band: HTMLElement) {
  const resize = new ResizeObserver(() => {
    const overflow = band.scrollWidth > band.clientWidth
    band.toggleAttribute('data-scroll', overflow)
    band.tabIndex = overflow ? 0 : -1
  })
  resize.observe(band)
  resize.observe(band.firstElementChild!)
  band.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || band.tabIndex < 0)
      return
    const step = band.clientWidth * 0.7
    const offset = band.scrollLeft
    const positions: Record<string, number> = {
      ArrowLeft: offset - step,
      ArrowRight: offset + step,
      Home: 0,
      End: band.scrollWidth,
    }
    if (!Object.hasOwn(positions, event.key)) return
    event.preventDefault()
    band.scrollTo({ left: positions[event.key]!, behavior: 'smooth' })
  })
  let origin: PointerEvent | undefined,
    start = 0
  band.addEventListener('pointerdown', (event) => {
    if (band.tabIndex < 0 || event.pointerType !== 'mouse' || event.button !== 0) return
    origin = event
    start = band.scrollLeft
    band.setPointerCapture(event.pointerId)
  })
  band.addEventListener('pointermove', (event) => {
    if (origin && origin.pointerId === event.pointerId)
      band.scrollLeft = start + origin.clientX - event.clientX
  })
  band.addEventListener('lostpointercapture', () => {
    origin = undefined
  })
}

export function personal(root: HTMLElement, reduced: MediaQueryList, saved?: PersonalPosition) {
  const band = root.querySelector<HTMLElement>('.pastimes')!
  const cards = new Map(
    Array.from(
      root.querySelectorAll<HTMLElement>('[data-project]'),
      (card) => [card, demo(card, reduced)] as const,
    ),
  )
  const clear = codeTrail(root, reduced)
  interests(band)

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
  new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) clear()
  }).observe(root)
  reduced.addEventListener('change', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  document.addEventListener(
    'toggle',
    (event) => {
      if (event.target instanceof HTMLDialogElement && event.target.open) pause()
    },
    true,
  )
  window.addEventListener('pagehide', pause)
  return () => ({
    frames: Object.fromEntries(
      Array.from(cards, ([card, preview]) => [card.dataset.project!, preview.current()]),
    ),
    scroll: band.scrollLeft / Math.max(1, band.scrollWidth - band.clientWidth),
  })
}
