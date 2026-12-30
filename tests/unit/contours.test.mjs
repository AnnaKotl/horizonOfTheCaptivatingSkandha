import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contours, density, strength } from '../../src/features/hero/contours.ts'

test('the two peaks surround a continuous accent line at both resolutions', () => {
  for (const width of [320, 630, 631, 1496, 3840]) {
    const { lines: rows, columns, step } = contours(width, 400)
    const lines = Array.from(rows)
    assert.equal(lines.length, width <= 630 ? 68 : 102)
    assert.equal(lines.filter((row) => row.ridge).length, 1)
    const ridge = lines.find((row) => row.ridge)
    assert.equal(ridge.delay, 0)
    assert.equal(ridge.points.length, columns + 1)
    assert(ridge.points.every((y) => Number.isFinite(y) && y >= 0))
    assert(Math.abs(step * columns - width) < 0.001)
    const middle = ridge.points[Math.round(columns / 2)]
    for (const x of [0.15, 0.85]) assert(ridge.points[Math.round(columns * x)] < middle)
  }
})
test('narrow screens have lower and broader summits on both sides', () => {
  function summits(width) {
    const { lines, columns } = contours(width, 335)
    const skyline = new Float32Array(columns + 1).fill(335)
    for (const { points } of lines) {
      points.forEach((y, i) => {
        if (y >= 0) skyline[i] = Math.min(y, skyline[i])
      })
    }
    return [skyline.slice(0, columns / 2), skyline.slice(columns / 2)].map((side) => {
      const top = Math.min(...side)
      return { top, breadth: side.filter((y) => y < top + 20).length / side.length }
    })
  }
  const desktop = summits(1175)
  for (const width of [320, 390, 430]) {
    summits(width).forEach(({ top, breadth }, i) => {
      assert(top > desktop[i].top + 10)
      assert(breadth > desktop[i].breadth * 1.25)
    })
  }
})
test('density is bounded by the display, scale cap and texture width', () => {
  assert.equal(density(390, 1), 1)
  assert.equal(density(390, 3), 1.65)
  assert.equal(density(3840, 2) * 3840, 2550)
})
test('deformation eases out completely without an idle loop', () => {
  assert.equal(strength(-2), 1)
  assert.equal(strength(72), 1)
  assert.equal(strength(427), 0.5)
  assert.equal(strength(782), 0)
  assert.equal(strength(1000), 0)
})
