export const locales = ['uk', 'en'] as const
export type Locale = (typeof locales)[number]

export function localeSegment(locale: Locale) {
  if (!locales.includes(locale)) throw Error('Unknown locale')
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
  if (!/^[a-z][a-z0-9-]*$/.test(slug)) throw Error('Invalid slug')
  return home(locale) + 'cases/' + slug + '/'
}

export function privacy(locale: Locale) {
  return home(locale) + 'privacy/'
}

export function registry<T extends { ready?: boolean | undefined; slug: string }>(
  projects: readonly T[],
) {
  const routes = locales.flatMap((locale) => [
    { locale, kind: 'home' as const, path: home(locale) },
    { locale, kind: 'privacy' as const, path: privacy(locale) },
    ...projects
      .filter((p) => p.ready)
      .map((study) => ({
        locale,
        kind: 'case' as const,
        path: casePath(locale, study.slug),
        study,
      })),
  ])
  if (new Set(routes.map((r) => r.path)).size !== routes.length) throw Error('Repeated path')
  return routes
}
