import type { Inquiry } from '../../domain/contact'

export type Result = 'sent' | 'failed' | 'unknown' | 'replyTo' | 'message'

// Only unresolved versions survive edits. The form itself owns the current text.
export type Attempts = Map<string, { key: string; locale: Inquiry['locale'] }>

export async function send(value: Inquiry, attempts: Attempts): Promise<Result> {
  try {
    const bytes = new TextEncoder().encode(
      JSON.stringify([value.topic ?? null, value.replyTo, value.message]),
    )
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    const id = btoa(String.fromCharCode(...new Uint8Array(hash)))
    const prior = attempts.get(id)
    const attempt = prior ?? { key: crypto.randomUUID(), locale: value.locale }
    const result = await request({ ...value, locale: attempt.locale }, attempt.key, !!prior)
    if (result === 'unknown') attempts.set(id, attempt)
    else if (result === 'sent') attempts.clear()
    else attempts.delete(id)
    return result
  } catch {
    // Never fall back to a fresh key if an older lookup cannot be completed.
    return attempts.size ? 'unknown' : 'failed'
  }
}

async function request(value: Inquiry, key: string, checking: boolean): Promise<Result> {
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
    if (response.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return 'unknown'
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('code' in data)) return 'unknown'
    const keys = Object.keys(data)
    if (keys.length !== 1 && !(response.status === 422 && keys.length === 2 && 'field' in data))
      return 'unknown'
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
    if ([400, 403, 405, 408, 413, 415].includes(response.status) && data.code === 'invalid')
      return 'failed'
    if ([429, 503].includes(response.status) && data.code === 'failed') return 'failed'
  } catch {
    // The server may have accepted the request before the connection closed.
  }
  return 'unknown'
}
