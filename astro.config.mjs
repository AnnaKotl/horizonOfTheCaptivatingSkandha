import { defineConfig } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'

import { settings } from './src/domain/discovery.ts'
import { staticPolicy } from './scripts/static-policy.mjs'

const site = settings(process.env)
export default defineConfig({
  outDir: site.origin ? './tmp/discovery/' : './dist/',
  integrations: [staticPolicy(site)],
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 }, plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
})
