import { contours, density, type Contour } from './contours'

const ink: [number, string][] = [
  [0, '#737b84'],
  [0.049, '#464d56'],
  [0.084, '#969ca2'],
  [0.145, '#fcfdff'],
  [0.185, '#a9b3c0'],
  [0.249, '#4c555f'],
  [0.313, '#8a98a8'],
  [0.4, '#202931'],
  [0.52, '#20272c'],
  [0.65, '#55606c'],
  [0.712, '#adb8c6'],
  [0.751, '#5d6871'],
  [0.807, '#a6b8c3'],
  [0.85, '#f8fdff'],
  [0.879, '#929da5'],
  [0.913, '#424c53'],
  [0.977, '#a7b0b7'],
  [1, '#525e64'],
]
export interface Bend {
  x: number
  y: number
  tilt: number
  heat: number
}

function nextTask() {
  const scheduling = (
    globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } }
  ).scheduler
  return scheduling?.yield?.() ?? new Promise<void>((resolve) => setTimeout(resolve, 0))
}

export async function terrain(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  accent: string,
  signal: AbortSignal,
) {
  const { lines: rows, step, columns } = contours(width, height)
  const lines: (Contour & { path: Path2D; edge: number })[] = []
  let deadline = performance.now() + 5
  for (const row of rows) {
    const path = new Path2D()
    let connected = false
    for (let i = 0; i <= columns; i++) {
      const y = row.points[i]!
      if (y < 0) {
        connected = false
        continue
      }
      if (connected) path.lineTo(i * step, y)
      else {
        path.moveTo(i * step, y)
        connected = true
      }
    }
    lines.push({ ...row, path, edge: 0 })
    if (performance.now() >= deadline) {
      await nextTask()
      if (signal.aborted) return
      deadline = performance.now() + 5
    }
  }
  lines.reverse()
  const ratio = density(width, devicePixelRatio)
  const { canvas } = context
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  const sx = canvas.width / width,
    sy = canvas.height / height
  context.setTransform(sx, 0, 0, sy, 0, 0)
  context.lineJoin = 'round'
  context.lineCap = 'round'
  const gradient = context.createLinearGradient(0, 0, width, 0)
  for (const [at, color] of ink) gradient.addColorStop(at, color)
  const fullRadius = Math.min(178, Math.max(112, width * 0.116))
  let radius = fullRadius
  let constrained = false
  const strip = Math.ceil(canvas.width / 8)
  let settled = 0
  function stroke(from: number, to: number, bend?: Bend, progress = 1) {
    let slowest = columns
    for (const row of lines) {
      const { phase, points } = row
      const t = Math.min(1, Math.max(0, (progress - row.delay) / 0.67))
      const end = progress === 1 ? to : Math.round(columns * (1 - (1 - t) ** 2.8))
      const start = progress === 1 ? from : row.edge
      slowest = Math.min(slowest, end)
      if (start >= end) continue
      if (progress !== 1) row.edge = end
      context.strokeStyle = row.ridge ? accent : gradient
      context.lineWidth = row.weight
      context.globalAlpha = row.opacity
      if (progress === 1 && !bend && from === 0 && to === columns) {
        context.stroke(row.path)
        continue
      }
      context.beginPath()
      let connected = false
      for (let i = start; i <= end; i++) {
        let x = i * step,
          y = points[i]!
        if (y < 0) {
          connected = false
          continue
        }
        if (bend) {
          const dx = x - bend.x,
            dy = y - bend.y
          const distance = (dx * dx + dy * dy) / (radius * radius)
          if (distance < 1) {
            const force = (1 - distance) ** 2 * bend.heat * 0.68
            const angle = force * (1.04 + bend.tilt * 0.31 + 0.16 * Math.sin(phase))
            const c = Math.cos(angle),
              s = Math.sin(angle)
            x += dx * (c - 1) - dy * s + force * (bend.tilt * 26 + 6 * Math.sin(0.076 * dy + phase))
            y += dy * (c - 1) + dx * s + force * (-39 + 9 * Math.sin(0.06 * dx + phase * 0.42))
          }
        }
        if (connected) context.lineTo(x, y)
        else {
          context.moveTo(x, y)
          connected = true
        }
      }
      context.stroke()
    }
    context.globalAlpha = 1
    return slowest
  }
  let previous: { x: number; y: number } | undefined
  function patch(x: number, y: number, radius: number, bend?: Bend) {
    // Snap the clip to device pixels so repeated strokes never build a seam.
    const left = Math.floor((Math.min(x, bend?.x ?? x) - radius - 6) * sx) / sx,
      top = Math.floor((Math.min(y, bend?.y ?? y) - radius - 6) * sy) / sy
    const w = Math.ceil((2 * radius + 14 + Math.abs(x - (bend?.x ?? x))) * sx) / sx,
      h = Math.ceil((2 * radius + 14 + Math.abs(y - (bend?.y ?? y))) * sy) / sy
    redraw(left, top, w, h, bend)
  }
  function redraw(left: number, top: number, w: number, h: number, bend?: Bend) {
    context.save()
    context.beginPath()
    context.rect(left, top, w, h)
    context.clip()
    context.clearRect(left, top, w, h)
    stroke(
      Math.max(0, Math.floor(left / step) - 2),
      Math.min(columns, Math.ceil((left + w) / step) + 2),
      bend,
    )
    context.restore()
  }
  function reveal(progress: number) {
    const slowest = stroke(0, columns, undefined, progress)
    // Remove overlapping line caps one device-aligned strip at a time behind the slowest contour.
    const edge = Math.floor((slowest * step - 2) * sx)
    if (edge >= settled + strip) {
      redraw(settled / sx, 0, strip / sx, height)
      settled += strip
    }
  }
  function finish() {
    redraw(settled / sx, 0, (canvas.width - settled) / sx, height)
    settled = 0
    for (const row of lines) row.edge = 0
    previous = undefined
  }
  function deform(bend?: Bend, slow = false) {
    // Keep the native pixel density. Bound the affected area on slow HiDPI frames.
    if (previous && slow && ratio > 1) constrained = true
    const priorRadius = radius
    if (constrained) radius = Math.max(fullRadius / ratio, radius * 0.86)
    const from = previous ?? bend
    if (from) patch(from.x, from.y, priorRadius, bend)
    if (!bend) {
      radius = fullRadius
      constrained = false
    }
    previous = bend ? { x: bend.x, y: bend.y } : undefined
  }
  return { finish, deform, reveal }
}
