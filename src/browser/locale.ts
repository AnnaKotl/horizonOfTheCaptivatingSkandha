import type { CareerPosition } from '../features/career/stack'
import type { Reading } from '../features/approach/steps'
const key = 'relief:locale-position'

export function rememberLocale(
  link: HTMLAnchorElement,
  target: HTMLElement,
  offset: number,
  reading?: Reading,
  career?: CareerPosition,
) {
  link.hash = target.id === 'top' && offset < 1 ? '' : target.id
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ url: link.href, offset, reading, career, time: Date.now() }),
    )
  } catch {
    // The fragment still reaches the section when storage is unavailable.
  }
}
export function localePosition(target: HTMLElement | undefined): {
  offset: number
  reading?: Reading
  career?: CareerPosition
} {
  try {
    const raw = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (raw && target) {
      const position = JSON.parse(raw)
      if (
        position.url === location.href &&
        Date.now() - position.time < 15000 &&
        Number.isFinite(position.offset)
      )
        return {
          offset: Math.max(0, position.offset),
          reading: position.reading,
          career: position.career,
        }
    }
  } catch {
    return { offset: 0 }
  }
  return { offset: 0 }
}
