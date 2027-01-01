import type { Inquiry } from '../../domain/contact'

export type Result = 'sent' | 'failed' | 'unknown' | 'replyTo' | 'message'

export async function send(value: Inquiry, key: string, checking: boolean): Promise<Result> {
  // A refusal to check cannot settle the outcome of an earlier POST.
  const unavailable = checking ? 'unknown' : 'failed'
  if (!navigator.onLine) return unavailable
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      mode: 'same-origin',
      // With no-referrer, Gecko and WebKit send Origin: null on same-origin POST.
      referrerPolicy: 'origin',
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        ...(checking ? { 'Idempotency-Check': '1' } : {}),
      },
      body: JSON.stringify(value),
    })
    if (response.status === 409) return 'unknown'
    if ([400, 403, 404, 405, 413, 415, 429].includes(response.status)) return unavailable
    if (response.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return 'unknown'
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('code' in data)) return 'unknown'
    if (response.status === 200 && data.code === 'sent') return 'sent'
    if (response.status === 502 && data.code === 'rejected') return 'failed'
    if (checking) return 'unknown'
    if (
      response.status === 422 &&
      data.code === 'invalid' &&
      'field' in data &&
      (data.field === 'replyTo' || data.field === 'message')
    )
      return data.field
    if (response.status === 503 && data.code === 'failed') return 'failed'
  } catch {
    // The server may have accepted the request before the connection closed.
  }
  return 'unknown'
}
