const ease = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}

export function visibleFrame(link: HTMLAnchorElement) {
  const rect = link.getBoundingClientRect()
  const center = rect.left + rect.width / 2
  for (const image of link.querySelectorAll<HTMLImageElement>('img[data-frame]')) {
    const bounds = image.getBoundingClientRect()
    if (
      !link.dataset.scroll &&
      image.naturalWidth &&
      bounds.left <= center &&
      bounds.right > center
    )
      return image.dataset.frame
  }
  return link.dataset.current
}

export function mosaic(root: HTMLElement, reduced: MediaQueryList) {
  const tiles = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-piece]'), (link) => {
    const images = Array.from(link.querySelectorAll<HTMLImageElement>('img'))
    const labels: Record<string, string> = JSON.parse(link.dataset.labels!)
    for (const image of images)
      image.addEventListener('load', () => {
        if (image === images[0]) link.classList.add('loaded')
        schedule()
      })
    return { link, images, labels }
  })
  const nearby = new Set<Element>()
  const visibility = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) nearby.add(entry.target)
        else nearby.delete(entry.target)
      }
      schedule()
    },
    { rootMargin: '340px 0px' },
  )
  for (const { link } of tiles) visibility.observe(link)
  let frame = 0
  function schedule() {
    if (!frame && nearby.size) frame = requestAnimationFrame(render)
  }
  function render() {
    frame = 0
    if (root.inert || root.hidden) return
    const height = innerHeight
    const atTop = scrollY <= 1
    const views = tiles
      .filter((t) => nearby.has(t.link))
      .map((tile) => ({
        ...tile,
        rect: tile.link.getBoundingClientRect(),
        travel: tile.images[0]!.offsetHeight - tile.link.offsetHeight,
      }))
    for (const { link, images, labels, rect, travel } of views) {
      if (
        !rect.width ||
        rect.bottom < -100 ||
        rect.top > height + (atTop ? 0 : Math.min(340, height * 0.46))
      )
        continue
      const first = images[0]!,
        next = images[1]
      const progress = reduced.matches ? 1 : ease((0.7 * height - rect.top) / (0.51 * height))
      const advance =
        next && !reduced.matches && rect.top + rect.height / 2 < height * Number(link.dataset.step)
      for (const image of images) {
        if (image !== first && !advance) continue
        const { large, width, src } = image.dataset
        const target = large && rect.width * devicePixelRatio > Number(width) ? large : src!
        if (!image.hasAttribute('src') || (target === large && image.getAttribute('src') !== large))
          image.src = target
      }
      let key = first.dataset.frame!
      if (link.dataset.scroll) {
        first.style.transform = 'translateY(' + (-Math.max(0, travel) * progress).toFixed(2) + 'px)'
        if (progress >= Number(link.dataset.threshold)) key = link.dataset.scroll
      } else if (next) {
        const shifted = !!(advance && next.complete && next.naturalWidth)
        link.classList.toggle('shifted', shifted)
        if (shifted) key = next.dataset.frame!
      }
      if (key !== link.dataset.current) {
        link.dataset.current = key
        link.setAttribute('aria-label', labels[key]!)
      }
    }
  }
  const observe = new ResizeObserver(schedule)

  observe.observe(root)
  for (const { link } of tiles) observe.observe(link)
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  root.addEventListener('focusin', schedule)
  reduced.addEventListener('change', schedule)
  schedule()
  return schedule
}
