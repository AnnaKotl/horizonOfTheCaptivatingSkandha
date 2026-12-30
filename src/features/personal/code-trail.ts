import type { Motion } from '../../browser/motion'
interface Glyph {
  x: number
  y: number
  born: number
  life: number
  drift: number
  power: number
  index: number
}

export function codeTrail(root: HTMLElement, reduced: Motion) {
  const canvas = root.querySelector('canvas')!
  const precise = matchMedia('(hover:hover) and (pointer:fine)')
  const alphabet = '01<>?=[]{}10/~'
  const glyphs: Glyph[] = []
  let context: CanvasRenderingContext2D | null = null
  let frame = 0,
    last = 0,
    width = 0,
    height = 0,
    x = -900,
    y = -900
  let point: PointerEvent | undefined

  function clear() {
    cancelAnimationFrame(frame)
    frame = 0
    glyphs.length = 0
    point = undefined
    x = y = -900
    context = null
    canvas.width = canvas.height = 1
  }
  function scatter(event: PointerEvent, now: number) {
    const rect = canvas.getBoundingClientRect()
    if (!context) {
      context = canvas.getContext('2d')
      if (!context) return
      width = rect.width
      height = rect.height
      const scale = Math.min(1.45, devicePixelRatio, 3200 / width)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      context.scale(scale, scale)
      context.font = '14px "Fixel Text", sans-serif'
      context.textAlign = 'center'
      context.fillStyle = getComputedStyle(root).getPropertyValue('--ridge').trim()
    }
    const radius = Math.min(388, width * 0.195)
    const occupied = new Set<number>()
    last = now
    x = event.clientX
    y = event.clientY
    for (let n = 0; n < 20; n++) {
      const angle = Math.random() * Math.PI * 2
      const k = 0.046 + 0.954 * Math.random() ** 1.52
      const col = Math.round((x - rect.left + Math.cos(angle) * radius * k) / 12) * 12
      const row = Math.round((y - rect.top + Math.sin(angle) * radius * k * 0.8) / 16) * 16
      const key = col * 65536 + row
      if (occupied.has(key)) continue
      occupied.add(key)
      glyphs.push({
        x: col,
        y: row,
        born: now,
        life: 560 + 460 * Math.random(),
        drift: 32 + 76 * k + 24 * Math.random(),
        power: (0.86 - 0.76 * k) * (0.62 + 0.38 * Math.random()),
        index: Math.floor(Math.random() * alphabet.length),
      })
    }
    if (glyphs.length > 465) glyphs.splice(0, glyphs.length - 465)
  }
  function paint(now: number) {
    frame = 0
    if (point && (!context || now - last >= 26)) {
      scatter(point, now)
      point = undefined
    }
    if (!context) return
    context.clearRect(0, 0, width, height)
    let count = 0
    for (const bit of glyphs) {
      const t = (now - bit.born) / bit.life
      if (t >= 1) continue
      glyphs[count++] = bit
      context.globalAlpha = bit.power * (1 - t) ** 1.34
      context.fillText(
        alphabet[(bit.index + Math.floor(t * 4)) % alphabet.length]!,
        bit.x + 4,
        bit.y + bit.drift * t,
      )
    }
    glyphs.length = count
    if (count || point) frame = requestAnimationFrame(paint)
  }
  root.addEventListener(
    'pointermove',
    (event) => {
      if (
        event.pointerType !== 'mouse' ||
        event.buttons ||
        reduced.matches ||
        !precise.matches ||
        document.hidden
      )
        return
      if (Math.abs(event.clientX - x) + Math.abs(event.clientY - y) < 4) return
      point = event
      if (!frame) frame = requestAnimationFrame(paint)
    },
    { passive: true },
  )
  root.addEventListener('pointerleave', () => {
    point = undefined
    x = y = -900
  })
  precise.addEventListener('change', clear, { signal: reduced.signal })
  const size = new ResizeObserver(() => {
    if (context) clear()
  })
  size.observe(root)
  reduced.signal.addEventListener('abort', () => {
    size.disconnect()
    clear()
  })
  return clear
}
