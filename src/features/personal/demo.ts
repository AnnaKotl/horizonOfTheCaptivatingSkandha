import { playback } from '../../browser/playback'
import type { Motion } from '../../browser/motion'
function swipe(link: HTMLAnchorElement, change: (delta: number) => void) {
  let origin: PointerEvent | undefined
  let dragged = false
  link.draggable = false
  link.addEventListener('pointerdown', (event) => {
    dragged = false
    origin = event.isPrimary && event.button === 0 ? event : undefined
    if (origin) link.setPointerCapture(event.pointerId)
  })
  link.addEventListener('lostpointercapture', () => {
    origin = undefined
  })
  link.addEventListener('pointerup', (event) => {
    if (!origin || event.pointerId !== origin.pointerId) return
    const dx = event.clientX - origin.clientX,
      dy = event.clientY - origin.clientY
    origin = undefined
    dragged = Math.abs(dx) > 10
    if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.3) change(dx < 0 ? 1 : -1)
  })
  link.addEventListener('click', (event) => {
    if (dragged && event.detail) event.preventDefault()
  })
  link.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    change(event.key === 'ArrowRight' ? 1 : -1)
  })
}

export function demo(card: HTMLElement, reduced: Motion) {
  const link = card.querySelector<HTMLAnchorElement>('.demo')!
  const status = card.querySelector<HTMLElement>('[role=status]')!
  const first = link.querySelector<HTMLElement>('[data-scene]')!
  const scenes = [
    first,
    ...Array.from(link.querySelectorAll('template'), (t) =>
      t.content.querySelector<HTMLElement>('[data-scene]')!,
    ),
  ]
  let active = first,
    index = 0,
    intent = 0,
    revision = 0
  let intro: Animation | undefined
  let played = false

  function settle() {
    for (const layer of link.querySelectorAll('[data-scene]')) {
      for (const a of layer.getAnimations()) a.cancel()
      if (layer !== active) layer.remove()
    }
  }
  function present(next: HTMLElement, animate: boolean) {
    const previous = active
    previous.inert = true
    active = next
    active.inert = false
    link.append(next)
    if (!animate || reduced.matches) {
      settle()
      return
    }
    // Leave prior layers in place until the incoming frame is fully opaque.
    const fade = next.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 1080,
      easing: 'cubic-bezier(.42,0,.23,1)',
    })
    fade.onfinish = () => {
      if (previous !== active) previous.remove()
    }
  }
  async function select(target: number, animate = true, auto = false) {
    const token = ++revision
    intent = target
    if (index === target) return
    const next = document.importNode(scenes[target]!, true)
    const images = Array.from(next.querySelectorAll('img'))
    try {
      await Promise.all(
        images.map((image) => {
          image.loading = 'eager'
          if (image.dataset.src) image.src = image.dataset.src
          return image.decode()
        }),
      )
    } catch {
      if (revision === token) intent = index
      return
    }
    if (token !== revision) return
    index = target
    present(next, animate)
    if (animate && !auto) status.textContent = images.map((image) => image.alt).join(', ')
  }
  function pause() {
    revision++
    intent = index
    intro?.cancel()
    settle()
  }
  const manual = playback(
    card,
    reduced,
    4300,
    () => select((index + 1) % scenes.length, true, true),
    pause,
    reduced.signal,
  )
  link.addEventListener('pointerdown', () => manual(true))
  function leave() {
    manual(link === document.activeElement)
    pause()
    played = false
    if (active !== first) {
      present(first, false)
      index = intent = 0
    }
    status.textContent = ''
  }
  function enter(delay: number) {
    if (played) return
    played = true
    if (reduced.matches || card.contains(document.activeElement)) return
    intro = card.animate(
      [
        { opacity: 0.14, transform: 'translateY(23px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 660, delay, easing: 'cubic-bezier(.16,.67,.25,1)', fill: 'backwards' },
    )
  }
  link.addEventListener('focus', () => {
    intro?.cancel()
    manual(true)
  })
  link.addEventListener('blur', () => manual(false))
  link.setAttribute('aria-describedby', 'browse-demo')
  link.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight')
  swipe(link, (delta) => {
    manual(true)
    void select((intent + delta + scenes.length) % scenes.length)
  })

  return {
    enter,
    leave,
    pause,
    current: () => scenes[index]!.dataset.scene!,
    restore: (id: string) => {
      const target = scenes.findIndex((frame) => frame.dataset.scene === id)
      if (target > 0) void select(target, false)
    },
  }
}
