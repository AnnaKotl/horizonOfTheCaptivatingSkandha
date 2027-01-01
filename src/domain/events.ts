import { locales, type Locale } from './routes.ts'

export const cases = [
  'alpaca-expo',
  'bokko',
  'casa-natura',
  'caviar-berry',
  'echocode',
  'showroomer',
] as const
export const approaches = ['bokko', 'caviar-berry', 'echocode'] as const
export const channels = [
  'Email',
  'LinkedIn',
  'Telegram',
  'GitHub',
  'Instagram',
  'DOU',
  'Djinni',
] as const
export const maxActions = 8
export type Action = { locale: Locale } & (
  | { name: 'cta_click' | 'cv_download_click' | 'locale_change' }
  | { name: 'contact_click'; channel: (typeof channels)[number] }
  | { name: 'case_open'; caseId: (typeof cases)[number]; source: 'gallery' | 'approach' }
)
export function validAction(input: unknown): input is Action {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const data = input as Record<string, unknown>
  const size = Object.keys(data).length
  if (!locales.some((l) => l === data.locale)) return false
  switch (data.name) {
    case 'case_open':
      return (
        size === 4 &&
        cases.some((id) => data.caseId === id) &&
        (data.source === 'gallery' ||
          (data.source === 'approach' && approaches.some((id) => data.caseId === id)))
      )
    case 'contact_click':
      return size === 3 && channels.some((id) => data.channel === id)
    case 'cta_click':
    case 'cv_download_click':
    case 'locale_change':
      return size === 2
    default:
      return false
  }
}
export function aggregate(input: unknown) {
  if (
    !Array.isArray(input) ||
    input.length < 1 ||
    input.length > maxActions ||
    !input.every(validAction)
  )
    return
  const rows: { name: Action['name']; locale: Locale; dimension: string; total: number }[] = []
  for (const action of input) {
    const { locale, name } = action
    const dimension =
      action.name === 'case_open'
        ? action.caseId + '/' + action.source
        : action.name === 'contact_click'
          ? action.channel
          : ''
    const existing = rows.find(
      (r) => r.name === name && r.locale === locale && r.dimension === dimension,
    )
    if (existing) existing.total++
    else rows.push({ locale, name, dimension, total: 1 })
  }
  return { rows, count: input.length }
}
