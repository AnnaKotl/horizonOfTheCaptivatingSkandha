import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { casePath, home, locales } from '../src/domain/routes.ts'
import { parsePortfolio, readPortfolio } from '../src/content/catalogue.ts'
import { verifyResources } from '../src/content/resources.ts'

const portfolio = parsePortfolio(readPortfolio())
const { profile } = portfolio
const resources = await verifyResources(portfolio, 'dist')
const studies = portfolio.cases.filter((p) => p.ready)
const externalLinks = new Set(
  [
    ...profile.channels,
    ...portfolio.personal,
    ...portfolio.skills.groups.flatMap((group) => group.items),
    ...studies.flatMap((s) => s.links),
  ].flatMap(({ href, ios, android }) =>
    [...(typeof href === 'string' ? [href] : Object.values(href)), ios, android].filter(Boolean),
  ),
)
const index = (url) => url.slice(1) + 'index.html'
const pages = new Map(
  locales.flatMap((locale) => [
    [index(home(locale)), { locale }],
    ...studies.map((study) => [index(casePath(locale, study.slug)), { locale, study }]),
  ]),
)
const fixed = new Set([
  ...resources,
  ...pages.keys(),
  '404.html',
  '_headers',
  '_routes.json',
  'favicon.svg',
  'fonts/OFL.txt',
])
const files = readdirSync('dist', { recursive: true }).map((path) => path.replaceAll('\\', '/'))
const read = (path) => readFileSync('dist/' + path, 'utf8')
assert.deepEqual(JSON.parse(read('_routes.json')), {
  version: 1,
  include: ['/api/contact'],
  exclude: [],
})
const scripts = files.filter((path) => path.endsWith('.js'))
assert.equal(scripts.length, 3, 'Expected one entry, contact and scene')
const scene = scripts.find((path) => /^_astro\/window\.[\w-]+\.js$/.test(path))
assert(scene, 'Missing deferred scene')
const contact = scripts.find((path) => /^_astro\/form\.[\w-]+\.js$/.test(path))
assert(contact, 'Missing deferred form')
const entry = scripts.find((path) => path !== scene && path !== contact)
assert(read(entry).includes('./' + contact.slice(7)))
fixed.add(contact)
assert(read(entry).includes('./' + scene.slice(7)))
fixed.add(scene)
assert.match(entry, /^_astro\/[\w.-]+\.astro_astro_type_script_index_0_lang\.[\w-]+\.js$/)
fixed.add(entry)
const moduleTag = '<script type="module" src="/' + entry + '"></script>'
const initial = gzipSync(read(entry)).length
const js = initial + gzipSync(read(scene)).length + gzipSync(read(contact)).length
assert(js <= 80 * 1024, 'JS budget exceeded')
let css = 0
for (const path of files) {
  const stat = lstatSync('dist/' + path)
  if (stat.isDirectory()) continue
  assert(stat.isFile(), 'Unexpected link: ' + path)
  if (!fixed.delete(path)) {
    assert.match(
      path,
      /^_astro\/(?:[\w.-]+\.[\w-]+\.css|Fixel(?:Text-Regular|Display-Medium)\.[\w-]+\.woff2|cursor-(?:blue|black|white)\.[\w-]+\.svg|(?:relief(?:-mobile)?|flash)\.[\w-]+\.webp)$/,
    )
  }
  if (!/\.(css|html|svg|js)$/.test(path)) continue
  let data = read(path)
  if (pages.has(path)) {
    assert(data.includes(moduleTag), 'Missing client entry: ' + path)
    data = data.replace(moduleTag, '')
  }
  assert.doesNotMatch(
    data.replace(/<a\s[^>]*?href="(https:[^"]+)"/g, (match, url) =>
      externalLinks.has(url) ? match.replace(url, '') : match,
    ),
    /<script\b|<style\b|\son\w+\s*=|\b(?:href|src)\s*=\s*["']?javascript:|\b(?:href|src)=["'](?:https?:|\/\/)|data:[^,]+;base64|\.local\/|\.dev\.vars|fixture_marker|@synthetic_user|STUB_ORIGIN|TELEGRAM_BOT_TOKEN|TELEGRAM_CHAT_ID|CONTACT_HASH_KEY|api[.]telegram[.]org|contact_attempts|form=success/i,
    path,
  )
  if (path.endsWith('.css')) {
    css += gzipSync(data).length
    for (const [, asset] of data.matchAll(/url\(["']?([^"')]+)/g)) {
      assert(
        asset.startsWith('/_astro/') && files.includes(asset.slice(1)),
        'Unexpected CSS asset ' + asset,
      )
    }
  }
  if (path.endsWith('.html')) {
    assert.equal(data.includes('class="flash"'), ['index.html', 'en/index.html'].includes(path))
    assert(!data.includes(scene) && !data.includes(contact), 'Scene and form must load on demand')
    assert.match(data, /<meta name="robots" content="noindex, nofollow"/)
    assert.equal(data.match(/<h1\b/g)?.length, 1, path)
    if (pages.has(path)) {
      const { locale, study } = pages.get(path)
      assert(data.includes('<html lang="' + locale + '">'))
      if (!study) {
        const sheet = data.match(/data-styles="\/(.*?)"/)?.[1]
        assert(sheet && files.includes(sheet) && sheet.endsWith('.css'), 'Missing case styles')
        assert(!data.includes('href="/' + sheet + '"'), 'Case stylesheet must load on demand')
        for (const project of studies) {
          assert(
            read(index(casePath(locale, project.slug))).includes('href="/' + sheet + '"'),
            'Direct cases must include the same stylesheet',
          )
        }
        const ids = [...data.matchAll(/<a\b[^>]*?\bid="([^"]+)"[^>]*?\bdata-piece=/g)].map(
          ([, id]) => id,
        )
        const expected = studies.flatMap((project) =>
          project.entries.map((e) => project.id + '-' + e.id),
        )
        assert.deepEqual(
          ids.sort(),
          expected.sort(),
          'Mosaic layout must cover every ready entry once',
        )
      }
      for (const value of study
        ? [
            ...studies
              .filter((p) => p.slug !== study.slug)
              .map((p) => 'href="' + casePath(locale, p.slug) + '"'),
            study.name,
            study.role.replaceAll('&', '&amp;'),
            'data-case="' + study.slug + '"',
            'href="' + home(locale) + '#work"',
            casePath(locale === 'uk' ? 'en' : 'uk', study.slug),
          ]
        : [
            ...studies.map((p) => casePath(locale, p.slug)),
            profile.role,
            'id="contact"',
            'id="compose"',
            'id="reach"',
            'id="note"',
            ...portfolio.topics.map((t) => 'data-topic="' + t.id + '"'),
            'href="#contact"',
            'href="mailto:' + profile.email + '"',
          ]) {
        assert(data.includes(value), 'Incomplete initial HTML: ' + path)
      }
    }
  }
}
assert.equal(fixed.size, 0, 'Missing: ' + [...fixed].join(', '))
assert.match(read('fonts/OFL.txt'), /SIL OPEN FONT LICENSE Version 1.1/)
assert(css <= 40 * 1024, 'CSS budget exceeded')
console.log(
  'Static preview: ' +
    (pages.size + 1) +
    ' pages, JS ' +
    initial +
    ' + ' +
    (js - initial) +
    ' B gzip, CSS ' +
    css +
    ' B gzip. No unexpected files.',
)
