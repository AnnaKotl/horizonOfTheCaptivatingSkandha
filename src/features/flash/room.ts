import { sheet, context, pixels, W, smooth, mix } from './pixels'
const { sin, cos, round, max, min, abs, sqrt, pow } = Math
type Point = [number, number]
type Projection = (u: number, v: number) => Point
export function room(ctx: CanvasRenderingContext2D) {
  const surface = sheet()
  const { rect, dot, line, oval, rnd, poly } = pixels(context(surface), 57)
  const ink = '#040616',
    shadow = '#121936'
  function ledge() {
    rect(0, 219, 420, 45, ink)
    rect(0, 219, 420, 5, '#313973')
    rect(0, 219, 420, 1, '#a099bb')
    for (let i = 0; i < 310; i++)
      dot(rnd() * 420, 219 + rnd() * 9, rnd() < 0.54 ? '#88759836' : '#0503156d', 1 + rnd() * 27)
    for (let i = 0; i < 140; i++) dot(rnd() * 420, 229 + rnd() * 12, '#43447228', 1 + rnd() * 19)
  }
  function books(x: number, y: number) {
    const gold = '#e9bb77'
    oval(x + 28, y, 39, 2, '#060513')
    function bound(offset: number, w: number, h: number, cover: string, edge: string) {
      const l = x + offset
      rect(l, y - h, w, h, ink)
      rect(l + 1, y - h, w - 2, h - 1, cover)
      dot(l + 2, y - h, edge, w - 4)
      dot(l + 2, y - 2, '#0e0f2780', w - 4)
      for (const a of [5, 7, w - 9, w - 7]) rect(l + a, y - h + 1, 1, h - 3, gold)
      const mid = l + w / 2,
        base = y - h / 2 - 1
      dot(mid - 9, base, gold, 5)
      dot(mid + 4, base, gold, 5)
      for (let i = -2; i <= 2; i++) dot(mid - 2 + abs(i), base + i, gold, 5 - abs(i) * 2)
      y -= h
    }
    function pages(offset: number, w: number, h: number, cover: string) {
      const l = x + offset
      rect(l, y - h, w, h, cover)
      rect(l + 2, y - h + 1, w - 4, h - 3, '#c79a83')
      rect(l + 2, y - h + 1, 7, h - 3, '#856679')
      dot(l, y - h, '#f3c188', w)
      for (let j = 0; j < 2; j++) dot(l + 5 + j * 9, y - h + 3 + j * 2, '#925e63a8', w - 14 - j * 7)
      y -= h
    }
    bound(-2, 65, 10, '#343565', '#9392ca')
    pages(3, 61, 8, '#4b2843')
    rect(x + 45, y + 5, 3, 14, '#ee784e')
    bound(0, 58, 9, '#763547', '#d78468')
    pages(5, 55, 7, '#35233b')
  }
  function frame() {
    ledge()
    for (const side of [0, 1]) {
      const x = side ? 403 : 0
      rect(x, 0, 17, 221, ink)
      rect(side ? 402 : 16, 0, 2, 219, shadow)
      rect(side ? 398 : 20, 0, 2, 219, '#050921')
      rect(side ? 397 : 22, 0, 1, 219, '#424888')
    }
    rect(0, 0, 420, 6, ink)
    rect(15, 6, 390, 2, shadow)
    for (let j = 0; j < 600; j++) dot(rnd() * W, 219 + rnd() * 4, '#27204b35', rnd() * 4)

    books(356, 227)
  }
  function mac() {
    oval(70, 226, 47, 3, '#070717')
    const hinge = (u: number): Point => [26 + 67 * u, 219 - 2 * u]
    const screen: Projection = (u, v) => [
      mix(36 + 69 * u, hinge(u)[0], v),
      mix(193 - 2 * u, hinge(u)[1], v),
    ]
    const deck: Projection = (u, v) => [hinge(u)[0] + v * (15 + 4 * u), hinge(u)[1] + v * (8 - u)]
    function plane(project: Projection, x: number, y: number, w: number, h: number, col: string) {
      poly([project(x, y), project(x + w, y), project(x + w, y + h), project(x, y + h)].flat(), col)
    }
    plane(deck, 0, 0, 1, 1, '#60627e')
    plane(deck, 0.05, 0.07, 0.9, 0.54, '#242338')
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 14; i++) {
        line(
          ...deck(0.07 + i * 0.062, 0.15 + j * 0.23),
          ...deck(0.101 + i * 0.062, 0.15 + j * 0.23),
          '#555371',
        )
      }
    plane(deck, 0.355, 0.685, 0.3, 0.24, '#88839a')
    line(26, 219, 41, 227, '#3c4057', 2)
    line(41, 227, 112, 224, '#4a4b62', 2)
    line(41, 226, 112, 223, '#aca4b2')
    line(71, 225, 82, 224, '#353749')
    plane(screen, 0, 0, 1, 1, '#09091a')
    plane(screen, 0.034, 0.089, 0.93, 0.82, '#141930')

    line(25, 219, 35, 193, '#585c79', 2)
    line(36, 193, 105, 191, '#8c8699')
    line(37, 194, 104, 192, '#404464')
    line(105, 192, 94, 217, '#363449')
    line(27, 219, 93, 217, '#25263d')
  }

  frame()
  mac()
  return actors(ctx, surface)
}
function actors(ctx: CanvasRenderingContext2D, surface: HTMLCanvasElement) {
  const { rect, dot, line, oval, halo, poly } = pixels(ctx)
  function tea(x: number, y: number, t: number) {
    halo(x, y - 8, 31, '#ff9a522e')
    oval(x, y, 17, 2, '#100d23')
    oval(x + 12, y - 10, 6, 6, '#e9ac7f')
    oval(x + 12, y - 10, 4, 4, '#281635')
    rect(x - 10, y - 16, 22, 11, '#4d2643')
    oval(x + 1, y - 5, 10, 5, '#4d2643')
    rect(x - 9, y - 16, 2, 11, '#f49669')
    rect(x - 7, y - 15, 2, 11, '#b05854')
    rect(x - 4, y - 13, 1, 9, '#964355')
    dot(x - 10, y - 16, '#ffdc94', 22)
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 30; j++) {
        const a = t * 2.2 - j * 0.27 + k * 2,
          dx = sin(a) * (1 + j * 0.115) + sin(j * 0.16) * 2
        ctx.globalAlpha = (1 - j / 31) * (0.44 + 0.18 * cos(a))
        dot(x + k * 5 - 3 + dx, y - 19 - j, '#ffefd4', 2)
      }
    ctx.globalAlpha = 1
  }

  function cat(t: number, lift: number) {
    const x = 210,
      y = 136 + round(sin(t * 1.58) * 0.62)
    const dark = '#202331',
      shadow = '#292d3b',
      fur = '#373c49',
      lit = '#474d5c',
      silver = '#828b9c'
    oval(x, 221, 31, 4, '#070914')
    let a = x + 5,
      b = 216
    const points: [number, number, number, number][] = []
    for (let i = 0; i < 86; i++) {
      const f = i / 85,
        tip = smooth((f - 0.62) / 0.38)
      const angle =
        0.29 * cos(f * 4.7) +
        tip * 2.23 -
        lift * (1.27 * smooth(f * 1.75) + tip * 1.67) +
        0.26 * sin(t * 1.44 - f * 2) * f * f
      a += cos(angle)
      b += sin(angle)
      points.push([a, b, angle, 5.2 - 2.85 * f])
    }
    for (const [u, v, , w] of points) oval(u, v, w, w, dark)
    for (const [u, v, angle, w] of points) {
      const dx = sin(angle),
        dy = -cos(angle)
      oval(u + dx, v + dy, w - 0.8, w - 0.8, fur)
      dot(u + dx * (w - 0.4), v + dy * (w - 0.4), lit, 2)
    }
    for (let h = y + 8; h <= 222; h++) {
      const top = smooth((h - y - 11) / 21),
        waist = smooth((h - 166) / 17),
        hips = smooth((h - 178) / 28)
      const w = round(10.7 + 4.7 * top - 1.1 * waist + 7.2 * hips - 9 * smooth((h - 211) / 12))
      const l = x - w,
        r = x + w
      dot(l, h, dark, w * 2 + 1)
      dot(l + 2, h, shadow, w * 2 - 3)
      dot(x - w * 0.45 + sin(h * 0.11), h, fur, w * 1.42)
      dot(r - w * 0.24, h, lit, w * 0.24)
      dot(r, h, h > 189 ? '#697284' : '#797e8b')
      if (h < 178) dot(l, h, '#525c77')
      if (h > 193) {
        const v = sqrt(1 - ((h - 208) / 15) ** 2)
        for (const d of [-1, 1]) {
          const outer = x + d * (12 + round(11 * v))
          const inner = x + d * (11 + round(2 * v))
          dot(min(inner, outer), h, d > 0 ? fur : shadow, abs(outer - inner) + 1)
          if (d > 0) dot(outer - 2, h, lit, 3)
          dot(outer, h, d > 0 ? '#737987' : '#42495e')
        }
      }
    }
    const flick = sin(t * 15) * pow(max(0, cos(t * 1.04 - 2.3)), 19)
    for (const d of [-1, 1]) {
      const u = x + d * (16 + (d < 0 ? flick * 5 : 0)),
        v = y - 24 + (d < 0 ? flick * 6 : 0)
      poly([x + d * 4, y - 9, u, v, x + d * 15, y + 3, x, y + 2], d < 0 ? shadow : fur)
      poly([x + d * 10, y - 7, u - d, v + 3, x + d * 14, y - 1], '#49414f')
      line(x + d * 5, y - 10, u, v, d > 0 ? silver : '#647088')
      line(u, v, x + d * 16, y - 1, d > 0 ? '#a09ca0' : '#50576c')
      line(u - d, v + 4, x + d * 14, y - 5, lit)
    }
    for (let j = -13; j <= 14; j++) {
      const w = round(17.35 * sqrt(1 - ((j - 0.7) / 14.6) ** 2))
      const h = y + j
      dot(x - w, h, shadow, w * 2 + 1)
      dot(x - w * 0.6, h, fur, w * 1.57)
      dot(x + w * 0.65, h, lit, w * 0.35)
      dot(x + w, h, silver)
      if (j < -10) dot(x - w, h, '#747b89', w * 2)
      if (j > 5) dot(x - w, h, '#60667a')
    }
    for (const d of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        line(x + d * 14, y + 5 + j * 2, x + d * (25 - j), y + 3 + j * 4, '#d4d7df77')
    }
    for (let i = -12; i <= 12; i++) {
      const h = y + 14 - i * i * 0.014
      rect(x + i, h, 1, 4, '#0a1537')
      dot(x + i, h + 3, '#1f305e')
    }
    rect(x + 6, y + 13, 3, 3, '#ad8060')
    dot(x + 6, y + 13, '#e8bc89', 3)
  }

  return (time: number, lift: number) => {
    ctx.drawImage(surface, 0, 0)
    tea(331, 224, time)
    cat(time, lift)
  }
}
