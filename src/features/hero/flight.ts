import type { Motion } from '../../browser/motion'

export function flight(hero: HTMLElement, motion: Motion) {
  const plane = hero.querySelector<HTMLElement>('#flyby')!
  const drone = plane.querySelector('g')!
  const title = hero.querySelector('h1')!
  const subtitle = hero.querySelector('p')!
  const dock = document.querySelector('.dock')!
  let first = true,
    visible = false,
    lower = Math.random() < 0.5,
    direction = Math.random() < 0.5 ? -1 : 1
  let timer = 0,
    travel: Animation | undefined,
    roll: Animation | undefined
  function reset() {
    clearTimeout(timer)
    if (travel) {
      travel.onfinish = null
      travel.cancel()
      roll?.cancel()
    }
    if (!visible || motion.paused || motion.matches) return
    timer = window.setTimeout(
      fly,
      first ? 2200 + Math.random() * 1650 : 15500 + Math.random() * 17000,
    )
  }
  function fly() {
    const edge = hero.getBoundingClientRect(),
      nav = dock.getBoundingClientRect()
    const heading = title.getBoundingClientRect(),
      w = plane.offsetWidth
    const ceiling = nav.bottom < innerHeight * 0.48 ? nav.bottom + 6 : edge.top + 6
    const above: [number, number] = [
      Math.max(ceiling, heading.top - Math.min(50, w * 0.45)),
      heading.top - 3,
    ]
    const below: [number, number] = [heading.bottom, subtitle.getBoundingClientRect().top]
    const fits = ([a, b]: [number, number]) => b - a >= Math.max(12, w * 0.14)
    const low = fits(below) && (lower || !fits(above))
    const lane = low ? below : above
    if (!w || !fits(lane)) return
    const [top, bottom] = lane,
      gap = bottom - top
    const scale = Math.min(1, gap / (w * 0.226))
    const center = (top + bottom) / 2 - edge.top - plane.offsetHeight / 2
    const room = Math.max(0, gap / 2 - w * scale * (low ? 0.08 : 0.117) - 1)
    const duration = Math.min(7100, Math.max(3700, 2950 + edge.width * 1.95)) + Math.random() * 675
    const climb = Math.random() < 0.47 ? 0 : Math.random() < 0.5 ? -1 : 1
    const phase = Math.random() * 2 * Math.PI,
      spin = Math.random() < 0.5 ? -1 : 1
    const path = Array.from({ length: 76 }, (_, i) => {
      const u = i / 75,
        end = Math.min(1, Math.max(0, (u - 0.7) / 0.235))
      const x = (direction === 1 ? u : 1 - u) * (edge.width + 2 * w) - 1.826 * w
      const y =
        center +
        room *
          ((u - 0.5) * 1.22 * climb +
            0.14 * Math.sin(2 * Math.PI * u + phase) -
            0.24 * Math.sin(Math.PI * end))
      const angle =
        (low ? 0.44 : 1) *
        (climb * 2 + 1.4 * Math.cos(2 * Math.PI * u + phase) - 3.2 * Math.sin(2 * Math.PI * end))
      return {
        transform:
          'translate3d(' +
          x +
          'px,' +
          y +
          'px,0) scale(' +
          scale * direction +
          ',' +
          scale +
          ') rotate(' +
          angle +
          'deg)',
        opacity: 0.83 * Math.min(1, u * 11, (1 - u) * 12),
      }
    })
    const turn = 'rotateX(' + spin * 360 + 'deg)'
    roll = drone.animate(
      [
        { transform: 'rotateX(0deg)', offset: 0 },
        { transform: 'rotateX(0deg)', offset: 0.72, easing: 'cubic-bezier(.4,0,.24,1)' },
        { transform: turn, offset: 0.91 },
        { transform: turn },
      ],
      { duration },
    )
    travel = plane.animate(path, { duration })
    first = false
    lower = !low
    direction *= -1
    travel.onfinish = reset
  }
  const resize = new ResizeObserver(reset)
  for (const el of [hero, title, subtitle, dock]) resize.observe(el)
  const observer = new IntersectionObserver(
    ([e]) => {
      visible = !!e && e.intersectionRatio >= 0.87
      reset()
    },
    { threshold: [0, 0.87] },
  )
  observer.observe(hero)
  motion.signal.addEventListener('abort', () => {
    resize.disconnect()
    observer.disconnect()
    reset()
  })
  motion.addEventListener('change', reset)
  motion.addEventListener('pause', reset)
}
