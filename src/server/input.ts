const maxBytes = 8192
export async function readBody(request: Request) {
  const length = request.headers.get('Content-Length')
  if (length !== null && !/^\d+$/.test(length)) return 400
  if (length !== null && Number(length) > maxBytes) return 413
  if (!request.body) return 400
  const reader = request.body.getReader()
  const buffer = new Uint8Array(maxBytes)
  let size = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maxBytes) {
        void reader.cancel().catch(() => {})
        return 413
      }
      buffer.set(chunk.value, size - chunk.value.byteLength)
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))
    return { data: JSON.parse(text) as unknown }
  } catch {
    return 400
  } finally {
    reader.releaseLock()
  }
}

// A bounded, per-isolate load shedder. The shared business limit lives in D1.
export function ingress() {
  let until = 0,
    total = 0
  return (now: number) => {
    if (now >= until) {
      until = now + 10000
      total = 0
    }
    return ++total <= 120
  }
}
