type Point = readonly [number, number]
export const desktop = [
  [0.35, 0.884],
  [0.453, 0.7],
  [0.567, 0.607],
  [0.675, 0.411],
  [0.792, 0.344],
  [0.918, 0.113],
] as const
export const mobile = [
  [0.08, 0.694],
  [0.234, 0.465],
  [0.407, 0.541],
  [0.562, 0.345],
  [0.724, 0.278],
  [0.909, 0.126],
] as const

function spur(a: Point, b: Point, t: number, dy: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + dy]
}
function tangent(a: Point, b: Point, c: Point) {
  return (b[1] - a[1]) * (c[1] - b[1]) <= 0 ? 0 : (c[1] - a[1]) / (c[0] - a[0])
}

// Sample left to right, blending straight segments with monotone curves at the crests.
function contour(points: Point[], from: number, to: number, weight: number) {
  let j = 0
  return (x: number) => {
    while (j < points.length - 2 && points[j + 1]![0] < x) j++
    const a = points[j]!,
      b = points[j + 1]!,
      dx = b[0] - a[0]
    const t = Math.min(1, Math.max(0, (x - a[0]) / dx))
    const blend = x >= from && x < to ? weight : 1
    const left = tangent(points[j - 1] ?? a, a, b),
      right = tangent(a, b, points[j + 2] ?? b)
    return (
      a[1] +
      (b[1] - a[1]) * (t + blend * (t * t * (3 - 2 * t) - t)) +
      blend * dx * t * (1 - t) * ((1 - t) * left - t * right)
    )
  }
}

function ranges(small: boolean) {
  const [start, promoted, school, freelance, team, lead] = small ? mobile : desktop
  const crest: Point = small ? [0.31, 0.378] : [0.512, 0.49]
  const end: Point = small ? [0.812, 0.786] : [0.849, 0.817]
  const pharmacy: Point[] = [
    [-0.05, 0.96],
    [start[0] * 0.71, small ? 0.86 : 0.9],
    start,
    spur(start, promoted, 0.66, 0.031),
    promoted,
    spur(promoted, crest, 0.29, -0.008),
    spur(promoted, crest, 0.54, -0.025),
    spur(promoted, crest, 0.66, -0.01),
    spur(promoted, crest, 0.82, -0.015),
    crest,
    spur(crest, school, 0.27, -0.003),
    spur(crest, school, 0.44, -0.016),
    spur(crest, school, 0.76, 0.008),
    school,
    [school[0] + 0.079, school[1] + 0.052],
    [team[0] - 0.054, end[1] - 0.031],
    end,
    [1.08, 0.984],
  ]
  const ridge: Point[] = [
    school,
    spur(school, freelance, 0.45, -0.017),
    freelance,
    spur(freelance, team, 0.62, -0.009),
    team,
    spur(team, lead, 0.29, 0.042),
    spur(team, lead, 0.56, 0.038),
    spur(team, lead, 0.63, 0.057),
    spur(team, lead, 0.78, 0.016),
    spur(team, lead, 0.84, 0.029),
    lead,
    [lead[0] + 0.019, lead[1] + 0.083],
    [lead[0] + 0.029, lead[1] + 0.077],
    [lead[0] + 0.053, lead[1] + 0.154],
    [lead[0] + 0.063, lead[1] + 0.146],
    [1.03, 0.33],
  ]
  const branch: Point[] = [
    freelance,
    [freelance[0] + 0.059, freelance[1] + 0.1],
    [team[0] + 0.024, small ? 0.47 : 0.538],
    [0.91, small ? 0.429 : 0.493],
    [1.045, small ? 0.406 : 0.47],
  ]
  return {
    crest,
    end,
    start,
    school,
    lead,
    freelance,
    front: () => contour(pharmacy, promoted[0], school[0], 0.5),
    back: () => contour(ridge, team[0], 2, 0.26),
    independent: () => contour(branch, 0, 1, 1),
  }
}

const { sin, cos, exp, abs } = Math
const fold = (x: number, center: number, width: number) => exp(-abs(x - center) / width)

export function paint(canvas: HTMLCanvasElement, small: boolean) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2, 3200 / w)
  const c = canvas.getContext('2d')
  if (!c || !w || !h) return
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  c.scale(dpr, dpr)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const { crest, end, start, lead, school, freelance, front, back, independent } = ranges(small)
  const step = Math.max(small ? 1.4 : 1.85, w / 1024)
  const count = Math.ceil(w / step) + 1
  const sample = (fn: (x: number) => number) =>
    Float32Array.from({ length: count }, (_, i) => fn((i * step) / w))
  const floor = sample(front())
  const rows = small ? 42 : 73
  const bands = (top: Float32Array, near: boolean) => {
    const first = near ? 0 : Math.floor((w * school[0]) / step)
    for (let j = 1; j <= rows; j++) {
      const z = j / rows,
        wave = sin(Math.PI * z)
      const spine = (near ? crest[0] : lead[0]) + (near ? -0.078 : 0.098) * z + 0.008 * sin(z * 9)
      c.beginPath()
      for (let i = first; i < count; i++) {
        const x = (i * step) / w,
          slope = x + (near ? -0.089 : 0.153) * z + 0.016 * sin(11 * x + z * 3.7)
        const ridge = near
          ? 0.072 * fold(slope, 0.483, 0.027) +
            0.083 * fold(slope, 0.575, 0.048) +
            0.064 * fold(slope, 0.81, 0.036) +
            0.031 * fold(slope, 0.297, 0.042)
          : 0.156 * fold(slope, 0.927, 0.052) +
            0.098 * fold(slope, 0.747, 0.033) +
            0.053 * fold(slope, 0.82, 0.024)
        const lines =
          sin(slope * 66 + 1.42 * sin(20 * slope - 2 * z) + z * 3) * 0.011 +
          sin(slope * 151 + z * 7) * 0.003
        const y =
          top[i]! +
          Math.max(
            0.002,
            z * (near ? 0.55 : 0.868) +
              wave *
                (0.059 -
                  ridge +
                  lines +
                  0.023 * cos(slope * 28 - 3 * z) -
                  0.052 * fold(x, spine, 0.012 + 0.05 * z)),
          )
        if (y > 1 || (!near && y >= floor[i]! - 0.008))
          c.moveTo(i * step, h * (y > 1 ? y : floor[i]! - 0.008))
        else c.lineTo(i * step, h * y)
      }
      c.globalAlpha = (1 - z) ** 1.22 * (0.73 + 0.16 * sin(j * 0.46)) * (near ? 0.8 : 1)
      c.strokeStyle = near ? '#869aa8' : '#96acbb'
      c.lineWidth = small ? 0.62 : 0.74
      c.stroke()
    }
  }
  bands(sample(back()), false)
  bands(floor, true)
  c.globalAlpha = 1
  const stroke = (
    fn: (x: number) => number,
    a: number,
    b: number,
    color: string,
    width: number,
    dash: number[] = [],
  ) => {
    c.beginPath()
    c.setLineDash(dash)
    for (let x = a * w; x <= b * w; x += 1.45) c.lineTo(x, h * fn(x / w))
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  stroke(front(), 0, start[0], '#53636b', 0.75)
  stroke(front(), start[0], end[0], '#a9b5bd', 1.35)
  stroke(front(), end[0], 1.02, '#3c474f', 0.85)
  c.fillStyle = '#a9b5bd'
  c.beginPath()
  c.arc(end[0] * w, end[1] * h, 3.1, 0, Math.PI * 2)
  c.fill()
  stroke(independent(), freelance[0], 1.025, '#060708', 3.25)
  stroke(independent(), freelance[0], 1.025, '#416bea', 1.22, [4.4, 5.6])
  stroke(back(), school[0], 1.028, '#060708', 3.2)
  stroke(back(), school[0], 1.028, '#416bea', 1.8)
}
