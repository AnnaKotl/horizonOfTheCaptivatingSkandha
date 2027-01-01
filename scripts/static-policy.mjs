import { readFileSync, writeFileSync } from 'node:fs'
import { controls } from '../src/domain/discovery.ts'
import { registry } from '../src/domain/routes.ts'

export function policy(projects, site) {
  const { robots, xml, headers } = controls(registry(projects), site)
  return {
    'robots.txt': robots,
    'sitemap.xml': xml,
    _headers: readFileSync('public/_headers', 'utf8') + headers,
  }
}
export function staticPolicy(site) {
  return {
    name: 'static-policy',
    hooks: {
      'astro:config:done': ({ config }) => {
        const expected = new URL(site.origin ? './tmp/discovery/' : './dist/', config.root)
        if (config.outDir.href !== expected.href) throw Error('Unexpected output directory')
      },
      'astro:build:done': async ({ dir }) => {
        const { readPortfolio, parsePortfolio } = await import('../src/content/catalogue.ts')
        const files = policy(parsePortfolio(readPortfolio()).cases, site)
        for (const [file, body] of Object.entries(files)) writeFileSync(new URL(file, dir), body)
      },
    },
  }
}
