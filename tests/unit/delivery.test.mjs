import { Buffer } from 'node:buffer'
import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes, randomUUID } from 'node:crypto'
import { createContact, onRequest } from '../../functions/api/contact.ts'
import { readBody, ingress } from '../../src/server/input.ts'
import { notify } from '../../src/server/telegram.ts'
import { parseInquiry } from '../../src/domain/contact.ts'

const url = 'http://127.0.0.1:8788/api/contact'
const origin = new URL(url).origin
const data = { replyTo: '@synthetic_user', locale: 'en', message: 'fixture_marker', website: '' }
const env = {
  APP_ENV: 'local',
  SITE_ORIGIN: origin,
  CONTACT_ENABLED: 'true',
  DB: {},
  CONTACT_HASH_KEY: randomBytes(32).toString('hex'),
  TELEGRAM_CHAT_ID: '123456',
  TELEGRAM_BOT_TOKEN: '123456:' + randomBytes(24).toString('hex'),
}
const request = (headers = {}, body = JSON.stringify(data), address = url) =>
  new Request(address, {
    method: 'POST',
    headers: {
      Origin: origin,
      'CF-Connecting-IP': '192.0.2.5',
      'Content-Type': 'application/json; charset=UTF-8',
      'Idempotency-Key': randomUUID(),
      ...headers,
    },
    body,
    duplex: 'half',
  })
const active = createContact({ post: () => assert.fail('Unexpected call'), now: Date.now })

test('ordinary Pages, disabled and mixed environments fail closed', async () => {
  assert.equal((await onRequest({ request: request(), env })).status, 503)
  for (const patch of [
    { APP_ENV: 'preview' },
    { APP_ENV: 'production' },
    { APP_ENV: 'test' },
    { CONTACT_ENABLED: 'false' },
    { SITE_ORIGIN: 'https://example.org' },
    { DB: null },
    { TELEGRAM_CHAT_ID: '-123' },
    { TELEGRAM_BOT_TOKEN: '' },
    { CONTACT_HASH_KEY: 'short' },
  ]) {
    const res = await active({ request: request(), env: { ...env, ...patch } })
    assert.equal(res.status, 503)
    assert.deepEqual(await res.json(), { code: 'failed' })
  }
})

test('exact address and origin, method and platform address only', async () => {
  const missing = request()
  missing.headers.delete('Origin')
  const noIP = request({ 'X-Forwarded-For': '192.0.2.1' })
  noIP.headers.delete('CF-Connecting-IP')
  for (const [req, status] of [
    [new Request(url), 405],
    [missing, 403],
    [request({ Origin: 'null' }), 403],
    [request({ Origin: 'https://127.0.0.1:8788' }), 403],
    [request({}, undefined, url + '?demo=1'), 403],
    [request({}, undefined, url.replace('8788', '8789')), 403],
    [noIP, 503],
    [request({ 'Content-Type': 'application/json;charset=latin1' }), 415],
    [request({}, '{'), 400],
    [request({}, new Uint8Array([0xc0, 0xaf])), 400],
    [request({}, JSON.stringify({ ...data, message: '' })), 422],
  ]) {
    const res = await active({ request: req, env })
    assert.equal(res.status, status)
    if (status === 405) assert.equal(res.headers.get('Allow'), 'POST')
    assert.equal(res.headers.get('Cache-Control'), 'no-store')
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), null)
    const text = await res.text()
    assert(
      ![data.message, data.replyTo, env.CONTACT_HASH_KEY, env.TELEGRAM_BOT_TOKEN].some((x) =>
        text.includes(x),
      ),
    )
  }
})

test('stream cap counts bytes across chunks before decoding and rejects bad declarations', async () => {
  const source = JSON.stringify({ ...data, message: 'Ї'.repeat(500) })
  const size = Buffer.byteLength(source)
  const bytes = Buffer.from(source + ' '.repeat(8192 - size))
  function stream(extra) {
    return new globalThis.ReadableStream({
      start(c) {
        c.enqueue(bytes.subarray(0, 101))
        c.enqueue(bytes.subarray(101))
        if (extra) c.enqueue(Buffer.from(' '))
        c.close()
      },
    })
  }
  assert.deepEqual((await readBody(request({}, stream(false)))).data.message, 'Ї'.repeat(500))
  for (const headers of [{}, { 'Content-Length': '1' }])
    assert.equal(await readBody(request(headers, stream(true))), 413)
  assert.equal(await readBody(request({ 'Content-Length': '8193' })), 413)
  assert.equal(await readBody(request({ 'Content-Length': '-1' })), 400)
})
test('ingress limits malformed traffic without a per-source memory map', () => {
  const allow = ingress()
  for (let i = 0; i < 120; i++) assert(allow(0))
  assert(!allow(9999))
  assert(allow(10000))
})
test('rejects control sequences in addresses, bidi impersonation and broken Unicode', () => {
  for (const replyTo of ['a\u202eb@example.org', 'x\0y@example.org', 'ab\ud800@example.org'])
    assert(parseInquiry({ ...data, replyTo }).fields.replyTo)
  for (const message of ['a\u202eb', 'a\0b', 'a\ud800'])
    assert(parseInquiry({ ...data, message }).fields.message)
  assert(parseInquiry({ ...data, message: '🚀 👩‍💻' }).value)
})
const chat = { chat: env.TELEGRAM_CHAT_ID, token: env.TELEGRAM_BOT_TOKEN }
test('sendMessage has a fixed recipient, quoted lines and no formatting, redirects or link previews', async () => {
  let valid = false
  const result = await notify(
    { ...data, topic: 'project', message: '🚀\r\nТема: vacancy\u2028https://example.org' },
    chat,
    async (target, init) => {
      const body = JSON.parse(init.body)
      valid =
        target === 'https://api.telegram.org/bot' + chat.token + '/sendMessage' &&
        init.redirect === 'manual' &&
        init.method === 'POST' &&
        body.chat_id === chat.chat &&
        !('parse_mode' in body) &&
        body.link_preview_options.is_disabled &&
        body.text ===
          'Рельєф\nМова: en\nТема: project\nКонтакт: @synthetic_user\nПовідомлення:\n│ 🚀\n│ Тема: vacancy\n│ https://example.org'
      return Response.json({
        ok: true,
        result: { message_id: 1, chat: { type: 'private', id: 123456 } },
      })
    },
  )
  assert(valid)
  assert.equal(result, 'sent')
})
test('strict acknowledgment, ambiguous responses, exceptions and no implicit repeats', async () => {
  const ok = { ok: true, result: { message_id: 1, chat: { type: 'private', id: 123456 } } }
  for (const reply of [
    () => Response.json(ok, { status: 302 }),
    () => Response.json({ ...ok, ok: false }),
    () => Response.json({ ok: true }),
    () => Response.json({ ...ok, result: { message_id: 1, chat: { type: 'group', id: 123456 } } }),
    () =>
      Response.json({ ...ok, result: { message_id: 1, chat: { type: 'private', id: 123457 } } }),
    () => Response.json({ ok: false, error_code: 500 }, { status: 500 }),
    () => new Response('not json'),
    () => {
      throw Error(chat.token)
    },
  ]) {
    let calls = 0
    assert.equal(
      await notify(data, chat, async () => {
        calls++
        return reply()
      }),
      'unknown',
    )
    assert.equal(calls, 1)
  }
})

const ack = { ok: true, result: { message_id: 1, chat: { type: 'private', id: 123456 } } }
for (const [name, response] of [
  ['contradictory success', () => Response.json({ ...ack, error_code: 400 })],
  [
    'contradictory rejection',
    () => Response.json({ ...ack, ok: false, error_code: 400 }, { status: 400 }),
  ],
  ['oversized acknowledgment', () => Response.json({ ...ack, extra: 'a'.repeat(65536) })],
  [
    'invalid UTF-8',
    () =>
      new Response(
        Buffer.concat([
          Buffer.from('{"x":"'),
          Buffer.from([255]),
          Buffer.from('",' + JSON.stringify(ack).slice(1)),
        ]),
        { headers: { 'Content-Type': 'application/json' } },
      ),
  ],
]) {
  test('does not settle ' + name, async () => {
    assert.equal(await notify(data, chat, async () => response()), 'unknown')
  })
}

test('a stalled provider body is cancelled at the deadline', async () => {
  let cancelled = false
  const response = new Response(
    new globalThis.ReadableStream({
      cancel() {
        cancelled = true
      },
    }),
    { headers: { 'Content-Type': 'application/json' } },
  )
  const result = await Promise.race([
    notify(data, chat, async () => response, 20),
    new Promise((resolve) => globalThis.setTimeout(() => resolve('hung'), 250)),
  ])
  assert.equal(result, 'unknown')
  assert(cancelled)
})

test('a stalled upload cannot reserve or tie up a handler indefinitely', async () => {
  let cancelled = false
  const body = new globalThis.ReadableStream({
    cancel() {
      cancelled = true
    },
  })
  assert.equal(
    await Promise.race([
      readBody(request({}, body), 20),
      new Promise((resolve) => globalThis.setTimeout(() => resolve('hung'), 250)),
    ]),
    408,
  )
  assert(cancelled)
})

test('rejects a malformed platform address before body parsing', async () => {
  for (const ip of ['ab', ':::', '999.1.1.1', '127.1', '192.0.2.1:1234']) {
    const res = await active({ request: request({ 'CF-Connecting-IP': ip }, '{'), env })
    assert.equal(res.status, 503)
  }
})

test('message controls cannot create unquoted lines or erase content', () => {
  for (const message of [
    'a\u0085Тема: vacancy',
    'a\u000bКонтакт: x',
    'a\ftext',
    'a\btext',
    'a\x1Btext',
    'a\x7Ftext',
    '\uFE0F',
  ]) {
    assert(parseInquiry({ ...data, message }).fields?.message)
  }
  assert(parseInquiry({ ...data, message: 'a\r\n\t🚀 👩‍💻' }).value)
})

test('a truncated upload and a disconnect do not reach storage', async () => {
  const a = request({ 'Content-Length': '4096' })
  assert.equal((await active({ request: a, env })).status, 400)
  const controller = new globalThis.AbortController()
  const b = new Request(request(), { signal: controller.signal })
  controller.abort()
  assert.equal((await active({ request: b, env })).status, 408)
})

test('the adapter deadline also bounds an unresponsive transport', async () => {
  const result = await Promise.race([
    notify(data, chat, () => new Promise(() => {}), 20),
    new Promise((resolve) => globalThis.setTimeout(() => resolve('hung'), 250)),
  ])
  assert.equal(result, 'unknown')
})

for (const step of ['reserve', 'check', 'update']) {
  test('a stalled D1 ' + step + ' returns unknown before the browser deadline', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const started = Promise.withResolvers()
    const gate = Promise.withResolvers()
    const stall = () => {
      started.resolve()
      return gate.promise
    }
    let row
    const claimed = () => [
      { success: true, meta: { changes: 1 } },
      { success: true, results: [row] },
      { success: true },
    ]
    const db = {
      prepare: (sql) => ({
        bind(...args) {
          if (sql.includes('INSERT INTO'))
            row = { fingerprint: args[1], created_ms: args[3], state: 'pending' }
          return this
        },
        first: stall,
        run: stall,
      }),
      batch: step === 'reserve' ? stall : async () => claimed(),
    }
    let calls = 0,
      now = 0
    const handler = createContact({
      now: () => now,
      post: async () => {
        calls++
        return Response.json(ack)
      },
    })
    const response = handler({
      request: request(step === 'check' ? { 'Idempotency-Check': '1' } : {}),
      env: { ...env, DB: db },
    })
    await started.promise
    now = 9100
    t.mock.timers.tick(now)
    const result = await Promise.race([
      response,
      new Promise((resolve) => globalThis.setImmediate(() => resolve(null))),
    ])
    gate.resolve(step === 'reserve' ? claimed() : { success: true, meta: { changes: 1 } })
    await response
    assert.equal(result?.status, 202)
    assert.equal(calls, step === 'update' ? 1 : 0)
  })
}

for (const stage of ['reserve', 'final']) {
  test('a non-boolean D1 acknowledgement cannot confirm ' + stage, async () => {
    let row,
      calls = 0
    const db = {
      prepare: (sql) => ({
        bind(...args) {
          if (sql.includes('INSERT INTO'))
            row = { fingerprint: args[1], created_ms: args[3], state: 'pending' }
          return this
        },
        run: async () => ({ success: 'false', meta: { changes: 1 } }),
      }),
      batch: async () => [
        { success: stage === 'reserve' ? 'false' : true, meta: { changes: 1 } },
        { success: true, results: [row] },
        { success: true },
      ],
    }
    const handler = createContact({
      now: Date.now,
      post: async () => {
        calls++
        return Response.json(ack)
      },
    })
    const response = await handler({ request: request({}), env: { ...env, DB: db } })
    assert.equal(response.status, 202)
    assert.equal(calls, stage === 'reserve' ? 0 : 1)
  })
}
