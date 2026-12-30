import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { panorama, typing } from '../../src/features/flash/timeline.ts'

test('landscape cadence includes the blend and wraps to night', () => {
  const sky = panorama()
  for (const [t, index] of [
    [0, 0],
    [2.999, 0],
    [3, 1],
    [6, 2],
    [9, 0],
  ]) {
    assert.equal(sky.read(t).tone, index)
    if (t > 0 && t % 3 === 0) {
      const mid = sky.read(t + 0.525).weights
      assert.ok(Math.abs(mid[index] - 0.5) < 1e-10)
      assert.equal(sky.read(t + 1.051).weights[index], 1)
    }
  }
})
test('manual changes interrupt a blend, debounce and reset the next switch', () => {
  const sky = panorama()
  const at = 3.52
  const from = sky.read(at).weights.slice()
  assert.equal(sky.select(at, false), true)
  assert.deepEqual(sky.read(at).weights, from)
  assert.equal(sky.select(at + 0.379, false), false)
  assert.equal(sky.select(at + 0.381, false), true)
  assert.deepEqual(sky.read(at + 1.032).weights, [1, 0, 0])
  assert.equal(sky.read(at + 3.38).tone, 0)
  assert.equal(sky.read(at + 3.381).tone, 1)
})
test('still scenes accept consecutive changes without a pulse', () => {
  const sky = panorama()
  for (const i of [1, 2, 0]) {
    sky.select(0, true)
    assert.equal(sky.read(0).weights[i], 1)
    assert.ok(sky.read(0).age > 1.65)
  }
})
test('the laptop and large stream use one repeating, unminified listing', () => {
  const rows = readFileSync('src/features/flash/listing.txt', 'utf8').split('\n')
  assert.deepEqual(
    rows.filter((r) => r.startsWith('function')).map((r) => r.split(' ')[1].split('(')[0]),
    ['velaris', 'lumos', 'lightGondor', 'rabbitHole', 'tairn', 'starlight'],
  )
  assert.equal(rows[2], '  const wind = time / 4')
  const clock = typing(rows)
  for (const t of [0, 3, 6, 9, 21, 30]) {
    const a = clock.read(t, false),
      b = clock.read(t + clock.duration, false)
    assert.equal(a.index, b.index)
    assert.equal(a.count, b.count)
    assert.ok(Math.abs(a.progress - b.progress) < 1e-10)
  }
})
