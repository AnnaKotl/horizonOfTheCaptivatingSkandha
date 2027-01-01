import type { Motion } from '../../browser/motion'
import { strength } from './contours'
import { terrain, type Bend } from './terrain'

export function relief(top: HTMLElement, reduced: Motion) {
  const { signal } = reduced
  const zone = top.querySelector<HTMLElement>('.relief')!
  const canvas = zone.querySelector('canvas')!
  const connection = (
    navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }
  ).connection
  const precise = matchMedia('(any-pointer:fine)')
  const accent = getComputedStyle(zone).getPropertyValue('--ridge').trim()
  let surface: Awaited<ReturnType<typeof terrain>>
  let preparing: AbortController | undefined
  let frame = 0,
    visible = !location.hash || location.hash === '#top',
    lost = false,
    changed = true
  let opening =
    !location.hash && scrollY === 0 && performance.getEntriesByType('paint').length === 0
  let started = 0,
    last = 0,
    active = -Infinity,
    drag = 0
  let zoneHeight = 0,
    origin = 0,
    mx = 0,
    my = 0
  const bend: Bend = { x: 0, y: 0, heat: 0, tilt: 0 }

  let modal = !!document.querySelector('dialog[open]')
  const allowed = () => !reduced.matches && !connection?.saveData && !lost
  const live = () => visible && !document.hidden && allowed() && !modal
  function finish() {
    if (opening) surface?.finish()
    else if (bend.heat > 0) surface?.deform()
    zone.removeAttribute('data-preparing')
    opening = false
    active = -Infinity
    bend.heat = 0
    cancelAnimationFrame(frame)
    frame = 0
  }
  function poster() {
    preparing?.abort()
    preparing = undefined
    finish()
    zone.removeAttribute('data-live')
    surface = undefined
    changed = true
    canvas.width = 0
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(paint)
  }
  function paint(now: number) {
    frame = 0
    if (!surface || !live()) {
      finish()
      return
    }
    if (opening) {
      if (!started) started = now
      const progress = (now - started) / 1480
      if (progress >= 1) {
        finish()
        return
      }
      surface.reveal(progress)
      queue()
      return
    }
    const force = strength(now - active)
    if (!force) {
      finish()
      return
    }
    const interval = now - last
    const k = 1 - Math.exp(-Math.min(54, Math.max(1, interval)) / 49)
    last = now
    bend.x += (mx - bend.x) * k
    bend.y += (my - bend.y) * k
    bend.tilt += (drag - bend.tilt) * k
    drag *= 1 - k * 0.24
    bend.heat += (force - bend.heat) * k
    surface.deform(bend, interval > 32)
    queue()
  }
  async function sync() {
    if (!allowed()) {
      poster()
      return
    }
    if (!live()) {
      if (preparing) poster()
      else finish()
      return
    }
    if (!changed) return
    if (surface) finish()
    preparing?.abort()
    surface = undefined
    const { width, height, top: y } = zone.getBoundingClientRect()
    zoneHeight = height
    origin = y + scrollY
    if (!width || !height) return
    const job = new AbortController()
    preparing = job
    changed = false
    if (opening) zone.toggleAttribute('data-preparing', true)
    try {
      const context = canvas.getContext('2d')
      if (!context) {
        poster()
        return
      }
      const next = await terrain(context, Math.round(width), Math.round(height), accent, job.signal)
      if (job.signal.aborted || !next) return
      surface = next
      preparing = undefined
      if (opening) queue()
      else surface.finish()
      zone.toggleAttribute('data-live', true)
      zone.removeAttribute('data-preparing')
    } catch {
      if (!job.signal.aborted) poster()
    }
  }
  top.addEventListener('pointermove', (event) => {
    if (!surface || !precise.matches || event.pointerType !== 'mouse' || !live()) return
    if (opening) finish()
    const x = event.clientX,
      y = event.pageY - origin
    const now = performance.now()
    if (y < -190 || y > zoneHeight + 190) return
    if (now - active > 680) {
      bend.x = x
      bend.y = y
      drag = bend.tilt = 0
    } else drag += (Math.max(-1, Math.min(1, (x - mx) / 23)) - drag) * 0.4
    mx = x
    my = y
    active = now
    queue()
  })
  top.addEventListener('pointerleave', () => {
    active = Math.min(active, performance.now() - 260)
  })
  for (const event of ['pointerdown', 'keydown', 'scroll', 'pagehide'])
    window.addEventListener(event, finish, { passive: true, signal })
  canvas.addEventListener('contextlost', () => {
    lost = true
    poster()
  })
  canvas.addEventListener('contextrestored', () => {
    lost = false
    sync()
  })
  document.addEventListener('visibilitychange', sync, { signal })
  document.addEventListener(
    'toggle',
    () => {
      modal = !!document.querySelector('dialog[open]')
      sync()
    },
    { capture: true, signal },
  )
  window.addEventListener('pageshow', sync, { signal })
  reduced.addEventListener('change', sync)
  connection?.addEventListener?.('change', sync, { signal })
  let size = ''
  const resize = () => {
    const key = [zone.clientWidth, zone.clientHeight, devicePixelRatio].join('/')
    if (size === key) return
    size = key
    changed = true
    sync()
  }
  const sizeObserver = new ResizeObserver(resize)
  sizeObserver.observe(zone)
  const observer = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting
    sync()
  })
  observer.observe(top)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    sizeObserver.disconnect()
    poster()
  })
  window.addEventListener('resize', resize, { signal })
  resize()
}
