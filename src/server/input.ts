// Both HTTP boundaries enforce the limit on decoded bytes, including chunked bodies.
export async function readJson(message: Request | Response, maxBytes: number, signal: AbortSignal) {
  if (signal.aborted) return 408
  const length = message.headers.get('Content-Length')
  if (length !== null && !/^\d+$/.test(length)) return 400
  if (length !== null && Number(length) > maxBytes) {
    void message.body?.cancel().catch(() => {})
    return 413
  }
  if (!message.body || message.body.locked) return 400
  const reader = message.body.getReader()
  const cancel = () => {
    void reader.cancel().catch(() => {})
  }
  signal.addEventListener('abort', cancel, { once: true })
  const buffer = new Uint8Array(maxBytes)
  let size = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (signal.aborted) return 408
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maxBytes) {
        cancel()
        return 413
      }
      buffer.set(chunk.value, size - chunk.value.byteLength)
    }
    if (length !== null && !message.headers.has('Content-Encoding') && size !== Number(length))
      return 400
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))
    return { data: JSON.parse(text) as unknown }
  } catch {
    return signal.aborted ? 408 : 400
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

export function acceptsJson(request: Request) {
  return (
    /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(
      request.headers.get('Content-Type') ?? '',
    ) && !request.headers.has('Content-Encoding')
  )
}

export async function readBody(request: Request, timeout = 5000, maxBytes = 8192) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (request.signal.aborted) return 408
  request.signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, timeout)
  try {
    return await readJson(request, maxBytes, controller.signal)
  } finally {
    clearTimeout(timer)
    request.signal.removeEventListener('abort', abort)
  }
}

// Only canonical platform addresses participate in the rolling source quota.
export function sourceAddress(raw: string | null) {
  if (!raw || !/^[\da-f:.]{2,45}$/i.test(raw)) return
  if (!raw.includes(':')) {
    const octets = raw.split('.')
    if (
      octets.length === 4 &&
      octets.every((n) => /^(?:0|[1-9]\d{0,2})$/.test(n) && Number(n) <= 255)
    )
      return raw
    return
  }
  try {
    const ip = new URL('http://[' + raw + ']/').hostname.slice(1, -1)
    const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(ip)
    if (!mapped) return ip
    return mapped
      .slice(1)
      .flatMap((pair) => {
        const word = Number.parseInt(pair, 16)
        return [word >> 8, word & 255]
      })
      .join('.')
  } catch {
    return
  }
}

// A bounded, per-isolate load shedder. The shared business limit lives in D1.
export function ingress(limit = 120) {
  let until = 0,
    total = 0
  return (now: number) => {
    if (now >= until) {
      until = now + 10000
      total = 0
    }
    return ++total <= limit
  }
}
