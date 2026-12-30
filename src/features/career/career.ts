import type { Motion } from '../../browser/motion'
import { desktop, mobile, paint } from './terrain'
import { reader } from './reader'
import { stack, type CareerPosition } from './stack'

export function career(root: HTMLElement, reduced: Motion, saved?: CareerPosition) {
  const stage = root.querySelector<HTMLElement>('.timeline')!
  const ascent = root.querySelector<HTMLElement>('.ascent')!
  const canvas = ascent.querySelector('canvas')!
  const bios = Array.from(root.querySelectorAll<HTMLElement>('.bio'))
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.steps button'))
  const last = buttons.length - 1
  let selected = last,
    shown = -1,
    step = -1,
    travel = 0,
    timer = 0
  let compact: boolean | undefined,
    near = false,
    rendered = ''
  let manual = false
  const details = root.querySelector('details')!
  const resetPreview = () => window.clearTimeout(timer)
  function show(i: number) {
    resetPreview()
    if (shown === i) return
    shown = i
    bios.forEach((bio, k) => {
      bio.inert = k !== i
      buttons[k]!.setAttribute('aria-pressed', String(i === k))
    })
    root.toggleAttribute('data-final', i === last)
  }
  function climb(amount: number) {
    const value = amount.toFixed(4)
    if (ascent.style.getPropertyValue('--climb') !== value)
      ascent.style.setProperty('--climb', value)
  }
  const progressAt = (distance: number) =>
    travel ? Math.min(1, Math.max(0, distance / travel)) * (last + 1.5) : last + 1.5
  const indexAt = (progress: number) => Math.min(last, Math.floor(progress))
  function select(i: number) {
    // Pointer activation may arrive before the scroll event caused by bringing a date into view.
    if (!details.open) step = indexAt(progressAt(-root.getBoundingClientRect().top))
    manual = true
    selected = i
    show(i)
    climb(travel ? i / last : 1)
  }
  buttons.forEach((button, i) => {
    let hovering = false
    button.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || hovering) return
      hovering = true
      resetPreview()
      timer = window.setTimeout(() => show(i), 100)
    })
    button.addEventListener('pointerleave', () => {
      hovering = false
      resetPreview()
      if (!button.matches(':focus-visible')) timer = window.setTimeout(() => show(selected), 132)
    })
    button.onfocus = () => {
      if (button.matches(':focus-visible')) show(i)
    }
    button.onblur = () => show(selected)
    button.onclick = () => select(i)
    button.onkeydown = (e) => {
      const next = (
        { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last } as Record<string, number>
      )[e.key]
      if (next === undefined) return
      e.preventDefault()
      const index = Math.min(last, Math.max(0, next))
      buttons[index]!.focus({ preventScroll: true })
      select(index)
    }
  })
  const dialog = reader(root, bios)
  const skills = stack(root, stage, details, reduced)
  root.setAttribute('data-ready', '')
  ascent.hidden = false
  show(last)
  const draw = () => {
    if (!near) return
    const key = [canvas.clientWidth, canvas.clientHeight, devicePixelRatio].join('/')
    if (rendered === key) return
    rendered = key
    paint(canvas, !!compact)
  }
  canvas.addEventListener('contextrestored', () => {
    rendered = ''
    draw()
  })
  const observer = new IntersectionObserver(
    ([entry]) => {
      near = !!entry?.isIntersecting
      draw()
    },
    { rootMargin: '420px 0px' },
  )
  observer.observe(root)
  reduced.signal.addEventListener('abort', () => {
    observer.disconnect()
    resetPreview()
  })
  function measure() {
    const small = ascent.clientWidth <= 850
    if (small !== compact) {
      compact = small
      buttons.forEach((button, i) => {
        const [x, y] = (small ? mobile : desktop)[i]!
        button.style.setProperty('--x', x * 100 + '%')
        button.style.setProperty('--y', String(y))
        bios[i]!.style.setProperty('--marker', desktop[i]![0] * 100 + 'vw')
      })
    }
    draw()
    if (details.open) return
    const height = stage.offsetHeight
    const pin = !reduced.matches && innerHeight >= 660 && height <= innerHeight + 1
    if (travel && !pin) {
      const offset = -root.getBoundingClientRect().top
      if (offset > 0 && offset <= travel + 1) scrollBy({ top: -offset, behavior: 'instant' })
    }
    root.toggleAttribute('data-pin', pin)
    travel = pin ? root.offsetHeight - height : 0
    if (!travel) climb(1)
  }
  function update(distance: number) {
    if (details.open || dialog.open) return
    const progress = progressAt(distance)
    const next = indexAt(progress)
    if (step !== next) {
      if (step !== -1) manual = false
      step = next
      if (!manual) {
        selected = next
        show(next)
      }
    }
    if (!manual) climb(Math.min(1, progress / (last + 0.55)))
  }
  function reset() {
    if (details.open) return
    step = -1
    manual = false
  }
  function reading(): CareerPosition {
    return { id: bios[selected]!.id, ...skills.reading() }
  }
  if (saved) {
    const index = bios.findIndex((b) => b.id === saved.id)
    if (index !== -1) {
      measure()
      select(index)
      step = -1
      skills.restore(saved)
    }
  }
  return { stage, measure, update, reset, reading, interrupt: skills.interrupt, dialog }
}
