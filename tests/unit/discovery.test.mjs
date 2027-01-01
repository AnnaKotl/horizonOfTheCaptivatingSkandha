import test from 'node:test'
import assert from 'node:assert/strict'
import { registry, casePath, home } from '../../src/domain/routes.ts'
import { settings, controls, serialize } from '../../src/domain/discovery.ts'

const origin = 'https://portfolio.invalid'
const active = { BUILD_MODE: 'fixture', BUILD_ORIGIN: origin, INDEXABLE: 'true' }
test('no implicit or mixed publication settings', () => {
  assert.deepEqual(settings({ SITE_ORIGIN: origin, NODE_ENV: 'production' }), {
    origin: '',
    indexable: false,
  })
  assert.equal(settings({ ...active, INDEXABLE: 'false' }).indexable, false)
  for (const input of [
    { INDEXABLE: 'true' },
    { ...active, APP_ENV: 'production' },
    { ...active, APP_ENV: 'preview' },
    { BUILD_MODE: 'production' },
    { BUILD_ORIGIN: origin },
    { EVENTS_ENABLED: 'true' },
    { ...active, INDEXABLE: '1' },
    ...[
      '',
      origin + '/',
      origin + '?',
      origin + '#x',
      origin + ':443',
      'https://u@portfolio.invalid',
      'https://example.com',
      'http://portfolio.invalid',
    ].map((BUILD_ORIGIN) => ({ ...active, BUILD_ORIGIN })),
  ])
    assert.throws(() => settings(input))
})
test('only ready projects get paired addresses and sitemap entries', () => {
  const p = { slug: 'one', ready: true }
  const paths = registry([p, { slug: 'draft' }])
  assert.equal(paths.length, 6)
  assert.throws(() => registry([p, p]))
  assert.throws(() => home('ua'))
  for (const slug of ['a?b', '../', 'en#', 'one/']) assert.throws(() => casePath('uk', slug))
  const open = controls(paths, settings(active))
  assert.equal(open.xml.match(/<loc>/g).length, 4)
  assert.doesNotMatch(open.xml, /privacy|draft/)
  const closed = controls(paths, settings({}))
  assert.doesNotMatch(closed.xml, /<loc>/)
  assert.doesNotMatch(closed.robots, /Sitemap|Disallow: \//)
})
test('a graph stays inert and round-trips editorial punctuation', () => {
  const text = 'Їжак & "тест"\n</script><script>bad()'
  assert.doesNotMatch(serialize({ text }), /</)
  assert.deepEqual(JSON.parse(serialize({ text })), { text })
})
