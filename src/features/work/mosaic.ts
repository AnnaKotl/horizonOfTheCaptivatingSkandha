import type { Motion } from '../../browser/motion'
const ease = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}

export function visibleFrame(link: HTMLAnchorElement) {
  if (link.dataset.step) {
    const rect = link.getBoundingClientRect()
    const center = rect.left + rect.width / 2
    for (const image of link.querySelectorAll<HTMLImageElement>('img[data-frame]')) {
      const bounds = image.getBoundingClientRect()
      if (image.naturalWidth && bounds.left <= center && bounds.right > center)
        return image.dataset.frame
    }
  }
  return link.dataset.current
}

function highlight(wall: HTMLElement, signal: AbortSignal) {
  const fine = matchMedia('(hover:hover) and (pointer:fine)')
  const links = Array.from(wall.querySelectorAll<HTMLElement>('[data-piece]'))
  let current: string | undefined
  function sync() {
    const target =
      wall.querySelector<HTMLElement>('.tile:focus-visible') ??
      (fine.matches ? wall.querySelector<HTMLElement>('.tile:hover') : null)
    const id = target?.dataset.piece
    if (id === current) return
    current = id
    for (const link of links) link.classList.toggle('highlight', link.dataset.piece === id)
  }
  for (const event of ['pointerover', 'pointerleave', 'focusin', 'focusout'])
    wall.addEventListener(event, sync)
  fine.addEventListener('change', sync, { signal })
}

function load(image: HTMLImageElement, width: number) {
  const { large, src } = image.dataset
  const target = large && width * devicePixelRatio > Number(image.dataset.width) ? large : src!
  if (!image.hasAttribute('src') || (large === target && image.getAttribute('src') !== large))
    image.src = target
}
const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0

export function mosaic(root: HTMLElement, reduced: Motion) {
  const wall = root.querySelector<HTMLElement>('.mosaic')!
  const list = root.querySelector<HTMLElement>('.project-list')!
  const compact = matchMedia(
    '(max-width:730px), (max-width:960px) and (max-height:510px) and (pointer:coarse)',
  )
  const desktop = matchMedia('(min-width:940px) and (min-height:680px)')
  const tiles = Array.from(wall.querySelectorAll<HTMLAnchorElement>('[data-piece]'), (link) => {
    const [first, next] = link.querySelectorAll('img')
    if (!first) throw Error('Missing preview')
    const labels: Record<string, string> = JSON.parse(link.dataset.labels!)
    if (next && link.dataset.step) next.fetchPriority = 'low'
    const { motion, beat, step, scroll, threshold } = link.dataset
    return {
      link,
      first,
      next,
      labels,
      motion,
      beat: Number(beat),
      step: Number(step),
      scroll,
      threshold: Number(threshold),
      shifted: false,
      top: 0,
      width: 0,
      height: 0,
    }
  })
  let frame = 0,
    glide = 0,
    inset = 0,
    nearby = false
  const observer = new IntersectionObserver(
    ([entry]) => {
      nearby = !!entry?.isIntersecting
      schedule()
    },
    { rootMargin: '340px 0px' },
  )
  function schedule() {
    if (!frame && nearby) frame = requestAnimationFrame(render)
  }
  function measure() {
    if (root.hidden || root.inert) return
    const height = innerHeight
    const bounds = wall.getBoundingClientRect()
    inset = parseFloat(getComputedStyle(root).paddingTop)
    const nextGlide =
      desktop.matches && !reduced.matches && bounds.height >= height * 0.74
        ? Math.round(Math.min(267, Math.max(145, height * 1.43 - bounds.height - 95)))
        : 0
    for (const tile of tiles) {
      const rect = tile.link.getBoundingClientRect()
      tile.width = tile.link.offsetWidth
      tile.height = tile.link.offsetHeight
      tile.top = rect.top - bounds.top + (rect.height - tile.height) / 2
    }
    if (nextGlide !== glide) {
      glide = nextGlide
      root.style.setProperty('--glide', glide + 'px')
      root.classList.toggle('coasting', glide > 0)
    }
    schedule()
  }
  function render() {
    frame = 0
    if (root.inert || root.hidden || !nearby) return
    const height = innerHeight
    const entry = root.getBoundingClientRect().top
    const start = entry + inset
    if (scrollY <= 1 && start >= height) return
    const margin = Math.min(340, height * 0.46)
    const still = reduced.matches
    const pass =
      still || innerWidth <= 730
        ? 0
        : Math.max(0, Math.min(height, height - entry - root.offsetHeight)) * 0.13
    const translate = pass ? '0 ' + pass.toFixed(1) + 'px' : ''
    if (wall.style.translate !== translate) wall.style.translate = translate
    for (const tile of tiles) {
      const { link, first, next, width, top, motion, beat, step, scroll } = tile
      if (!width) continue
      const y = start + top // Keep advancing the sequence while the wall is sticky.
      if (y > height + margin || y + tile.height + glide < -100) continue
      const reveal = motion === 'reveal'
      const failed = first.hasAttribute('src') && first.complete && !first.naturalWidth
      if (!still || !reveal) load(first, width)
      let key = first.dataset.frame!
      if (scroll || motion === 'pan') {
        const span = Math.min(0.71 * height, top * 0.96)
        const progress = scroll
          ? still
            ? 1
            : ease((span - y) / (Math.min(0.51 * height, span * 0.86) + glide * 0.53))
          : still
            ? 0
            : ease(
                (Math.min(0.65 * height, top) - y) /
                  (Math.min(0.5 * height, top * 0.9) + glide * 0.46),
              )
        if (ready(first)) {
          const travel = Math.max(
            0,
            (width * first.naturalHeight) / first.naturalWidth - tile.height,
          )
          first.style.transform = 'translateY(' + (-travel * progress).toFixed(2) + 'px)'
        }
        if (scroll && progress >= tile.threshold) key = scroll
      } else if (next && reveal) {
        load(next, width)
        const progress = ready(next)
          ? still || !ready(first)
            ? 1
            : ease((height * 0.68 - y) / (height * 0.59))
          : 0
        first.style.transform = 'translateY(' + (-100 * progress).toFixed(2) + '%)'
        next.style.transform =
          'translateY(' +
          (81 * (1 - progress)).toFixed(2) +
          '%) scale(' +
          (0.59 + 0.41 * ease((progress - 0.12) / 0.88)).toFixed(4) +
          ')'
        if (progress >= 0.53) key = next.dataset.frame!
      } else if (next) {
        const delay = compact.matches ? height * 0.042 : Math.min(74, height * 0.09)
        const boundary =
          glide && beat
            ? entry + glide * beat
            : Math.max(entry + delay, y + tile.height / 2 - height * step) + glide * 0.54
        if (!still && boundary < margin) load(next, width)
        const shifted = ready(next) && (failed || (!still && boundary < (tile.shifted ? 9 : -9)))
        if (tile.shifted !== shifted) {
          tile.shifted = shifted
          link.classList.toggle('shifted', shifted)
        }
        if (shifted) key = next.dataset.frame!
      }
      if (key !== link.dataset.current) {
        link.dataset.current = key
        link.setAttribute('aria-label', tile.labels[key]!)
      }
    }
  }
  function onPreview(event: Event) {
    const image = event.target
    if (!(image instanceof HTMLImageElement)) return
    const tile = tiles.find((item) => item.first === image || item.next === image)
    if (!tile) return
    const { first, next, width, link, motion } = tile
    if (event.type === 'error') {
      if (image === first && next) load(next, width)
      if (image === next && motion === 'reveal') load(first, width)
    }
    link.classList.toggle('loaded', ready(first) || !!(next && ready(next)))
    schedule()
  }
  wall.addEventListener('load', onPreview, true)
  wall.addEventListener('error', onPreview, true)
  const { signal } = reduced
  highlight(wall, signal)
  wall.hidden = false
  list.hidden = true
  measure()
  observer.observe(root)
  // Changing glide can resize an observed ancestor in WebKit.
  const resize = new ResizeObserver(() => requestAnimationFrame(measure))
  resize.observe(wall)
  window.addEventListener('scroll', schedule, { passive: true, signal })
  window.addEventListener('resize', measure, { signal })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    resize.disconnect()
    cancelAnimationFrame(frame)
  })
  wall.addEventListener('focusin', schedule)
  reduced.addEventListener('change', measure)
  return measure
}
