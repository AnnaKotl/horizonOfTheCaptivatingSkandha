import { record } from './actions'
import type { PersonalPosition } from '../features/personal/personal'
import type { CareerPosition } from '../features/career/stack'
import type { Reading } from '../features/approach/steps'
const key = 'relief:locale-position'

interface SectionState {
  windowTop?: number | undefined
  atEnd?: boolean | undefined
  reading?: Reading | undefined
  career?: CareerPosition | undefined
  personal?: PersonalPosition | undefined
}
export function rememberLocale(
  link: HTMLAnchorElement,
  target: HTMLElement,
  offset: number,
  state: SectionState,
) {
  link.hash = target.id === 'top' && offset < 1 ? '' : target.id
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ url: link.href, offset, ...state, time: Date.now() }),
    )
  } catch {
    // The fragment still reaches the section when storage is unavailable.
  }
}
export function localePosition(target: HTMLElement | undefined): SectionState & { offset: number } {
  try {
    const raw = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (
      raw &&
      (target ||
        (!location.hash &&
          (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type ===
            'navigate'))
    ) {
      const position = JSON.parse(raw)
      if (
        position.url === location.href &&
        Date.now() - position.time < 15000 &&
        Number.isFinite(position.offset)
      ) {
        record?.({ name: 'locale_change', locale: document.documentElement.lang })
        if (!target) return { offset: 0 }
        return {
          offset: Math.max(0, position.offset),
          windowTop: Number.isFinite(position.windowTop) ? position.windowTop : undefined,
          atEnd: position.atEnd === true,
          reading: position.reading,
          career: position.career,
          personal: position.personal,
        }
      }
    }
  } catch {
    return { offset: 0 }
  }
  return { offset: 0 }
}
