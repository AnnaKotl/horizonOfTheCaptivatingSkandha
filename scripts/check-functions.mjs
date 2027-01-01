import { Buffer } from 'node:buffer'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const dir = mkdtempSync(join(tmpdir(), 'relief-functions-'))
try {
  execFileSync(
    resolve('node_modules/.bin/wrangler'),
    [
      'pages',
      'functions',
      'build',
      '--outdir',
      dir,
      '--metafile',
      '--compatibility-date',
      '2026-12-01',
    ],
    {
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_HIDE_BANNER: 'true',
        WRANGLER_LOG_PATH: join(dir, 'logs'),
      },
      stdio: 'pipe',
    },
  )
  assert.deepEqual(readdirSync('functions', { recursive: true }).sort(), [
    'api',
    'api/contact.ts',
    'api/events.ts',
  ])
  const bundle = readFileSync(join(dir, 'index.js'), 'utf8')
  const manifest = JSON.parse(readFileSync(join(dir, 'bundle-meta.json'), 'utf8'))
  const modules = Object.keys(manifest.inputs)
  assert(modules.includes('api/contact.ts'))
  assert.deepEqual(
    modules.filter((path) => path.startsWith('api/')),
    ['api/contact.ts', 'api/events.ts'],
  )
  for (const path of modules)
    assert.doesNotMatch(
      path,
      /(^|\/)(?:tests|[.]local|ws|svgo|domutils|css-what|css-select|miniflare|astro|features|browser|content)\//,
    )
  assert(bundle.includes('contact_attempts') && bundle.includes('/sendMessage'))
  assert(
    !/fixture_marker|@synthetic_user|STUB_ORIGIN|syntheticPermission|\d{5,16}:[\w-]{32,64}|\.dev\.vars|127\.0\.0\.1:\d+/.test(
      bundle,
    ),
    'Unexpected private or test data in Functions',
  )
  assert.deepEqual(readdirSync('migrations'), ['0001_contact.sql', '0002_metrics.sql'])
  console.log(
    'Pages Function:',
    Buffer.byteLength(bundle),
    'B,',
    gzipSync(bundle).length,
    'B gzip. Only contact and events.',
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
