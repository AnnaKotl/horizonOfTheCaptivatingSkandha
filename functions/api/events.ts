import { aggregate } from '../../src/domain/events.ts'
import type { Bindings } from '../../src/server/config.ts'
import { ingress, readBody, acceptsJson } from '../../src/server/input.ts'
import { allowed, countActions, type Permission } from '../../src/server/metrics.ts'

function reply(status: number) {
  return new Response(null, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      ...(status === 405 ? { Allow: 'POST' } : {}),
    },
  })
}
export function createEvents(permit?: Permission, now = Date.now): PagesFunction<Bindings> {
  const admit = ingress(60)
  return async ({ request, env }) => {
    try {
      if (request.method !== 'POST') return reply(405)
      const config = allowed(env, permit)
      if (!config) return reply(503)
      if (
        request.url !== config.origin + '/api/events' ||
        request.headers.get('Origin') !== config.origin
      )
        return reply(403)
      if (!admit(now())) return reply(429)
      if (!acceptsJson(request)) return reply(415)
      const input = await readBody(request, 2000, 2048)
      if (typeof input === 'number') return reply(input)
      const packet = aggregate(input.data)
      if (!packet) return reply(400)
      if (!allowed(env, permit)) return reply(503)
      return reply(await countActions(config.db, packet, now()))
    } catch {
      return reply(503)
    }
  }
}
export const onRequest = createEvents()
