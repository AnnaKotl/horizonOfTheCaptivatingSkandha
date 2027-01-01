import { metadata, type Site } from '../domain/discovery.ts'
import type { Locale } from '../domain/routes.ts'
import { copy, profile } from './profile.ts'
import { privacyCopy } from './privacy.ts'
import career from './career.json' with { type: 'json' }

const current = career.find((stage) => stage.id === profile.currentRole)!
const profiles = profile.channels
  .filter((channel) => ['GitHub', 'LinkedIn'].includes(channel.name))
  .map((channel) => channel.href)
export type Subject = { name: string; slug: string; headline: string; description: string }
export function pageInfo(locale: Locale, site: Site, subject?: Subject | 'privacy') {
  const { name, intro } = copy[locale]
  const base = { locale, name }
  const privacy = privacyCopy[locale]
  if (subject === 'privacy')
    return metadata(
      {
        ...base,
        privatePage: true,
        title: privacy.title + ' — ' + name,
        description: privacy.description,
      },
      site,
      current.role,
      profiles,
    )
  if (!subject)
    return metadata(
      { ...base, title: name + ' — ' + profile.role, description: intro },
      site,
      current.role,
      profiles,
    )
  const { name: project, headline, description, slug } = subject
  return metadata(
    {
      ...base,
      subject: project,
      slug,
      title: project + ' — ' + headline + ' · ' + name,
      description,
    },
    site,
    current.role,
    profiles,
  )
}
