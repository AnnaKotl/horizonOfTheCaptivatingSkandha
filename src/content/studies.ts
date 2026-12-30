import { fillValues, galleryOrder } from '../domain/portfolio'
import { casePath, type Locale } from '../domain/routes'
import type { Portfolio } from './schemas'
import manifest from './resources.json'

type Project = Portfolio['cases'][number]
function size(path: string) {
  const file = manifest.files[path as keyof typeof manifest.files]
  if (!file || !('width' in file)) throw Error('Missing image dimensions: ' + path)
  return file
}

export function studyContent(project: Project, locale: Locale) {
  const facts = Object.fromEntries(project.metrics.flatMap((m) => Object.entries(m.values)))
  const frames = project.frames.map((frame) => {
    const source = 'shared' in frame.sources ? frame.sources.shared : frame.sources[locale]
    const { width, height } = size(source.file)
    return {
      id: frame.id,
      alt: project.name + ' — ' + frame.alt[locale],
      device: frame.device,
      focusY: frame.focusY,
      note: frame.demo ? (locale === 'uk' ? 'Демодані' : 'Demo data') : undefined,
      src: '/' + source.file,
      width,
      height,
      previews: (source.previews ?? [])
        .map((file) => ({ src: '/' + file, width: size(file).width }))
        .sort((a, b) => a.width - b.width),
    }
  })
  const find = (id: string) => frames.find((f) => f.id === id)!
  const entries = project.entries
    .map((entry) => {
      const keys = [...entry.sequence, ...(entry.scroll ? [entry.scroll.next] : [])]
      return {
        ...entry,
        id: project.id + '-' + entry.id,
        previews: entry.sequence.map((key) => find(key)),
        labels: Object.fromEntries(keys.map((id) => [id, find(id).alt])),
        full: Object.fromEntries(keys.map((id) => [id, find(id).src])),
      }
    })
    .sort((a, b) => a.order - b.order)
  return {
    id: project.id,
    slug: project.slug,
    href: casePath(locale, project.slug),
    name: project.name,
    role: project.role,
    credit: project.credit,
    headline: project.headline[locale],
    paragraphs: project.paragraphs.map((p) => ({
      result: p.kind === 'result',
      text: fillValues(p.text[locale], locale, facts),
    })),
    stack: project.stack.join(', '),
    links: project.links.map((link) => ({
      label: typeof link.label === 'string' ? link.label : link.label[locale],
      href: typeof link.href === 'string' ? link.href : link.href[locale],
      logo: '/' + link.logo,
    })),
    frames,
    entries,
    initial: galleryOrder(project)[0]!,
    gallery: project.gallery,
    afterSelection: project.afterSelection,
  }
}
export type Study = ReturnType<typeof studyContent>
