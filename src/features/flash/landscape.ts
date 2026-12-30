import { W, H, context, sheet, pixels, field, noise, mix, cap } from './pixels'
const { sin, cos, PI, round, sqrt, min } = Math
type Point = [number, number]
const midnight = {
  sky: ['#060b25', '#112764', '#325cc0', '#768ce0', '#ffa581'],
  glow: '#f7a578',
  light: '#ffcd9d',
  sun: '#ffefd0',
  ridges: ['#6c73ac', '#374e98', '#203677', '#11245a', '#0b1640', '#070d25'],
  snow: ['#ffd6b8', '#e1b6cd', '#8ca3ef', '#526cc8'],
  water: ['#c6889d', '#5265bc', '#253776', '#0d1b49'],
  sea: '#ffb890',
}
const flame = {
  sky: ['#160f36', '#4b357c', '#c05680', '#ff905a', '#ffdd92'],
  glow: '#ff9e53',
  light: '#ffe590',
  sun: '#fff0ae',
  ridges: ['#cc6b7b', '#904478', '#5c3367', '#32245a', '#19183f', '#110d29'],
  snow: ['#fff0bc', '#ffb07d', '#e66a7b', '#8a527b'],
  water: ['#ffc573', '#d9576b', '#6d3270', '#23184a'],
  sea: '#ffdd8e',
}
const grove = {
  sky: ['#13264f', '#31689c', '#81c6c4', '#ffdaac', '#ffdb92'],
  glow: '#ffb674',
  light: '#ffe3a3',
  sun: '#fff7d2',
  ridges: ['#ab9c9a', '#58778d', '#38656e', '#245956', '#103f40', '#0b2930'],
  snow: ['#fff4db', '#fbd49c', '#aecdd2', '#447779'],
  water: ['#f6d795', '#5cb0a7', '#1c6765', '#133944'],
  sea: '#ffebad',
}
const ink = '#040616'
const levels: Point[][] = [
  [
    [0, 93],
    [55, 86],
    [120, 125],
    [171, 96],
    [205, 121],
    [231, 115],
    [269, 126],
    [301, 102],
    [330, 125],
    [389, 74],
    [420, 88],
  ],
  [
    [0, 113],
    [43, 87],
    [84, 108],
    [123, 84],
    [140, 99],
    [151, 98],
    [175, 119],
    [206, 124],
    [221, 136],
    [251, 130],
    [273, 114],
    [288, 116],
    [324, 84],
    [349, 103],
    [387, 74],
    [420, 100],
  ],
  [
    [0, 80],
    [32, 98],
    [55, 118],
    [92, 122],
    [117, 111],
    [142, 128],
    [159, 129],
    [195, 144],
    [220, 147],
    [268, 134],
    [293, 140],
    [339, 108],
    [361, 113],
    [398, 77],
    [420, 63],
  ],
  [
    [0, 97],
    [38, 110],
    [90, 133],
    [146, 143],
    [164, 144],
    [192, 154],
    [227, 158],
    [290, 148],
    [329, 133],
    [348, 135],
    [420, 86],
  ],
  [
    [0, 112],
    [27, 121],
    [85, 140],
    [123, 153],
    [161, 158],
    [165, 161],
    [193, 168],
    [262, 168],
    [302, 153],
    [356, 138],
    [388, 111],
    [420, 103],
  ],
]

export const palette = [midnight, flame, grove]
type Palette = typeof midnight
function* landscape(p: Palette) {
  const c = sheet(),
    ctx = context(c, true),
    cx = 249,
    cy = 76
  const { rect, dot, grad, rnd, star, halo, line } = pixels(ctx, 2743)
  function grain(amount: number) {
    const pic = ctx.getImageData(0, 0, W, H),
      d = pic.data
    for (let i = 0; i < d.length; i += 4) {
      const v = (rnd() - 0.5) * amount * cap(d[i + 2]! / 64)
      for (let j = 0; j < 3; j++) d[i + j] = round((d[i + j]! + v) / 3) * 3
    }
    ctx.putImageData(pic, 0, 0)
  }
  function pine(x: number, y: number, h: number, c: string, lit: string | undefined = undefined) {
    rect(x, y - h, 1, h, c)
    for (let j = 1; j < h * 0.92; j++) {
      const w = (0.13 + 0.11 * rnd()) * j * (0.68 + 0.38 * sin(j * 1.1))
      for (const dir of [-1, 1]) {
        const len = w * (0.5 + rnd())
        line(x, y - h + j, x + dir * len, y - h + j + len * 0.66, c)
        if (lit && rnd() < 0.38) dot(x - len, y - h + j + len * 0.66, lit)
      }
    }
  }
  function ridge(points: Point[], n: number, p: Palette, center: number) {
    let k = 0
    for (let x = 0; x < W; x++) {
      if (x >= points[k + 1]![0] && k < points.length - 2) k++
      const [a, b] = points[k]!,
        [u, v] = points[k + 1]!
      let y = mix(b, v, (x - a) / (u - a))
      const cliff = (v - b) * (x > center ? 1 : -1) < 0
      const jag = field(x * 0.2, n * 19) * 4 + field(x * 0.051, n + 17) * 6 + noise(x, n) * 2
      y = round(y + jag - 6)
      rect(x, y, 1, 174 - y, p.ridges[n]!)
      if (n < 3) {
        for (let j = 0; j < min(174 - y, n === 1 ? 37 : 23); j++) {
          const drift = x + j * (x < center ? 0.78 : -0.78)
          const frost =
            field(drift * 0.112, (y + j) * 0.07) * 0.6 +
            field(drift * 0.47, (y + j) * 0.12) * 0.45 +
            rnd() * 0.18
          const str = n === 1 ? 1 : n === 0 ? 0.56 : 0.34
          if (frost * str + (cliff ? 0.24 : 0) - j * 0.026 > 0.52) {
            dot(x, y + j, p.snow[cliff ? (j < 3 ? 0 : 1) : 2]! + (n === 1 ? 'dd' : '77'))
          } else if (n === 1 && frost > 0.66) dot(x, y + j, p.ridges[2]! + 'ad')
        }
      } else if (x % 2 === 0) pine(x, y + 1, 2 + rnd() * (n === 4 ? 9 : 5), p.ridges[n]!)
    }
  }
  function planet(x: number, y: number, r: number, p: Palette, orbit: boolean) {
    halo(x, y, r * 2.8, p.glow + '64')
    halo(x, y, r * 1.38, p.light + '53')
    function ring(front: boolean) {
      for (let i = 0; i < 2100; i++) {
        const a = (i / 2100 + (front ? 0 : 1)) * PI,
          rr = (1.54 + rnd() * 0.49) * r
        if (rr > r * 1.82 && rr < r * 1.88) continue
        const dx = cos(a) * rr,
          dy = sin(a) * rr * 0.137
        dot(
          x + dx * cos(-0.3) - dy * sin(-0.3),
          y + dx * sin(-0.3) + dy * cos(-0.3),
          p.sun + (rnd() > 0.5 ? '68' : '37'),
        )
      }
    }
    if (orbit) ring(false)
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const d = sqrt(i * i + j * j) / r
        if (d > 1) continue
        const f = field(i / 9 + 70, j / 4 + 30) + field(i / 5, j / 2) * 0.3
        const h = (j + i * 0.35) / r
        const col = h > 0.58 || (h > 0.12 && f > 0.85) ? p.light : p.sun
        if (h > 0.76 && j % 3 === 0) continue
        dot(x + i, y + j, col)
        if (f > 0.93) dot(x + i, y + j, p.glow + '48')
      }
    if (orbit) ring(true)
  }

  grad(0, 166, p.sky)
  halo(cx, 115, 135, p.glow + '6d')
  for (let i = 0; i < 1640; i++) {
    const x = rnd() * W,
      y = rnd() * 119
    if (y < 98 * rnd() + 18) dot(x, y, rnd() < 0.1 ? '#f4f1ffcc' : '#becdff59')
  }
  for (let i = 0; i < 15; i++) star(rnd() * W, rnd() * 84, '#fcf0c79a', rnd() < 0.8 ? 1 : 2)
  for (let i = 0; i < 38; i++) {
    const x = rnd() * W,
      y = 55 + rnd() * 66
    for (let j = 0; j < 36; j++)
      dot(x + (rnd() - 0.5) * 69, y + sin(j / 5) * rnd() * 4, p.light + '19', rnd() * 18 + 1)
  }
  planet(cx, cy, 32, p, true)
  for (let i = 0; i < 60; i++)
    dot(cx + (rnd() - 0.5) * 134, cy + 16 + rnd() * 15, p.glow + '4a', 6 + rnd() * 20)
  yield
  for (const [n, arr] of levels.entries()) {
    ridge(arr, n, p, cx)
    yield
  }
  const water = 164
  grad(water, H - water, p.water)
  const view = sheet()
  context(view).drawImage(c, 0, 0)
  for (let y = water; y < 232; y++) {
    const a = y - water
    ctx.globalAlpha = 0.46 - a * 0.003
    ctx.drawImage(view, 0, water - 1 - a, W, 1, round((rnd() - 0.5) * (2 + a * 0.25)), y, W, 1)
    ctx.globalAlpha = 1
    for (let j = 0; j < 43; j++) {
      const x = rnd() * W,
        w = 1 + (1 + a * 0.08) * rnd() * 3
      dot(x, y, rnd() < 0.55 ? '#08073230' : '#c7d8ff38', w)
    }
    for (let j = 0; j < 15; j++) {
      const x = cx + (rnd() + rnd() - 1) * (21 + a * 0.92)
      dot(x, y, p.sea + (rnd() < 0.42 ? 'bb' : '60'), 1 + rnd() * (4 + a * 0.13))
    }
  }
  for (let j = 0; j < 82; j++) {
    const x = 289 + rnd() * 77,
      y = 162 - rnd() * 5 - (x - 289) * 0.14
    dot(x, y, '#ffb77d', 1 + rnd() * 2)
    if (j % 5 === 0) halo(x, y, 5, '#ff9c4566')
    if (j % 3 === 0) line(x, 168, x, 171 + rnd() * 7, '#ffbb843d')
  }
  for (const side of [-1, 1]) {
    yield
    for (let j = 0; j < 110; j++) {
      const x = side === -1 ? j : W - j,
        y = 189 - j * 0.16 + sin(j * 0.13) * 1.1
      rect(x, y, 1, 20 - j * 0.16, p.ridges[5]!)
      if (rnd() < 0.7) pine(x, y + 3, 3 + (1 - j / 110) * (rnd() ** 2 * 39 + 3), p.ridges[5]!)
      if (j % 2 === 1) dot(x, y + 5 + rnd() * (27 - j * 0.2), p.ridges[5]! + 'c0', 1 + rnd() * 6)
    }
  }
  for (const side of [1, -1])
    for (let j = 0; j < 84; j++) {
      const x = side === 1 ? j : 419 - j
      const y = 193 + j * 0.29 + rnd() * 5
      rect(x, y, 1, 76, ink)
      if (j % 4 === 0) pine(x, y + 3, (1 - j / 90) ** 1.7 * (40 + rnd() * 70) + 8, ink, '#323966')
    }
  if (p === grove) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++)
        for (let j = 0; j < 38; j++) {
          if (j % 8 === 0) yield
          const a = rnd() * (126 - k * 15),
            x = side === 1 ? a : 419 - a
          const y = 187 + k * 17 - a * 0.16
          const h = (9 + rnd() ** 2 * 95) * (1 - a / 145)
          const tint = ['#24604b', '#114836', '#0c292a'][k]!
          pine(x, y, h, tint, ['#85ac65', '#659355', '#346448'][k]!)
          rect(x, y - 2, 1, 4, tint)
        }
      for (let i = 0; i < 580; i++) {
        const a = rnd() * 118,
          x = side === 1 ? a : 419 - a,
          y = 213 + a * 0.1 - rnd() * 16
        line(x, y + 8, x + rnd() * 6 - 3, y, rnd() < 0.6 ? '#16503e' : '#39774a')
        if (rnd() < 0.07) dot(x, y, p.light, 2)
      }
    }
  }
  yield
  grain(15)
  return c
}

export async function backgrounds(signal: AbortSignal) {
  const scenes: HTMLCanvasElement[] = []
  for (const color of palette) {
    const steps = landscape(color)
    let start = performance.now()
    while (true) {
      signal.throwIfAborted()
      const step = steps.next()
      if (step.done) {
        scenes.push(step.value)
        break
      }
      if (performance.now() - start >= 5) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        start = performance.now()
      }
    }
  }
  return scenes
}
