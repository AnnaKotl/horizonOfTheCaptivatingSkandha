const key = 'relief:locale-position'

export function rememberLocale(link: HTMLAnchorElement, target: HTMLElement, offset: number) {
  link.hash = target.id === 'top' && offset < 1 ? '' : target.id
  try {
    sessionStorage.setItem(key, JSON.stringify({ url: link.href, offset, time: Date.now() }))
  } catch {
    // The fragment still reaches the section when storage is unavailable.
  }
}
export function localePosition(target: HTMLElement | undefined) {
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
        return Math.max(0, position.offset)
    }
  } catch {
    return 0
  }
  return 0
}
