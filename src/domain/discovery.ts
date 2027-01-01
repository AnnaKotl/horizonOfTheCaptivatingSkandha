import { home, privacy, casePath, type Locale } from './routes.ts'

export function settings(env: Record<string, string | undefined>) {
  const {
    BUILD_MODE: mode = 'closed',
    BUILD_ORIGIN: origin = '',
    INDEXABLE: flag = 'false',
    EVENTS_ENABLED: events = 'false',
  } = env
  if (
    events === 'false' &&
    (!env.APP_ENV || ['local', 'preview'].includes(env.APP_ENV)) &&
    !(mode === 'fixture' && env.APP_ENV === 'preview')
  ) {
    if (mode === 'closed' && !origin && flag === 'false') return { origin, indexable: false }
    if (
      mode === 'fixture' &&
      origin === 'https://portfolio.invalid' &&
      (flag === 'true' || flag === 'false')
    )
      return { origin, indexable: flag === 'true' }
  }
  throw Error('Unsupported static environment')
}
export type Site = ReturnType<typeof settings>
export function controls(routes: { kind: string; path: string }[], site: Site) {
  const urls = routes.filter((r) => site.indexable && r.kind !== 'privacy').map((r) => r.path)
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((path) => '<url><loc>' + site.origin + path + '</loc></url>').join('') +
    '</urlset>\n'
  const robots =
    'User-agent: *\nDisallow:\n' +
    (site.indexable ? 'Sitemap: ' + site.origin + '/sitemap.xml\n' : '')
  const headers = routes
    .map(
      ({ path }) =>
        '\n' +
        path +
        '\n  Cache-Control: no-cache\n' +
        (urls.includes(path) ? '  ! X-Robots-Tag\n' : ''),
    )
    .join('')
  return { robots, xml, headers }
}
export function serialize(graph: unknown) {
  return JSON.stringify(graph).replaceAll('<', '\\u003c')
}

export interface Summary {
  locale: Locale
  title: string
  description: string
  name: string
  slug?: string
  subject?: string
  privatePage?: boolean
}
export function metadata(page: Summary, site: Site, jobTitle: string, sameAs: string[]) {
  const { title, description, locale, name, slug, subject, privatePage } = page
  const address = (lang: Locale) =>
    site.origin + (slug ? casePath(lang, slug) : privatePage ? privacy(lang) : home(lang))
  const canonical = address(locale)
  const id = site.origin + '/#person'
  const person = { '@id': id, '@type': 'Person', name, jobTitle, sameAs }
  const data = {
    '@id': canonical + '#page',
    url: canonical,
    name: title,
    description,
    inLanguage: locale,
  }
  const graph = {
    '@context': 'https://schema.org',
    '@graph': privatePage
      ? [{ '@type': 'WebPage', ...data }]
      : [
          slug
            ? {
                '@type': 'WebPage',
                ...data,
                author: { '@id': id },
                about: { '@type': 'Thing', name: subject },
              }
            : { '@type': 'ProfilePage', ...data, mainEntity: { '@id': id } },
          person,
        ],
  }
  const image =
    '/og/' + locale + '-' + (slug ? 'case-' + slug : privatePage ? 'privacy' : 'home') + '.png'
  const robots = site.indexable && !privatePage ? 'index, follow' : 'noindex, nofollow'
  const og: Record<string, string> = { title, description, type: 'website' }
  if (site.origin)
    Object.assign(og, {
      url: canonical,
      image: site.origin + image,
      'image:type': 'image/png',
      'image:width': '1200',
      'image:height': '630',
      'image:alt': title,
    })
  const links = site.origin
    ? [
        { rel: 'canonical', href: canonical },
        ...(['uk', 'en', 'x-default'] as const).map((hreflang) => ({
          rel: 'alternate',
          hreflang,
          href: address(hreflang === 'en' ? 'en' : 'uk'),
        })),
      ]
    : []
  return { title, description, robots, og, links, image, graph }
}
