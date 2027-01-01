import { parseInquiry } from '../../src/domain/contact.ts'
import { settings, type Bindings, type Runtime } from '../../src/server/config.ts'
import { allowed, confirmed } from '../../src/server/metrics.ts'
import { acceptsJson, readBody, ingress, sourceAddress } from '../../src/server/input.ts'
import { deliver } from '../../src/server/service.ts'

const keyPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/
function reply(
  status: number,
  code: 'sent' | 'failed' | 'unknown' | 'invalid' | 'conflict' | 'rejected',
  field?: 'message' | 'replyTo',
) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  })
  if (status === 405) headers.set('Allow', 'POST')
  return new Response(JSON.stringify({ code, field }), { status, headers })
}

export function createContact(runtime?: Runtime): PagesFunction<Bindings> {
  const admit = ingress()
  return async ({ request, env, waitUntil }) => {
    if (request.method !== 'POST') return reply(405, 'invalid')
    const config = settings(env, runtime)
    if (!config) return reply(503, 'failed')
    if (
      request.url !== config.origin + '/api/contact' ||
      request.headers.get('Origin') !== config.origin
    )
      return reply(403, 'invalid')
    const start = config.now()
    if (!admit(start)) return reply(429, 'failed')
    if (!acceptsJson(request)) return reply(415, 'invalid')
    const id = request.headers.get('Idempotency-Key') ?? ''
    const check = request.headers.get('Idempotency-Check')
    if (!keyPattern.test(id) || (check !== null && check !== '1')) return reply(400, 'invalid')
    const source = sourceAddress(request.headers.get('CF-Connecting-IP'))
    if (!source) return reply(503, 'failed')
    const input = await readBody(request)
    if (typeof input === 'number') return reply(input, 'invalid')
    const parsed = parseInquiry(input.data)
    if (!parsed) return reply(400, 'invalid')
    if (parsed.fields) return reply(422, 'invalid', parsed.fields.replyTo ? 'replyTo' : 'message')
    try {
      let permitted = false
      try {
        permitted = !!allowed(env, runtime?.permit)
      } catch {
        /* Delivery remains independent. */
      }
      const state = await deliver(
        config,
        source,
        id,
        parsed.value,
        check === '1',
        start,
        permitted
          ? (locale, at) => {
              const metrics = allowed(env, runtime?.permit)
              if (metrics) confirmed(metrics.db, locale, at, waitUntil)
            }
          : undefined,
      )
      switch (state) {
        case 'limited':
          return reply(429, 'failed')
        case 'conflict':
          return reply(409, 'conflict')
        case 'sent':
          return reply(200, 'sent')
        case 'failed':
          return reply(502, 'rejected')
        default:
          return reply(202, 'unknown')
      }
    } catch {
      return reply(503, 'failed')
    }
  }
}

export const onRequest = createContact()
