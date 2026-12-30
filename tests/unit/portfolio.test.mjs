import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePortfolio, readPortfolio } from '../../src/content/catalogue.ts'
import { verifyResources } from '../../src/content/resources.ts'
import { galleryOrder, fillValues, answerParts } from '../../src/domain/portfolio.ts'
import { casePath, locales } from '../../src/domain/routes.ts'

test('answer links come from their token even when a name is repeated', () => {
  const link = { name: 'Example', slug: 'sample', href: '/cases/sample/', logo: undefined }
  assert.deepEqual(answerParts('Example {case} **{count}**', 'en', { count: 2 }, link), [
    { kind: 'text', text: 'Example ' },
    { kind: 'link', ...link },
    { kind: 'text', text: ' ' },
    { kind: 'strong', text: '2' },
  ])
})
const raw = readPortfolio()
const catalogue = parsePortfolio(raw)
const store = (p) => p.cases.find((item) => item.id === 'caviar-berry')

test('the current gallery covers every desktop and mobile entry and all four device types', () => {
  const projects = catalogue.cases
  assert.equal(projects.length, 6)
  const entries = projects.flatMap((p) => p.entries)
  assert.equal(entries.length, 19)
  assert.equal(entries.filter((e) => e.mobile).length, 6)
  const frames = projects.flatMap((p) => p.frames)
  assert.equal(frames.length, 36)
  assert.equal(frames.filter((f) => f.device === 'phone').length, 24)
  assert.equal(frames.filter((f) => 'shared' in f.sources).length, 23)
  assert.equal(new Set(store(catalogue).frames.map((f) => f.device)).size, 4)
  assert.equal(projects.filter((p) => p.credit === 'Freelance').length, 1)
  assert.equal(store(catalogue).credit, 'Freelance')
  assert.equal(projects.find((p) => p.id === 'echocode').links.length, 2)
  assert.deepEqual(
    catalogue.approach.map((a) => a.caseId),
    ['caviar-berry', 'echocode', 'bokko', 'caviar-berry', undefined],
  )
  assert.equal(catalogue.career.length, 6)
  assert.deepEqual(
    catalogue.personal.map((project) => project.scenes),
    [
      [['flight'], ['gate'], ['plan'], ['goggles']],
      [['library'], ['desktop', 'phone'], ['admin']],
    ],
  )
})

test('the visible alternative replaces its default and the demo follows the selected image', () => {
  const c = store(catalogue)
  for (const e of c.entries)
    for (const selected of [...e.sequence, ...(e.scroll ? [e.scroll.next] : [])]) {
      const order = galleryOrder(c, selected)
      assert.equal(order.length, c.gallery.length)
      assert.equal(order[order.indexOf(selected) + 1], 'berry-office')
    }
  assert.ok(!galleryOrder(c, 'opening').includes('product'))
  assert.deepEqual(
    locales.map((l) => casePath(l, c.slug)),
    ['/cases/caviar-berry/', '/en/cases/caviar-berry/'],
  )
  assert.equal(fillValues('{clicks}+', 'en', c.metrics[0].values), '900+')
})

test('the schema accepts a seventh case and reordered independent career tracks', () => {
  const data = structuredClone(raw)
  const extra = structuredClone(data.cases.find((c) => c.id === 'showroomer'))
  extra.entries.forEach((entry, i) => {
    entry.order = 100 + i
  })
  data.cases.unshift({ ...extra, id: 'sample', slug: 'sample' })
  data.career.reverse()
  const result = parsePortfolio(data)
  assert.equal(result.cases.length, 7)
  assert.equal(result.cases[0].slug, 'sample')
})

test('the public files match the reviewed versions and contain only approved contact channels', async () => {
  const { profile } = catalogue
  assert.deepEqual(
    profile.channels.filter((c) => c.placement === 'direct').map((c) => c.name),
    ['LinkedIn', 'Telegram', 'GitHub'],
  )
  assert.ok(!profile.channels.some((c) => /wa\.me|whatsapp|tel:/i.test(c.href)))
  const paths = await verifyResources(catalogue)
  assert.equal([...paths].filter((p) => p.endsWith('.webp')).length, 127)
  assert.equal([...paths].filter((p) => p.endsWith('.pdf')).length, 2)
})

for (const [label, mutate, expected] of [
  ['missing English copy', (p) => delete store(p).headline.en, /caviar-berry.headline.en/],
  ['blank alt', (p) => (store(p).frames[0].alt.uk = '  '), /alt.uk/],
  ['duplicate ID', (p) => (p.cases[1].id = p.cases[0].id), /cases.id: duplicate/],
  ['duplicate slug', (p) => (p.cases[1].slug = p.cases[0].slug), /cases.slug: duplicate/],
  ['unapproved case', (p) => (store(p).approved = false), /approved/],
  ['missing evidence date', (p) => delete store(p).metrics[0].checkedOn, /checkedOn/],
  ['reversed period', (p) => (store(p).metrics[0].from = '2026-12-25'), /Invalid metric period/],
  [
    'inconsistent metric',
    (p) => (store(p).paragraphs.at(-1).text.en = 'Missing numbers'),
    /inconsistent translations/,
  ],
  ['unsafe URL', (p) => (store(p).links[0].href = 'javascript:void(0)'), /links.0.href/],
  [
    'duplicate inline case',
    (p) => {
      for (const lang of locales) p.approach[0].body[0][lang] += ' {case}'
    },
    /case link/,
  ],
  ['broken emphasis', (p) => (p.approach[2].body[0].en += '**'), /emphasis/],
  ['unknown answer tone', (p) => (p.approach[3].tone = 'invalid'), /tone/],
  ['dangling reference', (p) => (p.approach[0].caseId = 'unknown'), /caseId/],
  [
    'wrong career track',
    (p) => (p.career.find((c) => c.id === 'head').previous = 'manager'),
    /previous/,
  ],
  ['end before start', (p) => (p.career[0].end = '2015-10'), /before start/],
  [
    'wrong scroll destination',
    (p) => (store(p).entries[0].scroll.next = 'unknown'),
    /gallery: unknown/,
  ],
  ['missing slide timing', (p) => delete store(p).entries[1].step, /invalid sequence timing/],
  ['conflicting motion', (p) => (store(p).entries[0].motion = 'pan'), /conflicting motion/],
  ['invalid scroll boundary', (p) => (store(p).entries[0].scroll.threshold = 1), /threshold/],
  ['missing gallery frame', (p) => (store(p).gallery[0] = ['missing']), /gallery: missing/],
  ['orphan frame', (p) => store(p).gallery.splice(2, 1), /unused frame/],
  ['education milestone as employment', (p) => (p.profile.currentRole = 'goit'), /currentRole/],
  ['missing PDF', (p) => delete p.profile.cv.en, /profile.cv.en/],
  ['missing translation variant', (p) => delete store(p).frames[0].sources.en, /sources/],
  ['missing preview', (p) => delete store(p).frames[0].sources.uk.previews, /preview/],
  ['unknown demo frame', (p) => (p.personal[0].scenes[0][0] = 'invalid'), /uptilt.scenes/],
  ['unused demo frame', (p) => p.personal[1].scenes.pop(), /buildarium.scenes/],
  ['duplicate demo frame', (p) => p.personal[1].scenes.push(['phone']), /buildarium.scenes/],
  ['duplicate topic', (p) => (p.topics[1].id = p.topics[0].id), /topics.id/],
]) {
  test('rejects ' + label, () => {
    const data = structuredClone(raw)
    mutate(data)
    assert.throws(() => parsePortfolio(data), expected)
  })
}
test('a replacement image outside the manifest cannot be published', async () => {
  const data = structuredClone(catalogue)
  store(data).frames[0].sources.uk.file = 'media/caviar-berry/unknown.webp'
  await assert.rejects(verifyResources(data), /Unapproved resource/)
})
