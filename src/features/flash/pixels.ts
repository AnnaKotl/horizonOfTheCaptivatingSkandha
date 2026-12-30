export const W = 420,
  H = 264
const { min, max, round, abs, floor, sqrt } = Math
export const cap = (n: number, a = 0, b = 1) => max(a, min(b, n)),
  smooth = (x: number) => ((x = cap(x)), x * x * (3 - 2 * x))
export const mix = (a: number, b: number, u: number) => a + (b - a) * u
export function context(canvas: HTMLCanvasElement, read = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently: read })
  if (!ctx) throw Error('Canvas unavailable')
  ctx.imageSmoothingEnabled = false
  return ctx
}
export function sheet() {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  return c
}
type Paint = string | CanvasGradient
export function noise(x: number, y: number) {
  let v = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)) | 0
  v = Math.imul(v ^ (v >>> 16), 2246822507)
  v = Math.imul(v ^ (v >>> 13), 3266489909)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}
export function field(x: number, y: number) {
  const i = floor(x),
    j = floor(y),
    a = smooth(x - i),
    b = smooth(y - j)
  return mix(mix(noise(i, j), noise(i + 1, j), a), mix(noise(i, j + 1), noise(i + 1, j + 1), a), b)
}
export function pixels(ctx: CanvasRenderingContext2D, seed = 578) {
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function rect(x: number, y: number, w: number, h: number, col: Paint) {
    ctx.fillStyle = col
    ctx.fillRect(round(x), round(y), round(w), round(h))
  }
  function dot(x: number, y: number, c: string, w = 1) {
    rect(x, y, w, 1, c)
  }
  function oval(x: number, y: number, a: number, b: number, col: Paint) {
    for (let j = -floor(b); j <= b; j++) {
      const i = round(a * sqrt(1 - (j * j) / b / b))
      rect(x - i, y + j, 2 * i + 1, 1, col)
    }
  }
  function line(x: number, y: number, u: number, v: number, c: string, w = 1) {
    const n = max(1, Math.ceil(max(abs(u - x), abs(v - y))))
    ctx.fillStyle = c
    for (let i = 0; i <= n; i++)
      ctx.fillRect(round(mix(x, u, i / n)), round(mix(y, v, i / n)), w, w)
  }
  function poly(p: number[], c: string) {
    ctx.beginPath()
    ctx.moveTo(p[0]!, p[1]!)
    for (let j = 2; j < p.length; j += 2) ctx.lineTo(p[j]!, p[j + 1]!)
    ctx.closePath()
    ctx.fillStyle = c
    ctx.fill()
  }
  function halo(x: number, y: number, r: number, c: string) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, c)
    g.addColorStop(1, c.slice(0, 7) + '00')
    rect(x - r, y - r, r * 2, r * 2, g)
  }
  function grad(y: number, h: number, colors: string[]) {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    rect(0, y, W, h, g)
  }
  function star(x: number, y: number, c: string, n: number) {
    rect(x - n, y, 1 + n * 2, 1, c)
    rect(x, y - n - 1, 1, 3 + n * 2, c)
  }
  return { rect, dot, oval, line, poly, halo, grad, star, rnd }
}
