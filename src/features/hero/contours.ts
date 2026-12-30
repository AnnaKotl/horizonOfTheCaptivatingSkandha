const { sin, cos, exp, abs, min, max } = Math

function peak(x: number, center: number, spread: number) {
  return exp(-(((x - center) / spread) ** 2))
}

function section(z: number, softness: number) {
  const spread = 1 - 0.14 * softness
  const rise = 1 - 0.13 * softness
  const roundness = 0.66 * softness
  const left = 0.123 + 0.065 * sin(6 * z - 2.4) + 0.009 * cos(z * 18)
  const right = 0.856 + 0.052 * cos(6 * z - 3.61) + 0.012 * sin(17 * z + 1.31)
  const a = 0.432 * exp(-((abs(z - 0.372) * 3.72) ** 1.6))
  const b = 0.456 * exp(-((abs(z - 0.323) * 3.9) ** 1.59))
  const flank = 0.232 * peak(z, 0.58, 0.35),
    far = 0.259 * peak(z, 0.6, 0.366)
  const foot = 0.142 * peak(z, 0.52, 0.38),
    near = 0.102 * peak(z, 0.63, 0.2)
  return (x: number) => {
    const k = x * 1.34 + z * 0.083
    const noise =
      0.039 * sin(k * 23 + 2.4 * sin(k * 7 + z * 10) + 0.6 * cos(k * 52 + z * 7)) +
      0.022 * cos(k * 67 + z * 24 + 2.6 * cos(k * 19 + z * 6)) +
      0.009 * sin(k * 138 + z * 80 + sin(x * 257 + z * 66)) +
      0.004 * sin(k * 302 - z * 55 + 0.83 * cos(k * 216 - z * 12))
    const field =
      a * rise * exp(-((abs(x - left) * 7.7 * spread) ** (1.27 + roundness))) +
      b * rise * exp(-((abs(x - right) * 7.4 * spread) ** (1.26 + roundness))) +
      flank * peak(x, 0.008 + 0.052 * sin(z * 9), 0.118) +
      far * peak(x, 0.985 + 0.049 * cos(z * 10), 0.128) +
      foot *
        (peak(x, 0.193 + 0.07 * sin(z * 5), 0.19) + peak(x, 0.822 + 0.082 * cos(z * 6), 0.182)) +
      near *
        (peak(x, 0.294 + 0.04 * sin(z * 10), 0.117) + peak(x, 0.72 + 0.067 * cos(z * 7), 0.106))
    return (
      0.647 +
      z * 0.36 +
      0.017 * cos(x * 23 + z * 8) -
      (field * (1 + noise * (1.02 - 0.35 * softness)) + noise * 0.041) * 0.93
    )
  }
}

export interface Contour {
  points: Float32Array
  ridge: boolean
  weight: number
  opacity: number
  phase: number
  delay: number
}

export function contours(width: number, height: number) {
  const narrow = min(1, max(0, (670 - width) / 240))
  const softness = narrow * narrow * (3 - 2 * narrow)
  const small = width <= 630
  const columns = max(1, Math.round(min(715, width * 0.72)))
  const rows = small ? 67 : 101
  const horizon = new Float32Array(columns + 1).fill(height * 2)
  function* generate(): Generator<Contour> {
    // Walk front to back so each column retains its nearest visible skyline.
    for (let j = rows; j >= 0; j--) {
      const z = j / rows,
        ridge = j === Math.round(0.55 * rows)
      const altitude = section(z, softness)
      const points = new Float32Array(columns + 1)
      let visible = false
      for (let i = 0; i <= columns; i++) {
        const y = altitude(i / columns) * height
        const front = horizon[i]!
        if (ridge || y < front - 0.05) {
          points[i] = y
          visible = true
        } else points[i] = -1
        horizon[i] = min(front, y)
      }
      if (visible)
        yield {
          points,
          ridge,
          phase: j * 0.173,
          opacity: ridge ? 0.93 : 0.75 * peak(z, 0.438, 0.334),
          weight: ridge ? (small ? 1.25 : 1.52) : small ? 0.62 : min(0.92, 0.0007 * width + 0.14),
          delay: ridge ? 0 : 0.08 + 0.24 * abs(z - 0.55) + 0.115 * (1 + sin(j * 0.151)),
        }
    }
  }
  return { lines: generate(), step: width / columns, columns }
}

export function density(width: number, ratio: number) {
  return min(1.65, ratio, 2550 / width)
}
export function strength(elapsed: number) {
  const t = min(1, max(0, (elapsed - 72) / 710))
  return 1 - t * t * (3 - 2 * t)
}
