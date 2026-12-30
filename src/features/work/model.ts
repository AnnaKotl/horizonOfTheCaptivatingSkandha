export interface Frame {
  id: string
  device: 'phone' | 'tablet' | 'monitor' | 'laptop' | 'screen'
  src: string
  width: number
  height: number
  alt: string
  focusY: number | undefined
  note: string | undefined
}
export interface Study {
  name: string
  slug: string
  role: string
  credit: string
  headline: string
  paragraphs: { text: string; result: boolean }[]
  stack: string
  links: { href: string; label: string; logo: string }[]
  initial: string
  frames: Frame[]
  gallery: string[][]
  afterSelection: string | undefined
}
export interface Mosaic {
  name: string
  href: string
  slug: string
  id: string
  entries: {
    id: string
    first: string
    mobile: boolean
    scroll?: { next: string; threshold: number } | undefined
    step?: number | undefined
    full: Record<string, string>
    labels: Record<string, string>
    previews: { id: string; previews: { src: string; width: number }[] }[]
  }[]
}
