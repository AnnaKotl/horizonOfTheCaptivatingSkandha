import js from '@eslint/js'
import astro from 'eslint-plugin-astro'
import ts from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const privatePath =
  '(^|/)(server|functions|[.]local|[.]env[^/]*)(/|$)|^(astro:env/server|cloudflare:|@cloudflare/)'
const catalogue = '(^|/)content([.]config)?(/|$)|^astro:content'

function boundary(files, pattern, message) {
  return {
    files,
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: pattern, message }] }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.type!="Literal"]',
          message: 'Use a fixed module path.',
        },
        {
          selector: 'ImportExpression[source.value=/' + pattern.replaceAll('/', '\\/') + '/]',
          message,
        },
      ],
    },
  }
}

export default defineConfig(
  globalIgnores([
    '**/.*/**',
    'dist/**',
    'test-results/**',
    'playwright-report/**',
    'coverage/**',
    'output/**',
    'tmp/**',
    'artifacts/**',
  ]),
  js.configs.recommended,
  { files: ['**/*.ts'], extends: [ts.configs.recommended] },
  astro.configs.recommended,
  {
    files: ['*.mjs', 'scripts/**/*.mjs', 'tests/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        fetch: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        structuredClone: 'readonly',
      },
    },
  },
  boundary(
    ['src/server/**/*.ts', 'functions/**/*.ts'],
    '(^|/)(browser|content|features|ui|tests|[.]local)(/|$)|^node:',
    'Keep the edge independent of browser, build and test modules.',
  ),
  boundary(
    ['src/domain/**/*.{ts,js,mjs}'],
    '^(?![.]/)|/[.][.]/',
    'Keep domain rules local and platform independent.',
  ),
  boundary(
    ['src/content.config.ts', 'src/{pages,content,layouts}/**/*.{ts,js,astro}'],
    privatePath,
    'Static builds cannot use server code or private data.',
  ),
  boundary(
    ['src/{browser,features,ui}/**/*.{ts,js,astro}'],
    privatePath + '|' + catalogue,
    'Pass a view model from the page. Keep server code and the catalogue out of the UI.',
  ),
)
