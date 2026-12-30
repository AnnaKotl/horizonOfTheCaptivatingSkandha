import type { Locale } from '../domain/routes'
import type { Portfolio } from './schemas'
import manifest from './resources.json'

function size(path: string) {
  const file = manifest.files[path as keyof typeof manifest.files]
  if (!file || !('width' in file)) throw Error('Missing image dimensions: ' + path)
  return file
}

type Frame = Portfolio['personal'][number]['frames'][number]
export function frameImage(frame: Frame, locale: Locale) {
  const source = 'shared' in frame.sources ? frame.sources.shared : frame.sources[locale]
  const { width, height } = size(source.file)
  return {
    id: frame.id,
    alt: frame.alt[locale],
    src: '/' + source.file,
    width,
    height,
    previews: (source.previews ?? [])
      .map((file) => ({ src: '/' + file, width: size(file).width }))
      .sort((a, b) => a.width - b.width),
  }
}
