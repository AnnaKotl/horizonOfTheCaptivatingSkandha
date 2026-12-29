import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
const trackedIgnored = git('ls-files', '-ci', '--exclude-from=.gitignore', '-z')
  .split('\0')
  .filter(Boolean)
const publicPaths = new Set(
  git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean),
)
for (const path of trackedIgnored) publicPaths.delete(path)
const files = [
  'README.md',
  ...Array.from(publicPaths).filter((x) => x.startsWith('docs/') && x.endsWith('.md')),
]
const failures = new Set()
const requireThat = (value, message) => {
  if (!value) failures.add(message)
}
const read = (name) => readFileSync(resolve(root, name), 'utf8')
const strict = process.argv.includes('--reference')
const localDocs = ['AGENTS.md', 'CLAUDE.md', 'docs/reference.md', '.local/sessions.md']

function checkRepository() {
  const hidden = [
    ...localDocs,
    'docs/relief.sha256',
    '.local/reference/focus.sha256',
    'docs/sessions/test.md',
    '.agents/skills/test/SKILL.md',
    '.codex/config.toml',
    '.claude/settings.json',
    'skills/test/guide.md',
    '.env',
    '.env.production',
    '.dev.vars.preview',
    '.wrangler/state/data.sqlite',
    'playwright/.auth/user.json',
    'node_modules/test/index.js',
    'dist/index.html',
    'test-results/contact/trace.zip',
  ]
  const shared = [
    'README.md',
    'docs/plan.md',
    'docs/quality.md',
    'scripts/check-context.mjs',
    '.env.example',
    '.dev.vars.example',
    'package-lock.json',
    '.nvmrc',
    'migrations/0001.sql',
    '.github/workflows/ci.yml',
    'src/content/skills/index.ts',
    'functions/api/contact.ts',
  ]
  const ignored = new Set(git('check-ignore', '--no-index', '--', ...hidden, ...shared).split('\n'))
  for (const path of hidden) requireThat(ignored.has(path), 'Must be ignored: ' + path)
  for (const path of shared) requireThat(!ignored.has(path), 'Must remain visible: ' + path)
  for (const path of trackedIgnored) failures.add('Ignored path in Git index: ' + path)
  console.log('Git:', hidden.length, 'private and', shared.length, 'public path checks')
}

function walk(dir, start = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isSymbolicLink()) throw Error('Unexpected link: ' + path)
    return e.isDirectory() ? walk(path, start) : [relative(start, path).split(sep).join('/')]
  })
}

function checkLinks() {
  const graph = new Map()
  let count = 0
  for (const name of strict ? files.concat(localDocs) : files) {
    const links = new Set()
    graph.set(name, links)
    for (const match of read(name).matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      const href = match[1]
      if (/^https:\/\//.test(href)) continue
      const [path, id] = href.split('#')
      const file = path ? resolve(root, dirname(name), path) : resolve(root, name)
      const dest = relative(root, file).split(sep).join('/')
      const issue = name + ' -> ' + href
      if (files.includes(name)) requireThat(publicPaths.has(dest), issue + ' outside public tree')
      if (dest.startsWith('..') || !existsSync(file) || !lstatSync(file).isFile()) {
        failures.add(issue)
        continue
      }
      if (id) requireThat(read(file).includes('id="' + id + '"'), issue + ' missing anchor')
      links.add(dest)
      count++
    }
  }
  const seen = new Set(strict ? ['README.md', 'AGENTS.md'] : ['README.md'])
  for (const from of seen) for (const to of graph.get(from) ?? []) seen.add(to)
  for (const file of graph.keys())
    if (file !== 'CLAUDE.md') requireThat(seen.has(file), 'Unreachable: ' + file)
  if (strict) requireThat(read('CLAUDE.md').trim() === '@AGENTS.md', 'Keep one agent entry point')
  console.log('Context:', graph.size, 'documents,', count, 'local links')
}

function checkPlan() {
  const plan = read('docs/plan.md')
  const tests = [...read('docs/quality.md').matchAll(/^\| (Q\d+) \|/gm)].map((x) => x[1])
  const steps = [...plan.matchAll(/^\| (P\d+) · [^|]+ \| ([^|]+) \| [^|]+ \| ([^|]+) \|$/gm)]
  const done = new Set()
  const used = new Set()
  for (const [, key, after, evidence] of steps) {
    requireThat(key === 'P' + done.size, 'Step order ' + key)
    requireThat(
      key === 'P0' ? after === '—' : /^P\d+(, P\d+)*$/.test(after),
      'Invalid dependency ' + key,
    )
    for (const item of after.match(/P\d+/g) ?? [])
      requireThat(done.has(item), 'Dependency ' + key + ' -> ' + item)
    const ids = evidence.match(/Q\d+/g) ?? []
    requireThat(ids.length, 'Missing acceptance check ' + key)
    for (const id of ids) {
      requireThat(tests.includes(id), 'Unknown test ' + id)
      used.add(id)
    }
    done.add(key)
  }
  requireThat(done.size >= 10 && tests.length >= 13, 'Incomplete implementation plan')
  tests.forEach((id, i) => requireThat(id === 'Q' + i && used.has(id), 'Unmapped test ' + id))
  console.log('Plan:', done.size, 'steps,', tests.length, 'acceptance scenarios')
}

function checkReference(name, source) {
  const ref = resolve(root, '.local/reference', name)
  const manifest = new Map()
  for (const line of read(source).trim().split(/\r?\n/)) {
    const parts =
      /^([0-9a-f]{64}) {2}((?:media\/(?:v\/)?|review\/)?[A-Za-z0-9_-]+\.[A-Za-z0-9]+)$/.exec(line)
    if (!parts || manifest.has(parts[2])) throw Error('Invalid reference manifest entry')
    manifest.set(parts[2], parts[1])
  }
  const baseline = name === 'relief-contour'
  if (baseline) requireThat(manifest.size === 98, 'Expected 98 approved reference files')
  for (const item of ['index.html', 'Relief.html', 'review/index.html'])
    requireThat(manifest.has(item), 'Missing ' + item)
  const keys = [...manifest.keys()].filter((k) => /-390(-en)?\.jpg$/.test(k))
  if (baseline) requireThat(keys.length === 15, 'Expected 15 screen pairs')
  else requireThat(keys.length > 0, 'Missing review images')
  for (const key of keys)
    requireThat(manifest.has(key.replace('-390', baseline ? '-1496' : '-1175')), 'Unpaired: ' + key)
  if (!existsSync(ref) || !lstatSync(ref).isDirectory())
    throw Error('Missing reference. See docs/reference.md')
  const found = new Set(walk(ref))
  for (const [key, hash] of manifest) {
    if (!found.has(key)) {
      failures.add('Missing: ' + key)
      continue
    }
    const actual = createHash('sha256')
      .update(readFileSync(join(ref, key)))
      .digest('hex')
    requireThat(actual === hash, 'Changed: ' + key)
  }
  for (const key of found)
    if (!manifest.has(key) && !key.endsWith('.DS_Store')) failures.add('Unexpected: ' + key)
  console.log(name + ':', manifest.size, 'files,', keys.length, 'screen pairs')
}

if (process.argv.slice(2).some((a) => a !== '--reference'))
  throw Error('Usage: node scripts/check-context.mjs [--reference]')
checkRepository()
checkLinks()
checkPlan()
if (strict) {
  checkReference('relief-contour', 'docs/relief.sha256')
  checkReference('relief-focus', '.local/reference/focus.sha256')
}
for (const message of failures) console.error(message)
if (failures.size) process.exitCode = 1
else console.log('OK')
