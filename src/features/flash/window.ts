import { backgrounds } from './landscape'
import { render, type Point } from './render'
import { reveal } from './reveal'
import { stream } from './stream'
import { W, H } from './pixels'
import type { Motion } from '../../browser/motion'

export async function mount(root: HTMLElement, motion: Motion, life: AbortController) {
  const { signal } = life
  const hit = root.querySelector('button')!
  const screen = hit.querySelector('canvas')!
  let intro = motion.matches ? undefined : reveal(root.querySelector<HTMLElement>('.window')!)
  function finishIntro() {
    intro?.remove()
    intro = undefined
  }
  signal.addEventListener('abort', finishIntro, { once: true })
  const scenes = await backgrounds(signal)
  if (motion.matches) finishIntro()
  signal.throwIfAborted()
  const art = render(screen, scenes),
    code = stream(root, signal)
  let t = 0,
    frame = 0,
    prev = 0,
    elapsed = 0,
    visible = false
  let hover: Point | undefined,
    down: PointerEvent | undefined,
    drag = false
  const active = () => visible && !motion.paused && !signal.aborted
  function coords(e: MouseEvent) {
    const box = hit.getBoundingClientRect()
    return {
      x: ((e.clientX - box.left) * W) / box.width,
      y: ((e.clientY - box.top) * H) / box.height,
    }
  }
  function paint() {
    try {
      const age = art.paint(t, hover, motion.matches)
      code(t, age, motion.matches)
      if (intro) {
        const progress = t / 0.9
        if (progress >= 1) finishIntro()
        else intro.paint(progress)
      }
    } catch {
      life.abort()
    }
  }
  function loop(now: number) {
    if (!active() || motion.matches) return
    if (prev) elapsed += Math.min(90, now - prev)
    prev = now
    if (elapsed >= 1000 / 30 - 0.5) {
      t += elapsed / 1000
      elapsed = 0
      paint()
    }
    if (!signal.aborted) frame = requestAnimationFrame(loop)
  }
  function clear() {
    hover = undefined
    down = undefined
  }
  function stop() {
    cancelAnimationFrame(frame)
    prev = 0
    clear()
  }
  function sync() {
    stop()
    if (motion.matches) finishIntro()
    if (!active()) return
    paint()
    if (!motion.matches && !signal.aborted) frame = requestAnimationFrame(loop)
  }
  // Wait until the first tiles clear the bottom navigation on phones.
  const desktop = 0.12,
    phone = 0.28
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry) return
      const threshold = innerWidth < 670 ? phone : desktop
      if (
        intro &&
        !visible &&
        entry.intersectionRatio < threshold &&
        entry.boundingClientRect.height * threshold < innerHeight
      )
        return
      if (visible === entry.isIntersecting) return
      visible = entry.isIntersecting
      if (!visible) finishIntro()
      sync()
    },
    { threshold: [0, desktop, phone] },
  )
  signal.addEventListener('abort', () => {
    stop()
    observer.disconnect()
    hit.hidden = true
    root.removeAttribute('data-ready')
  })
  for (const c of [screen, root.querySelector('.editor')!])
    c.addEventListener('contextlost', () => life.abort(), { signal })
  motion.addEventListener('change', sync, { signal })
  motion.addEventListener('pause', sync, { signal })
  hit.addEventListener('focus', finishIntro, { signal })
  hit.addEventListener(
    'pointerdown',
    (e) => {
      finishIntro()
      drag = !e.isPrimary
      down = e
    },
    { signal },
  )
  hit.addEventListener(
    'pointermove',
    (e) => {
      if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 10) drag = true
      if (e.pointerType === 'mouse' && !motion.matches) hover = coords(e)
    },
    { signal },
  )
  hit.addEventListener(
    'pointerup',
    (e) => {
      down = undefined
      if (e.pointerType === 'touch') hover = undefined
    },
    { signal },
  )
  hit.addEventListener(
    'pointercancel',
    () => {
      drag = true
      clear()
    },
    { signal },
  )
  hit.addEventListener('pointerleave', clear, { signal })
  hit.addEventListener('blur', clear, { signal })
  window.addEventListener('blur', clear, { signal })
  hit.addEventListener(
    'click',
    (e) => {
      if ((e.detail && drag) || motion.paused) return
      finishIntro()
      const p = e.detail ? coords(e) : { x: W / 2, y: H / 2 }
      art.select(t, p, motion.matches)
      if (motion.matches) paint()
    },
    { signal },
  )
  paint()
  if (signal.aborted) return
  root.dataset.ready = ''
  hit.hidden = false
  observer.observe(root)
}
