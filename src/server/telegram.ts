import type { Inquiry } from '../domain/contact.ts'

export type Transport = (url: string, options: RequestInit) => Promise<Response>
export interface Recipient {
  token: string
  chat: string
}

function compose(value: Inquiry) {
  const lines = ['Рельєф', 'Мова: ' + value.locale]
  if (value.topic) lines.push('Тема: ' + value.topic)
  lines.push('Контакт: ' + value.replyTo, 'Повідомлення:')
  return lines
    .concat(value.message.split(/\r\n|[\r\n\u2028\u2029]/u).map((line) => '│ ' + line))
    .join('\n')
}

export async function notify(
  value: Inquiry,
  recipient: Recipient,
  post: Transport,
  timeout = 5500,
) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await post('https://api.telegram.org/bot' + recipient.token + '/sendMessage', {
      method: 'POST',
      // Compatibility date 2026-12-01 does not support redirect: error.
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: recipient.chat,
        text: compose(value),
        link_preview_options: { is_disabled: true },
      }),
    })
    if (!/^application\/json(?:;|$)/i.test(response.headers.get('Content-Type') ?? ''))
      return 'unknown'
    const body = await response.json<{
      ok?: boolean
      error_code?: number
      result?: { message_id?: number; chat?: { id?: number; type?: string } }
    }>()
    if (controller.signal.aborted) return 'unknown'
    if (
      response.status === 200 &&
      body?.ok === true &&
      Number.isSafeInteger(body.result?.message_id) &&
      Number(body.result?.message_id) > 0 &&
      body.result?.chat?.type === 'private' &&
      Number.isSafeInteger(body.result.chat.id) &&
      String(body.result.chat.id) === recipient.chat
    )
      return 'sent'
    if (
      response.status >= 400 &&
      response.status < 500 &&
      body?.ok === false &&
      body.error_code === response.status
    )
      return 'failed'
  } catch {
    // Never propagate the token-bearing URL or bot response.
  } finally {
    clearTimeout(timer)
  }
  return 'unknown'
}
