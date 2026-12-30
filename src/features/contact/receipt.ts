import type { Motion } from '../../browser/motion'

export function streams(card: HTMLElement, motion: Motion) {
  const canvas = card.querySelector('canvas')!
  const context = canvas.getContext('2d')
  if (!context || matchMedia('(forced-colors: active)').matches) return
  const pen = context
  const glyphs = '010101/.>/{}10=>0_'
  const interval = 1000 / (matchMedia('(pointer:fine)').matches ? 35 : 23)
  let width = 0,
    height = 0,
    stride = 0,
    visible = false,
    frame = 0,
    prev = 0,
    age = 0
  let point: PointerEvent | undefined
  const noise = (i: number) => {
    const v = Math.sin(i * 4927.31) * 23549.3
    return v - Math.floor(v)
  }
  function draw() {
    if (!width || !height) return
    const box = point && !motion.matches ? canvas.getBoundingClientRect() : undefined
    const x0 = point && box ? point.clientX - box.x : -300,
      y0 = point && box ? point.clientY - box.y : -300
    pen.clearRect(0, 0, width, height)
    for (let i = 0; i * stride < width; i++) {
      const x = i * stride + 5 + noise(i) * 3,
        speed = 28 + noise(i + 112) * 91
      const start = Math.floor(noise(i + 886) * (height + 350))
      const head = ((start + (age * speed) / 1000) % (height + 300)) - 32
      const count = 8 + Math.floor(noise(i + 336) * 14)
      const phase = Math.floor((age + start) / (370 + noise(i + 500) * 670))
      const brightness = 0.73 + 0.27 * noise(i + 42)
      for (let j = 0; j < count; j++) {
        const y = head - j * 17
        if (y < 0 || y > height + 15) continue
        const dx = x - x0,
          dy = y - y0,
          force = Math.max(0, 1 - (dx * dx + dy * dy) / 15000)
        const mask = Math.min(1, Math.max(0, (Math.abs(y / height - 0.5) - 0.122) * 5.5) + 0.043)
        pen.globalAlpha = Math.min(
          1,
          mask * ((j === 0 ? 0.93 : 0.58) * (1 - j / count) * brightness + force * 0.44),
        )
        pen.fillText(
          glyphs[(start * 7 + j * 41 + phase) % glyphs.length]!,
          x + dx * force * force * 0.51,
          y + dy * force * force * 0.32,
        )
      }
    }
  }
  function tick(now: number) {
    if (now - prev >= interval) {
      age += Math.min(82, now - prev)
      prev = now
      draw()
    }
    frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    if (!visible || motion.paused || motion.signal.aborted) return
    if (motion.matches) draw()
    else {
      prev = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  const size = new ResizeObserver(() => {
    const dpr = Math.min(devicePixelRatio, 1.5)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    pen.setTransform(dpr, 0, 0, dpr, 0, 0)
    stride = width > 421 ? 17 : 15
    pen.font = stride - 3 + 'px ui-monospace,monospace'
    pen.fillStyle = getComputedStyle(canvas).color
    draw()
  })
  const observer = new IntersectionObserver((entries) => {
    visible = !!entries.at(-1)?.isIntersecting
    sync()
  })
  size.observe(canvas)
  observer.observe(canvas)
  motion.addEventListener('pause', sync)
  motion.addEventListener('change', sync)
  motion.signal.addEventListener('abort', () => {
    size.disconnect()
    observer.disconnect()
    cancelAnimationFrame(frame)
  })
  card.onpointermove = (e) => {
    if (e.pointerType === 'mouse') point = e
  }
  card.onpointerleave = () => {
    point = undefined
  }
}
