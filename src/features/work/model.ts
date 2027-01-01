export interface Frame {
  id: string
  device: 'phone' | 'tablet' | 'monitor' | 'laptop' | 'screen'
  src: string
  width: number
  height: number
  alt: string
  focusY: number | undefined
  screen: { left: number; top: number; width: number } | undefined
}
export interface Study {
  id: string
  name: string
  slug: string
  role: string
  credit: string
  headline: string
  paragraphs: { text: string; result: boolean }[]
  stack: string
  links: {
    href: string
    label: string
    logo: string
    ios: string | undefined
    android: string | undefined
  }[]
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
    order: number
    motion?: 'reveal' | 'pan' | undefined
    beat?: number | undefined
    first: string
    mobile: boolean
    scroll?: { next: string; threshold: number } | undefined
    step?: number | undefined
    full: Record<string, string>
    labels: Record<string, string>
    previews: { id: string; device: Frame['device']; previews: { src: string; width: number }[] }[]
  }[]
}
