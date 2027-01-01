import { execFileSync } from 'node:child_process'
for (const INDEXABLE of ['false', 'true']) {
  const env = {
    ...process.env,
    BUILD_MODE: 'fixture',
    BUILD_ORIGIN: 'https://portfolio.invalid',
    INDEXABLE,
  }
  for (const [cmd, ...args] of [
    ['npm', 'run', 'build'],
    ['node', 'scripts/check-dist.mjs'],
  ])
    execFileSync(cmd, args, { env, stdio: 'inherit' })
}

import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { checkHead } from '../../scripts/check-head.mjs'
import { pageInfo } from '../../src/content/discovery.ts'
const site = { origin: 'https://portfolio.invalid', indexable: true }
const root = 'tmp/discovery/'
const html = readFileSync(root + 'index.html', 'utf8')
for (const [from, to] of [
  ['lang="uk"', 'lang="ua"'],
  ['hreflang="en"', 'hreflang="de"'],
  ['href="https://portfolio.invalid/"', 'href="https://other.invalid/"'],
  ['index, follow', 'noindex, follow'],
  ['ProfilePage', 'Article'],
  ['</head>', '<script type="application/ld+json">{}</script></head>'],
  ['<script type="application/ld+json"', '<script src="/x" type="application/ld+json"'],
  ['</head>', '<script>alert(0)</script></head>'],
  ['og/uk-home.png', 'og/en-home.png'],
]) {
  const bad = html.replace(from, to)
  assert.notEqual(html, bad)
  assert.throws(() => checkHead(bad, 'uk', pageInfo('uk', site)))
}
for (const path of ['og/en-home.png', 'sitemap.xml', '404.html']) {
  const original = readFileSync(root + path)
  try {
    writeFileSync(root + path, 'invalid')
    assert.throws(() =>
      execFileSync('node', ['scripts/check-dist.mjs'], {
        stdio: 'pipe',
        env: {
          ...process.env,
          BUILD_MODE: 'fixture',
          BUILD_ORIGIN: site.origin,
          INDEXABLE: 'true',
        },
      }),
    )
  } finally {
    writeFileSync(root + path, original)
  }
}
console.log('Rejected 12 invalid discovery artifacts.')
