import { locales, type Locale } from './routes.ts'

export const topicIds = ['vacancy', 'project', 'consultation'] as const
export type Topic = (typeof topicIds)[number]
export const limits = { replyTo: 180, message: 500 } as const
export interface Inquiry {
  locale: Locale
  topic?: Topic
  replyTo: string
  message: string
  website: string
}

export function isTopic(value: unknown): value is Topic {
  return topicIds.some((id) => value === id)
}

function reachable(value: string) {
  if (!value || value.length > limits.replyTo || /[\r\n]/.test(value)) return false
  if (/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(value) || /^@[\p{L}\p{N}_.-]{2,80}$/u.test(value))
    return true
  if (/^\+?[\d() .-]{7,26}$/.test(value)) return value.replace(/\D/g, '').length >= 7
  return (
    /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|wa\.me|linkedin\.com|instagram\.com)\/[^\s/?#]\S*$/i.test(
      value,
    ) ||
    /^(?:telegram|signal|whatsapp|viber|discord|instagram)[:\s]+@?[\w+.-][\w+.() -]{2,}$/i.test(
      value,
    )
  )
}

export function parseInquiry(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const data = input as Record<string, unknown>
  if (
    Object.keys(data).some(
      (key) => !['locale', 'topic', 'replyTo', 'message', 'website'].includes(key),
    )
  )
    return
  const locale = locales.find((id) => id === data.locale)
  const { topic, website } = data
  if (
    !locale ||
    (topic !== undefined && !isTopic(topic)) ||
    website !== '' ||
    typeof data.replyTo !== 'string' ||
    typeof data.message !== 'string'
  )
    return
  const replyTo = data.replyTo.trim(),
    message = data.message.trim()
  const fields = {
    replyTo: !replyTo
      ? 'required'
      : !reachable(replyTo) || /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(replyTo)
        ? 'invalid'
        : undefined,
    message:
      !/[^\s\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/u.test(message) ||
      /[\p{Cc}]/u.test(message.replace(/[\t\r\n]/g, '')) ||
      /[\p{Cs}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(message) ||
      message.length > limits.message
        ? 'invalid'
        : undefined,
  } as const
  if (fields.replyTo || fields.message) return { fields }
  const value: Inquiry = { replyTo, message, locale, website, ...(topic ? { topic } : {}) }
  return { value }
}
