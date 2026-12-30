import type { Motion } from '../../browser/motion'
export interface CareerPosition {
  id: string
  open: boolean
  held: number
  origin: number
}

export function stack(
  root: HTMLElement,
  stage: HTMLElement,
  details: HTMLDetailsElement,
  reduced: Motion,
) {
  const summary = details.querySelector('summary')!
  const body = details.querySelector<HTMLElement>('.skill-body')!
  const list = body.querySelector('dl')!
  let frame = 0,
    held = 0,
    origin = 0,
    follow = false
  function expand(offset: number, top: number) {
    held = offset
    origin = top
    const inset =
      stage.firstElementChild!.getBoundingClientRect().top - stage.getBoundingClientRect().top
    root.style.setProperty('--held', held + 'px')
    root.style.setProperty('--inset', inset + 'px')
    root.setAttribute('data-expanded', '')
    details.open = true
  }
  const interrupt = () => {
    follow = false
  }
  reduced.signal.addEventListener('abort', () => cancelAnimationFrame(frame))
  summary.onclick = (e) => {
    e.preventDefault()
    cancelAnimationFrame(frame)
    const closing = details.open && !details.hasAttribute('data-closing')
    const start = details.open ? body.getBoundingClientRect().height : 0
    const alpha = details.open ? Number(getComputedStyle(body).opacity) : 0
    const box = summary.getBoundingClientRect()
    const y = scrollY
    root.setAttribute('data-moving', '')
    if (!details.open)
      expand(
        Math.max(0, stage.getBoundingClientRect().top - root.getBoundingClientRect().top),
        box.top,
      )
    details.toggleAttribute('data-closing', closing)
    body.inert = closing
    const full = list.getBoundingClientRect().height
    const phone = innerWidth < 670
    const bottom = innerHeight - (phone ? 102 : 36)
    const reveal = Math.max(0, Math.min(box.top - (phone ? 22 : 92), box.bottom + full - bottom))
    const delta = closing ? box.top - origin : reveal
    const begin = performance.now()
    const duration = 340 + Math.min(160, Math.abs(delta) * 0.3)
    follow = true
    let last = y
    function tick(now: number) {
      if (Math.abs(scrollY - last) > 2) follow = false
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - begin) / duration))
      const progress = t * t * (3 - 2 * t)
      body.style.height = start + ((closing ? 0 : full) - start) * progress + 'px'
      body.style.opacity = String(alpha + ((closing ? 0 : 1) - alpha) * progress)
      if (follow && delta) {
        last = y + delta * progress
        scrollTo({ top: last, behavior: 'instant' })
      }
      if (t < 1) {
        frame = requestAnimationFrame(tick)
        return
      }
      details.open = !closing
      root.toggleAttribute('data-expanded', !closing)
      details.removeAttribute('data-closing')
      body.inert = false
      body.style.removeProperty('height')
      body.style.removeProperty('opacity')
      // Keep native scroll anchoring off until the sticky layout has settled.
      frame = requestAnimationFrame(() => root.removeAttribute('data-moving'))
    }
    tick(begin)
  }
  return {
    interrupt,
    reading: () => ({ open: details.open && !details.hasAttribute('data-closing'), held, origin }),
    restore: (state: CareerPosition) => {
      if (state.open && Number.isFinite(state.held) && Number.isFinite(state.origin))
        expand(state.held, state.origin)
    },
  }
}
