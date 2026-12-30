export const locales = ['uk', 'en'] as const
export type Locale = (typeof locales)[number]

export function localeSegment(locale: Locale) {
  return locale === 'uk' ? undefined : locale
}

export function home(locale: Locale) {
  const segment = localeSegment(locale)
  return segment ? `/${segment}/` : '/'
}

export function alternate(locale: Locale): Locale {
  return locale === 'uk' ? 'en' : 'uk'
}

export function casePath(locale: Locale, slug: string) {
  return home(locale) + 'cases/' + slug + '/'
}
