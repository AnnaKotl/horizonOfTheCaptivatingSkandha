import { test } from 'node:test'
import assert from 'node:assert/strict'
import { period } from '../../src/content/period.ts'
import { readPortfolio } from '../../src/content/catalogue.ts'
import { desktop, mobile } from '../../src/features/career/terrain.ts'
const { career, profile } = readPortfolio()

test('career dates preserve ranges, milestones and ongoing parallel roles', () => {
  const periods = Object.fromEntries(career.map((s) => [s.id, [period(s, 'uk'), period(s, 'en')]]))
  assert.deepEqual(periods.manager, ['Жовтень 2021 — квітень 2025', 'October 2021 – April 2025'])
  assert.deepEqual(periods.goit, [
    'GoIT, лютий 2023 · початок навчання',
    'GoIT, started in February 2023',
  ])
  assert.deepEqual(periods.freelance, ['Фриланс із грудня 2023', 'Freelance since December 2023'])
  assert.deepEqual(periods[profile.currentRole], [
    'Echocode із січня 2026',
    'Echocode since January 2026',
  ])
})

test('both slopes follow chronological dates and finish at the current role', () => {
  const stages = career.toSorted((a, b) => a.start.localeCompare(b.start))
  assert.equal(stages.at(-1).id, profile.currentRole)
  for (const points of [desktop, mobile]) {
    assert.equal(points.length, stages.length)
    for (let i = 1; i < points.length; i++) assert.ok(points[i - 1][0] < points[i][0])
    assert.equal(points.at(-1)[1], Math.min(...points.map(([, y]) => y)))
  }
})
