import { mix, noise, smooth } from './pixels.ts'

export function panorama() {
  const weights = [1, 0, 0]
  let from = weights.slice(),
    start = -2,
    duration = 1,
    next = 3,
    stamp = -20,
    tone = 0
  function blend(t: number) {
    const progress = smooth((t - start) / duration)
    for (let i = 0; i < 3; i++) weights[i] = mix(from[i]!, +(tone === i), progress)
  }
  function advance(t: number, manual: boolean) {
    blend(t)
    from = weights.slice()
    tone = (tone + 1) % 3
    start = t
    next = t + 3
    duration = manual ? 0.65 : 1.05
  }
  function freeze(t: number) {
    start = t - 2
    next = t + 3
    stamp = -20
    blend(t)
  }
  return {
    freeze,
    select(t: number, reduced: boolean) {
      if (!reduced && t - stamp < 0.38) return false
      advance(t, true)
      stamp = t
      if (reduced) freeze(t)
      return true
    },
    read(t: number) {
      while (t >= next) advance(next, false)
      blend(t)
      return { tone, weights, age: t - stamp }
    },
  }
}
export function typing(rows: string[]) {
  let duration = 0
  const timeline = rows.map((row, index) => {
    const start = duration,
      indent = row.length - row.trimStart().length
    const keys = []
    for (let i = indent; i < row.length; i++) {
      duration += 0.043 + 0.025 * noise(index, i) + (row[i] === ' ' ? 0.015 : 0)
      keys.push(duration)
    }
    duration += row.length ? 0.32 : 0.16
    return { index, start, end: duration, keys, indent }
  })
  return {
    duration,
    read(time: number, still: boolean) {
      const tick = (time + timeline[2]!.start + 0.65) % duration
      const { index, start, end, keys, indent } = timeline.find((item) => item.end > tick)!
      let count = indent
      for (const k of keys) {
        if (k > tick) break
        count++
      }
      const progress = smooth((tick - start) / Math.min(0.21, end - start))
      const blink = still || tick < end - 0.25 || Math.sin(time * 10) > 0
      return { index, count, progress, blink }
    },
  }
}
