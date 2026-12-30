import { cap, context, mix, sheet, smooth } from './pixels'
import { palette } from './landscape'
import { room } from './room'
import { sky } from './sky'
import { panorama } from './timeline'

const { round, sin, sqrt } = Math
const symbols = '01{}[]#*<>+;'
export interface Point {
  x: number
  y: number
}
const onCat = ({ x, y }: Point) =>
  Math.hypot((x - 210) / 23, (y - 165) / 60) < 1 || (x > 219 && x < 297 && y > 207 && y < 245)

function ripple(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, strength: number) {
  const left = round(x) - 58,
    top = round(y) - 50
  // Sample from an unmodified patch so neighboring strips never feed back into the wave.
  const patch = ctx.getImageData(left, top, 116, 101)
  const source = new Uint32Array(patch.data.buffer)
  const dest = source.slice()
  for (let i = -50; i <= 50; i++) {
    const width = round(sqrt(2500 - i * i))
    const wave = 5.5 * strength * sin(i * 0.35 - t * 5.7)
    const row = (i + 50) * 116 + 58
    for (let j = -width; j < width; j += 5) {
      const span = Math.min(5, width - j)
      const r = Math.hypot(j + span / 2, i) / 50
      const d = round((wave + 1.45 * strength * sin(r * 15 - t * 6)) * smooth((1 - r) * 1.8))
      if (!d) continue
      for (let k = row + j; k < row + j + span; k++) if (source[k - d]) dest[k] = source[k - d]!
    }
  }
  source.set(dest)
  ctx.putImageData(patch, left, top)
}

export function render(screen: HTMLCanvasElement, scenes: HTMLCanvasElement[]) {
  const out = context(screen),
    buffer = context(sheet(), true),
    layer = context(sheet(), true)
  const background = sky(layer, scenes),
    foreground = room(out)
  const pulse = sky(buffer, scenes).pulse
  const cycle = panorama()
  let lift = 0,
    local = 0
  const cursor = { x: 210, y: 132 }
  let origin = cursor
  let trail: (Point & { born: number })[] = []
  return {
    select(t: number, p: Point, reduced: boolean) {
      if (cycle.select(t, reduced)) origin = p
    },
    paint(t: number, point: Point | undefined, still: boolean) {
      if (still) {
        cycle.freeze(t)
        lift = local = 0
        trail = []
      }
      const { tone, weights, age } = cycle.read(t)
      const color = palette[tone]!.sun
      let total = 0
      for (const [i, weight] of weights.entries()) {
        if (weight <= 0) continue
        background.draw(i, t)
        total += weight
        buffer.globalAlpha = cap(weight / total)
        buffer.drawImage(layer.canvas, 0, 0)
      }
      buffer.globalAlpha = 1
      if (age < 1.65) pulse(age, origin.x, origin.y, color)
      if (point) {
        cursor.x = mix(cursor.x, point.x, 0.33)
        cursor.y = mix(cursor.y, point.y, 0.33)
      }
      local = mix(local, point ? 1 : 0, 0.18)
      if (local > 0.04) {
        ripple(buffer, cursor.x, cursor.y, t, local)
        if (!trail.length || t - trail.at(-1)!.born > 0.035)
          trail.push({
            x: cursor.x + 46 * Math.random() - 23,
            y: cursor.y + 40 * Math.random() - 20,
            born: t,
          })
      }
      out.drawImage(buffer.canvas, 0, 0)
      if (trail.length) {
        out.font = '7px monospace'
        trail = trail.filter((a) => t - a.born < 0.68)
        out.fillStyle = color
        for (const a of trail) {
          const f = t - a.born
          out.globalAlpha = (1 - f / 0.68) * 0.83
          out.fillText(
            symbols[Math.floor(a.born * 102) % symbols.length]!,
            round(a.x),
            round(a.y - f * 20),
          )
        }
        out.globalAlpha = 1
      }
      const attention = (point && onCat(cursor)) || (age < 1.4 && onCat(origin))
      lift = mix(lift, attention ? 1 : 0, 0.12)
      foreground(t, lift)
      return age
    },
  }
}
