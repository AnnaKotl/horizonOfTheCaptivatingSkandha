import assert from 'node:assert/strict'
import test from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint()
for (const [filePath, source] of [
  ['src/server/config.ts', "import x from '../../tests/delivery/worker.mjs'"],
  ['functions/api/contact.ts', "void import('../../src/features/contact/form')"],
  ['src/browser/home.ts', "import x from '../../functions/api/contact'"],
  ['src/server/service.ts', "import x from 'node:fs'"],
  ['src/content.config.ts', "import x from './server/delivery'"],
  ['src/ui/view.ts', "import x from '../content.config'"],
  ['src/domain/routes.ts', "export * from 'astro'"],
  [
    'src/features/contact/Contact.astro',
    "---\nimport data from '../../content/profile'\n---\n<p>{data}</p>",
  ],
  ['src/ui/widget.ts', "export * from '../server/delivery'"],
  ['src/browser/locale.ts', "void import('../server/delivery')"],
]) {
  test(`${filePath} rejects a dependency across the boundary`, async () => {
    const [result] = await eslint.lintText(source, { filePath })
    assert.ok(
      result.messages.some(
        ({ ruleId }) => ruleId === 'no-restricted-imports' || ruleId === 'no-restricted-syntax',
      ),
      JSON.stringify(result.messages),
    )
  })
}
