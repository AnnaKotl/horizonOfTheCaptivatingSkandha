import { playback } from '../../browser/playback'
import type { Motion } from '../../browser/motion'
import { galleryOrder } from '../../domain/portfolio'

export interface Selection {
  manual?: boolean
  initial: string
  current: string
}
export function gallery(root: HTMLElement, reduced: Motion, state: Selection, save: () => void) {
  const media = root.querySelector<HTMLElement>('.study-media')!
  const stage = media.querySelector<HTMLElement>('.screen-area')!
  const status = media.querySelector<HTMLElement>('[role=status]')!
  const order = galleryOrder(
    {
      id: root.dataset.case!,
      gallery: JSON.parse(media.dataset.gallery!),
      afterSelection: media.dataset.follow,
    },
    state.initial,
  )
  const frames = new Map<string, HTMLElement>()
  function register(frame: HTMLElement) {
    const image = frame.querySelector('img')!
    if (frame.dataset.screen) {
      frame.classList.add('cropped')
      const { left, top, width } = JSON.parse(frame.dataset.screen)
      frame.style.setProperty('--screen-left', left + '%')
      frame.style.setProperty('--screen-top', top + '%')
      frame.style.setProperty('--screen-width', width + '%')
    }
    if (frame.dataset.focus) frame.style.setProperty('--focus', frame.dataset.focus + '%')
    frame.style.setProperty(
      '--ratio',
      String(Number(image.getAttribute('width')) / Number(image.getAttribute('height'))),
    )
    frames.set(frame.dataset.shot!, frame)
  }
  register(stage.querySelector<HTMLElement>('[data-shot]')!)
  for (const template of media.querySelectorAll('template'))
    register(template.content.firstElementChild as HTMLElement)
  let active = frames.get(state.current)!
  stage.replaceChildren(active)
  media.querySelector<HTMLElement>('.frame-controls')!.hidden = false
  media.querySelector('.frame-links')!.remove()
  let intent = order.indexOf(state.current)
  let version = 0
  const lifetime = new AbortController()
  const { signal } = lifetime
  function settle() {
    for (const node of stage.querySelectorAll<HTMLElement>('[data-shot]')) {
      for (const a of node.getAnimations()) a.cancel()
      if (node !== active) node.remove()
    }
  }
  function pause() {
    version++
    intent = order.indexOf(state.current)
    settle()
  }
  function show(next: HTMLElement, delta: number) {
    const fixed = active.classList.contains('phone') && next.classList.contains('phone')
    const layers = Array.from(stage.querySelectorAll<HTMLElement>('[data-shot]'), (node) => {
      const style = getComputedStyle(node)
      return { node, opacity: style.opacity, transform: style.transform }
    })
    if (!stage.contains(next)) {
      layers.push({
        node: next,
        opacity: '0',
        transform: fixed ? 'none' : `translateX(${delta * 10}px) scale(.989)`,
      })
      stage.append(next)
    }
    active = next
    for (const { node, opacity, transform } of layers) {
      const selected = node === next
      node.inert = !selected
      for (const animation of node.getAnimations()) animation.cancel()
      if (reduced.matches || (!selected && Number(opacity) < 0.008)) {
        if (!selected) node.remove()
        continue
      }
      const animation = node.animate(
        [
          { opacity, transform },
          {
            opacity: selected ? 1 : 0,
            transform: selected || fixed ? 'none' : `translateX(${-delta * 9}px) scale(.989)`,
          },
        ],
        {
          duration: 490,
          easing: 'cubic-bezier(.28,.04,.2,1)',
          fill: selected ? 'none' : 'forwards',
        },
      )
      if (!selected)
        animation.onfinish = () => {
          if (node.inert) node.remove()
        }
    }
  }
  const manual = playback(stage, reduced, 6400, () => step(1, true), pause, signal)
  function takeControl() {
    stage.setAttribute('aria-live', 'polite')
    if (state.manual) return false
    state.manual = true
    manual(true)
    return true
  }
  function interact() {
    if (takeControl()) save()
  }
  function announce() {
    stage.setAttribute('aria-live', state.manual || reduced.matches ? 'polite' : 'off')
  }
  announce()
  reduced.addEventListener('change', announce, { signal })
  if (state.manual) manual(true)
  const links = media.querySelector<HTMLDetailsElement>('.more-cases')
  links?.addEventListener(
    'toggle',
    () => {
      if (links.open)
        links.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'instant' : 'smooth' })
    },
    { signal },
  )
  media.addEventListener('focusin', interact, { signal })
  media.addEventListener('click', interact, { signal })
  media.addEventListener('pointerdown', interact, { signal })
  async function step(delta: number, auto = false) {
    const changed = !auto && takeControl()
    const token = ++version
    intent = (intent + delta + order.length) % order.length
    const key = order[intent]!
    status.textContent = ''
    if (key === state.current) {
      if (changed) save()
      return
    }
    const target = frames.get(key)!
    if (target.ownerDocument !== document) document.adoptNode(target)
    const image = target.querySelector('img')!
    if (image.complete && !image.naturalWidth) image.setAttribute('src', image.src)
    try {
      await image.decode()
    } catch {
      if (token === version) {
        intent = order.indexOf(state.current)
        if (changed) save()
        if (auto) manual(true)
        else status.textContent = status.dataset.error!
      }
      return
    }
    if (token !== version) return
    show(target, delta)
    state.current = key
    save()
  }
  const image = active.querySelector('img')!
  image.addEventListener(
    'error',
    () => {
      if (active.contains(image)) status.textContent = status.dataset.error!
    },
    { once: true, signal },
  )
  for (const button of media.querySelectorAll('button'))
    button.addEventListener('click', () => step(Number(button.dataset.step)), { signal })
  let start: Touch | undefined
  stage.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : undefined
    },
    { signal, passive: true },
  )
  stage.addEventListener(
    'touchcancel',
    () => {
      start = undefined
    },
    { signal },
  )
  stage.addEventListener(
    'touchend',
    (e) => {
      const end = e.changedTouches[0]
      if (!start || !end) return
      const dx = end.clientX - start.clientX,
        dy = end.clientY - start.clientY
      start = undefined
      if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.4) void step(dx < 0 ? 1 : -1)
    },
    { signal },
  )
  reduced.addEventListener('change', pause, { signal })
  reduced.addEventListener('pause', pause, { signal })
  return {
    step,
    pause,
    destroy() {
      pause()
      lifetime.abort()
    },
  }
}
