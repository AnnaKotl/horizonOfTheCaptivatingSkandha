import assert from 'node:assert/strict'
import test from 'node:test'
import { alternate, home, locales } from '../../src/domain/routes.ts'

test('each language has a stable home and a reversible alternative', () => {
  assert.deepEqual(locales.map(home), ['/', '/en/'])
  for (const locale of locales) {
    assert.notEqual(alternate(locale), locale)
    assert.equal(alternate(alternate(locale)), locale)
    assert.equal(home(alternate(locale)), locale === 'en' ? '/' : '/en/')
  }
})
