import type { Motion } from './motion'
export function ribbon(band: HTMLElement, motion: Motion, reverse = false, manual = false) {
  const row = band.querySelector('ul')!
  let visible = false,
    hover = false
  let players: Animation[] = []
  let progress = 0
  let clone: HTMLElement | undefined
  function sync() {
    for (const a of players) {
      if (!visible || hover || motion.paused || band.matches(':focus-within')) a.pause()
      else a.play()
    }
  }
  function stop() {
    if (players[0])
      progress =
        (Number(players[0].currentTime) / Number(players[0].effect!.getTiming().duration)) % 1
    for (const a of players) a.cancel()
    players = []
  }
  function setup() {
    stop()
    const w = row.getBoundingClientRect().width
    const overflow = w > band.clientWidth + 1
    band.toggleAttribute('data-scroll', overflow)
    band.tabIndex = overflow ? 0 : -1
    if (!overflow || motion.matches) {
      clone?.remove()
      clone = undefined
      band.removeAttribute('data-loop')
      return
    }
    if (!clone) {
      clone = row.cloneNode(true) as HTMLElement
      clone.setAttribute('aria-hidden', 'true')
      band.append(clone)
      band.setAttribute('data-loop', '')
    }
    if (manual) return
    const duration = (w / (reverse ? 35 : 38)) * 1000
    const frames = [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(-100%,0,0)' }]
    if (reverse) frames.reverse()
    players = [row, clone].map((node) => {
      const a = node.animate(frames, { duration, iterations: Infinity })
      a.currentTime = progress * duration
      return a
    })
    sync()
  }
  function takeControl() {
    if (!players.length) return
    const offset = band.getBoundingClientRect().left - row.getBoundingClientRect().left
    manual = true
    // Keep the second run visible when the gesture starts across the loop boundary.
    stop()
    band.scrollLeft = Math.max(0, offset % row.offsetWidth)
  }
  if (manual) setup()
  const size = new ResizeObserver(setup)
  size.observe(row)
  size.observe(band)
  const visibility = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    sync()
  })
  visibility.observe(band)
  motion.signal.addEventListener('abort', () => {
    size.disconnect()
    visibility.disconnect()
    stop()
  })
  motion.addEventListener('change', setup)
  motion.addEventListener('pause', sync)
  band.addEventListener('pointerenter', (e) => {
    hover = e.pointerType === 'mouse'
    sync()
  })
  band.addEventListener('pointerleave', () => {
    hover = false
    sync()
  })
  band.addEventListener('focusin', sync)
  band.addEventListener('focusout', () => requestAnimationFrame(sync))
  band.addEventListener('pointerdown', takeControl)
  band.addEventListener(
    'wheel',
    (e) => {
      if (e.deltaX) takeControl()
    },
    { passive: true },
  )
  band.addEventListener('scroll', () => {
    if (!players.length || !band.scrollLeft) return
    manual = true
    stop()
  })
  band.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || band.tabIndex < 0)
      return
    if (event.key === 'Escape') {
      manual = false
      band.scrollLeft = 0
      setup()
      return
    }
    if (event.key === ' ') {
      event.preventDefault()
      takeControl()
      return
    }
    const step = band.clientWidth * 0.7
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    takeControl()
    const offset = band.scrollLeft
    const positions: Record<string, number> = {
      ArrowLeft: offset - step,
      ArrowRight: offset + step,
      Home: 0,
      End: band.scrollWidth,
    }
    event.preventDefault()
    band.scrollTo({ left: positions[event.key]!, behavior: motion.matches ? 'instant' : 'smooth' })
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
