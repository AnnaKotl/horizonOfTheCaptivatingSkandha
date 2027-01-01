import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import {
  readdirSync,
  existsSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const bin = resolve('node_modules/.bin/wrangler')
const host = '127.0.0.1'
async function port(server = createServer()) {
  server.listen(0, host)
  await once(server, 'listening')
  const value = server.address().port
  if (!server.listenerCount('request')) server.close()
  return value
}
export async function lab({ actions = false } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'relief-d1-'))
  const env = {
    PATH: process.env.PATH,
    HOME: cwd,
    CI: 'true',
    X_LOCAL_OBSERVABILITY: 'false',
    WRANGLER_SEND_METRICS: 'false',
    WRANGLER_LOG_PATH: join(cwd, 'logs'),
  }
  const token = '123456:' + randomBytes(24).toString('hex')
  const secret = randomBytes(32).toString('hex')
  const chat = 123456
  const origin = 'http://' + host + ':' + (await port())
  const setup = { enabled: true, offset: 0 }
  const calls = [],
    records = []
  let provider = 'sent',
    child,
    logs = ''
  const stub = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const reply = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    if (req.url === '/setup') {
      reply(setup)
      delete setup.seed
      return
    }
    if (req.url === '/record') {
      records.push(JSON.parse(body))
      return reply({})
    }
    if (req.url !== '/provider') return reply({}, 404)
    const data = JSON.parse(body)
    calls.push({
      topic: data.text.match(/^Тема: (\w+)/m)?.[1],
      locale: data.text.split('\n')[1],
      valid:
        data.chat_id === String(chat) &&
        data.link_preview_options?.is_disabled === true &&
        !('parse_mode' in data),
    })
    const action = provider
    if (action === 'reject') return reply({ ok: false, error_code: 400 }, 400)
    if (action === 'broken') return reply({ ok: true })
    if (action === 'disconnect') return res.destroy()
    if (action === 'timeout') return
    await delay(action === 'slow' ? 600 : 25)
    reply({ ok: true, result: { message_id: calls.length, chat: { type: 'private', id: chat } } })
  })
  const control = 'http://' + host + ':' + (await port(stub))
  const cli = (...args) =>
    execFileSync(bin, args, { cwd, env, encoding: 'utf8', stdio: 'pipe', timeout: 30000 })
  const migrate = () =>
    cli(
      'd1',
      'migrations',
      'apply',
      'DB',
      '--local',
      '--persist-to',
      'state',
      '--config',
      'database.json',
      '--force',
    )
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      process.kill(-child.pid, 'SIGTERM')
      await exited
    }
    child = undefined
  }
  async function start(disabled = false) {
    await stop()
    const target = join(cwd, 'functions/api/contact.ts')
    if (disabled) cpSync('functions/api/contact.ts', target)
    else
      writeFileSync(
        target,
        readFileSync('tests/delivery/worker.mjs', 'utf8').replace('STUB_ORIGIN', control),
      )
    const events = join(cwd, 'functions/api/events.ts')
    if (disabled) cpSync('functions/api/events.ts', events)
    else
      writeFileSync(
        events,
        readFileSync('tests/delivery/events-worker.mjs', 'utf8').replace('STUB_ORIGIN', control),
      )
    child = spawn(
      bin,
      [
        'pages',
        'dev',
        'dist',
        '--ip',
        host,
        '--port',
        new URL(origin).port,
        '--inspector-port',
        String(await port()),
        '--compatibility-date',
        '2026-12-01',
        '--persist-to',
        'state',
        '--d1',
        'DB=11111111-1111-4111-8111-111111111111',
        '--show-interactive-dev-session=false',
      ],
      { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (data) => {
        logs += data
      })
    for (let i = 0; i < 120 && child.exitCode === null; i++) {
      await delay(100)
      try {
        if ((await fetch(origin + '/favicon.svg')).ok) return
      } catch {
        continue
      }
    }
    throw Error(
      'Local Pages failed to start: ' +
        logs
          .split('\n')
          .filter((s) => /ERROR/.test(s) && !s.includes(token) && !s.includes(secret))
          .slice(-2)
          .join(' '),
    )
  }
  async function close() {
    await stop()
    stub.closeAllConnections()
    stub.close()
    try {
      const privateValues = [token, secret, 'fixture_marker', '@synthetic_user']
      const checkLog = (text) =>
        assert(!privateValues.some((x) => text.includes(x)), 'Private value in emulator output')
      checkLog(logs)
      const state = join(cwd, 'state')
      const files = existsSync(state)
        ? readdirSync(state, { recursive: true, withFileTypes: true })
        : []
      let inspected = false
      for (const file of files) {
        if (!file.isFile()) continue
        const path = join(file.parentPath, file.name)
        assert(!path.includes('wobs-trace-store'), 'Unexpected local traces')
        if (path.includes('miniflare-D1DatabaseObject')) {
          const bytes = readFileSync(path)
          if (bytes.includes('contact_attempts')) inspected = true
          assert(!privateValues.some((x) => bytes.includes(x)), 'Private value in local D1')
        }
      }
      if (records.length) assert(inspected, 'Could not locate the local D1 schema for inspection')
      const directory = env.WRANGLER_LOG_PATH
      if (existsSync(directory)) {
        for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
          if (file.isFile()) checkLog(readFileSync(join(file.parentPath, file.name), 'utf8'))
        }
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  }
  try {
    cpSync('dist', join(cwd, 'dist'), { recursive: true })
    if (actions) {
      const files = readdirSync(join(cwd, 'dist/_astro'))
      const entry = files.find((path) => path.includes('astro_type_script') && path.endsWith('.js'))
      await build({
        stdin: {
          contents: "import './tests/delivery/browser.mjs'; import './src/browser/home.ts'",
          resolveDir: process.cwd(),
        },
        bundle: true,
        format: 'esm',
        outfile: join(cwd, 'dist/_astro', entry),
      })
    }
    cpSync('functions', join(cwd, 'app'), { recursive: true })
    for (const name of ['src/domain', 'src/server', 'migrations'])
      cpSync(name, join(cwd, name), { recursive: true })
    mkdirSync(join(cwd, 'functions/api'), { recursive: true })
    writeFileSync(
      join(cwd, 'database.json'),
      JSON.stringify({
        name: 'relief-local',
        compatibility_date: '2026-12-01',
        d1_databases: [
          {
            binding: 'DB',
            database_name: 'local',
            database_id: '11111111-1111-4111-8111-111111111111',
          },
        ],
      }),
    )
    writeFileSync(
      join(cwd, '.dev.vars'),
      [
        'APP_ENV=local',
        'SITE_ORIGIN=' + origin,
        'CONTACT_ENABLED=true',
        'CONTACT_HASH_KEY=' + secret,
        'TELEGRAM_BOT_TOKEN=' + token,
        'TELEGRAM_CHAT_ID=' + chat,
      ].join('\n'),
      { mode: 0o600 },
    )
    migrate()
    migrate()
    await start()
    return {
      setup,
      origin,
      calls,
      records,
      start,
      close,
      read(sql, ...args) {
        const state = join(cwd, 'state')
        for (const path of readdirSync(state, { recursive: true })) {
          if (!path.endsWith('.sqlite') || !path.includes('miniflare-D1DatabaseObject')) continue
          const db = new DatabaseSync(join(state, path), { readOnly: true })
          try {
            if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='contact_attempts'").get())
              return db.prepare(sql).all(...args)
          } finally {
            db.close()
          }
        }
        throw Error('Missing local database')
      },
      mode(value) {
        provider = value
      },
    }
  } catch (e) {
    await close()
    throw e
  }
}
