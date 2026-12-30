import type { Inquiry } from '../../domain/contact'

export type Result = 'sent' | 'failed' | 'unknown' | 'replyTo' | 'message'

export async function send(value: Inquiry, key: string): Promise<Result> {
  if (!navigator.onLine) return 'failed'
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(value),
    })
    if ([400, 403, 404, 405, 409, 413, 415, 429].includes(response.status)) return 'failed'
    if (response.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return 'unknown'
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('code' in data)) return 'unknown'
    if (response.status === 200 && data.code === 'sent') return 'sent'
    if (
      response.status === 422 &&
      data.code === 'invalid' &&
      'field' in data &&
      (data.field === 'replyTo' || data.field === 'message')
    )
      return data.field
    if (!response.ok && data.code === 'failed') return 'failed'
  } catch {
    // The server may have accepted the request before the connection closed.
  }
  return 'unknown'
}
