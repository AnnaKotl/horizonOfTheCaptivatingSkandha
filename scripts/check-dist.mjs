import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { home, locales } from '../src/domain/routes.ts'
import { parsePortfolio, readPortfolio } from '../src/content/catalogue.ts'
import { verifyResources } from '../src/content/resources.ts'

const portfolio = parsePortfolio(readPortfolio())
const { profile } = portfolio
const resources = await verifyResources(portfolio, 'dist')
const pages = locales.map((locale) => home(locale).slice(1) + 'index.html')
const fixed = new Set([
  ...resources,
  ...pages,
  '404.html',
  '_headers',
  'favicon.svg',
  'fonts/OFL.txt',
])
const files = readdirSync('dist', { recursive: true }).map((path) => path.replaceAll('\\', '/'))
const read = (path) => readFileSync('dist/' + path, 'utf8')
let css = 0
for (const path of files) {
  const stat = lstatSync('dist/' + path)
  if (stat.isDirectory()) continue
  assert(stat.isFile(), 'Unexpected link: ' + path)
  if (!fixed.delete(path)) {
    assert.match(
      path,
      /^_astro\/(?:[\w.-]+\.[\w-]+\.css|Fixel(?:Text-Regular|Display-Medium)\.[\w-]+\.woff2|relief(?:-mobile)?\.[\w-]+\.webp)$/,
    )
  }
  if (!/\.(css|html|svg)$/.test(path)) continue
  const data = read(path)
  assert.doesNotMatch(
    data,
    /<script\b|<style\b|\b(?:href|src)=["'](?:https?:|\/\/)|data:[^,]+;base64|\.local\/|\.dev\.vars|TELEGRAM_BOT_TOKEN|form=success/i,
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
    assert.match(data, /<meta name="robots" content="noindex, nofollow"/)
    assert.equal(data.match(/<h1\b/g)?.length, 1, path)
    if (pages.includes(path)) {
      const locale = locales[pages.indexOf(path)]
      assert(data.includes('<html lang="' + locale + '">'))
      for (const value of [
        profile.role,
        'id="contact"',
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
console.log('Static preview: 3 pages, JS 0 B, CSS ' + css + ' B gzip. No unexpected files.')
