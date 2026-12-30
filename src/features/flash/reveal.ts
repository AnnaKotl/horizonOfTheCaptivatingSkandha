import { noise, smooth } from './pixels'

export function reveal(root: HTMLElement) {
  const box = root.getBoundingClientRect()
  // Never cover a poster the visitor has already reached during loading or history restoration.
  if (box.top < innerHeight || !box.width) return
  const layer = document.createElement('canvas')
  const cols = Math.min(96, Math.max(40, Math.round(box.width / 14)))
  const rows = Math.max(1, Math.round((cols * box.height) / box.width))
  layer.width = cols
  layer.height = rows
  const ctx = layer.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(cols, rows)
  const delays = new Float32Array(cols * rows)
  const ink = [6, 7, 8, 255]
  for (let i = 0; i < delays.length; i++) {
    const x = i % cols,
      y = Math.floor(i / cols)
    delays[i] = (0.38 * y) / rows + 0.13 * Math.abs((2 * x) / cols - 1) + 0.24 * noise(x, y)
    image.data.set(ink, 4 * i)
  }
  layer.className = 'reveal'
  layer.setAttribute('aria-hidden', 'true')
  ctx.putImageData(image, 0, 0)
  root.append(layer)
  return {
    remove: () => layer.remove(),
    paint(progress: number) {
      for (let i = 0; i < delays.length; i++)
        image.data[4 * i + 3] = 255 * (1 - smooth((progress - delays[i]!) / 0.25))
      ctx.putImageData(image, 0, 0)
    },
  }
}
