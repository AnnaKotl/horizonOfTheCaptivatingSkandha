import { locales, type Locale } from './routes.ts'

interface Project {
  id: string
  slug: string
  paragraphs: { kind: string }[]
  metrics: { id: string }[]
  frames: { id: string; sources: Record<string, { previews?: string[] | undefined }> }[]
  gallery: string[][]
  afterSelection?: string | undefined
  entries: {
    id: string
    order: number
    first: string
    sequence: string[]
    mobile: boolean
    motion?: 'reveal' | 'pan' | undefined
    step?: number | undefined
    beat?: number | undefined
    scroll?: { next: string } | undefined
  }[]
}

function unique(values: string[], field: string) {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) throw new Error(`${field}: duplicate ${value}`)
    seen.add(value)
  }
  return seen
}

export function galleryOrder(
  project: Pick<Project, 'id' | 'gallery' | 'afterSelection'>,
  selected?: string,
) {
  const order = project.gallery.map((slot) =>
    selected && slot.includes(selected) ? selected : slot[0]!,
  )
  if (selected && !order.includes(selected))
    throw new Error(project.id + '.gallery: unknown ' + selected)
  const follow = project.afterSelection
  if (!follow || follow === selected) return order
  const frames = order.filter((key) => key !== follow)
  frames.splice(selected ? frames.indexOf(selected) + 1 : 1, 0, follow)
  return frames
}

export function checkProjects(
  projects: Project[],
  answers: { id: string; caseId?: string | undefined; metricId?: string | undefined }[],
) {
  unique(
    projects.map((p) => p.id),
    'cases.id',
  )
  unique(
    projects.map((p) => p.slug),
    'cases.slug',
  )
  unique(
    answers.map((a) => a.id),
    'approach.id',
  )
  unique(
    projects.flatMap((p) => p.entries.map((e) => String(e.order))),
    'entries.order',
  )
  for (const p of projects) {
    const ids = unique(
      p.frames.map((f) => f.id),
      p.id + '.frames',
    )
    const gallery = unique(p.gallery.flat(), p.id + '.gallery')
    unique(
      p.entries.map((e) => e.id),
      p.id + '.entries',
    )
    unique(
      p.metrics.map((m) => m.id),
      p.id + '.metrics',
    )
    if (!p.entries.some((e) => e.mobile)) throw new Error(p.id + '.entries: missing mobile entry')
    if (!p.paragraphs.some((x) => x.kind === 'result'))
      throw new Error(p.id + '.paragraphs: missing result')
    for (const id of gallery) if (!ids.has(id)) throw new Error(p.id + '.gallery: missing ' + id)
    for (const frame of p.frames) {
      if (!gallery.has(frame.id)) throw new Error(p.id + '.gallery: unused frame ' + frame.id)
      if (
        p.entries.some((e) => e.sequence.includes(frame.id)) &&
        Object.values(frame.sources).some((v) => !v.previews?.length)
      ) {
        throw new Error(p.id + '.' + frame.id + ': missing mosaic preview')
      }
    }
    if (
      p.afterSelection &&
      !p.gallery.some((slot) => slot.length === 1 && slot[0] === p.afterSelection)
    )
      throw new Error(p.id + '.afterSelection: missing dedicated slot')
    for (const entry of p.entries) {
      if (entry.sequence[0] !== entry.first)
        throw new Error(p.id + '.entries: missing initial frame ' + entry.first)
      const pair = entry.sequence.length === 2
      if (
        entry.motion === 'reveal'
          ? !pair || entry.step !== undefined
          : pair !== (entry.step !== undefined)
      )
        throw new Error(p.id + '.entries: invalid sequence timing')
      if (
        (entry.motion === 'pan' && pair) ||
        (entry.beat && !entry.step) ||
        (entry.scroll && entry.motion)
      )
        throw new Error(p.id + '.entries: conflicting motion')
      if (entry.scroll) {
        if (entry.sequence.length !== 1 || entry.first === entry.scroll.next)
          throw new Error(p.id + '.entries: invalid scroll')
        galleryOrder(p, entry.scroll.next)
      }
      for (const key of entry.sequence) galleryOrder(p, key)
    }
  }
  for (const answer of answers) {
    const project = projects.find((p) => p.id === answer.caseId)
    if (answer.caseId && !project) throw new Error(answer.id + '.caseId: unknown ' + answer.caseId)
    if (answer.metricId && !project?.metrics.some((m) => m.id === answer.metricId))
      throw new Error(answer.id + '.metricId: unknown ' + answer.metricId)
  }
}

interface Stage {
  id: string
  start: string
  end?: string | undefined
  previous?: string | undefined
  milestone?: true | undefined
  track: string
}
export function checkCareer(stages: Stage[], currentRole: string) {
  unique(
    stages.map((s) => s.id),
    'career.id',
  )
  const current = stages.find((s) => s.id === currentRole)
  if (!current || current.end || current.milestone)
    throw new Error('profile.currentRole: missing active role')
  for (const s of stages) {
    if (s.milestone && (s.end || s.previous))
      throw new Error(s.id + ': a milestone has no duration or predecessor')
    if (s.end && s.start > s.end) throw new Error(s.id + '.end: before start')
    if (!s.previous) continue
    const prior = stages.find((item) => item.id === s.previous)
    if (
      !prior ||
      prior.track !== s.track ||
      !prior.end ||
      prior.end > s.start ||
      prior.start >= s.start
    )
      throw new Error(s.id + '.previous: invalid predecessor ' + s.previous)
  }
}

type LocalText = Record<Locale, string>
interface Metric {
  id: string
  values: Record<string, number>
}

export function fillValues(text: string, locale: Locale, values: Record<string, number | string>) {
  return text.replace(/\{([^{}]+)\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw new Error('Unknown placeholder ' + key)
    const value = values[key]!
    return typeof value === 'number' ? value.toLocaleString(locale) : value
  })
}

interface AnswerLink {
  name: string
  slug: string
  href: string
  logo: string | undefined
}
export type AnswerPart = { kind: 'text' | 'strong'; text: string } | ({ kind: 'link' } & AnswerLink)

export function answerParts(
  line: string,
  locale: Locale,
  facts: Record<string, number | string>,
  link?: AnswerLink,
): AnswerPart[] {
  const parts: AnswerPart[] = []
  let strong = false
  for (const token of line.split(/(\*\*|\{case\})/)) {
    if (!token) continue
    if (token === '**') strong = !strong
    else if (token === '{case}' && link) parts.push({ kind: 'link', ...link })
    else parts.push({ kind: strong ? 'strong' : 'text', text: fillValues(token, locale, facts) })
  }
  if (strong) throw new Error('Unmatched emphasis in answer')
  return parts
}

function validateText(id: string, parts: LocalText[], values: Record<string, string | number>) {
  const keys = (text: string) =>
    [...text.matchAll(/\{([^{}]+)\}/g)]
      .map((match) => match[1])
      .sort()
      .join(',')
  for (const part of parts) {
    if (keys(part.uk) !== keys(part.en)) throw new Error(id + ': inconsistent translations')
    for (const locale of locales) {
      const result = fillValues(part[locale], locale, values)
      if (/[{}]/.test(result)) throw new Error(id + ': invalid placeholder')
    }
  }
}

interface Content {
  copy: Record<Locale, Record<string, string>>
  topics: { id: string }[]
  personal: { id: string; scenes: string[][]; frames: { id: string }[] }[]
  cases: { id: string; name: string; metrics: Metric[]; paragraphs: { text: LocalText }[] }[]
  approach: {
    id: string
    caseId?: string | undefined
    metricId?: string | undefined
    body: LocalText[]
  }[]
}

export function checkText(data: Content) {
  if (Object.keys(data.copy.uk).sort().join() !== Object.keys(data.copy.en).sort().join())
    throw new Error('copy: missing translation')
  unique(
    data.topics.map((t) => t.id),
    'topics.id',
  )
  unique(
    [...data.personal, ...data.cases].map((p) => p.id),
    'projects.id',
  )
  for (const item of data.personal) {
    const frames = unique(
      item.frames.map((f) => f.id),
      item.id + '.frames',
    )
    const slides = unique(item.scenes.flat(), item.id + '.scenes')
    if (frames.size !== slides.size || [...slides].some((id) => !frames.has(id)))
      throw new Error(item.id + '.scenes: expected each frame once')
  }
  for (const p of data.cases) {
    const names = unique(
      p.metrics.flatMap((m) => Object.keys(m.values)),
      p.id + '.metrics.values',
    )
    const facts = Object.fromEntries(p.metrics.flatMap((m) => Object.entries(m.values)))
    const paragraphs = p.paragraphs.map((part) => part.text)
    validateText(p.id, paragraphs, facts)
    const linked = data.approach
      .filter((a) => a.caseId === p.id && a.metricId)
      .flatMap((a) => a.body)
    for (const key of names) {
      if (![...paragraphs, ...linked].some((t) => t.uk.includes('{' + key + '}')))
        throw new Error(p.id + ': unused metric ' + key)
    }
  }
  for (const a of data.approach) {
    const project = data.cases.find((p) => p.id === a.caseId)
    const metric = project?.metrics.find((m) => m.id === a.metricId)
    for (const locale of locales) {
      const lines = a.body.map((part) => part[locale])
      for (const line of lines)
        answerParts(line, locale, project ? { case: project.name, ...metric?.values } : {})
      if ((lines.join('\n').match(/\{case\}/g)?.length ?? 0) !== (project ? 1 : 0))
        throw new Error(a.id + ': invalid case link count')
    }
    validateText(a.id, a.body, project ? { case: project.name, ...metric?.values } : {})
  }
}
