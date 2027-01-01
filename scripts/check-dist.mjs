import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { imageMetadata } from 'astro/assets/utils'
import { pageInfo } from '../src/content/discovery.ts'
import { settings } from '../src/domain/discovery.ts'
import { policy } from './static-policy.mjs'
import { checkHead } from './check-head.mjs'
import { casePath, home, registry } from '../src/domain/routes.ts'
import { parsePortfolio, readPortfolio } from '../src/content/catalogue.ts'
import { verifyResources } from '../src/content/resources.ts'

const site = settings(process.env)
const root = site.origin ? 'tmp/discovery' : 'dist'
const portfolio = parsePortfolio(readPortfolio())
const { profile } = portfolio
const resources = await verifyResources(portfolio, root)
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
const rules = policy(portfolio.cases, site)
const pages = new Map(
  registry(portfolio.cases).map(({ path, locale, kind, study }) => {
    const info = pageInfo(
      locale,
      site,
      study
        ? { ...study, headline: study.headline[locale], description: study.description[locale] }
        : kind === 'privacy'
          ? 'privacy'
          : undefined,
    )
    return [index(path), { locale, study, kind, info }]
  }),
)
const images = new Set()
for (const { info } of pages.values()) {
  const bytes = readFileSync(root + info.image)
  const { width, height, format } = await imageMetadata(bytes, info.image)
  assert(width === 1200 && height === 630 && format === 'png' && bytes.length < 600000)
  images.add(info.image.slice(1))
}
assert.equal(images.size, pages.size)
const fixed = new Set([
  ...resources,
  ...pages.keys(),
  '404.html',
  ...images,
  ...Object.keys(rules),
  '_routes.json',
  'favicon.svg',
  'fonts/OFL.txt',
])
const files = readdirSync(root, { recursive: true }).map((path) => path.replaceAll('\\', '/'))
const read = (path) => readFileSync(root + '/' + path, 'utf8')
for (const [name, value] of Object.entries(rules)) assert.equal(read(name), value)
assert.deepEqual(JSON.parse(read('_routes.json')), {
  version: 1,
  include: ['/api/contact', '/api/events'],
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
  const stat = lstatSync(root + '/' + path)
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
  if (pages.has(path) && pages.get(path).kind !== 'privacy') {
    assert(data.includes(moduleTag), 'Missing client entry: ' + path)
    data = data.replace(moduleTag, '')
  }
  if (!site.origin) assert(!data.includes('portfolio.invalid'))
  const checked = path.endsWith('.html')
    ? checkHead(data, pages.get(path)?.locale ?? 'uk', pages.get(path)?.info)
    : data
  assert.doesNotMatch(
    checked.replace(/<a\s[^>]*?href="(https:[^"]+)"/g, (match, url) =>
      externalLinks.has(url) ? match.replace(url, '') : match,
    ),
    /<script\b|<style\b|\son\w+\s*=|\b(?:href|src)\s*=\s*["']?javascript:|\b(?:href|src)=["'](?:https?:|\/\/)|data:[^,]+;base64|\.local\/|\.dev\.vars|fixture_marker|@synthetic_user|STUB_ORIGIN|TELEGRAM_BOT_TOKEN|TELEGRAM_CHAT_ID|CONTACT_HASH_KEY|api[.]telegram[.]org|contact_attempts|daily_metrics|syntheticPermission|api\/events|form=success/i,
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

    assert.equal(data.match(/<h1\b/g)?.length, 1, path)
    if (pages.has(path)) {
      const { locale, study, kind } = pages.get(path)
      if (kind === 'privacy') {
        assert(data.includes('href="' + home(locale) + '#contact"'))
        continue
      }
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
