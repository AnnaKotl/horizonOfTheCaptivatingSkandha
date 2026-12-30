import type { Motion } from '../../browser/motion'

export function stage(root: HTMLElement, motion: Motion) {
  const panel = root.querySelector<HTMLElement>('.meeting')!
  const rows = Array.from(root.querySelectorAll<HTMLElement>('.contacts > *'))
  const wide = matchMedia('(min-width:940px) and (min-height:680px)')
  let hold = false,
    reveal = false
  function measure() {
    const next = wide.matches && !motion.matches && panel.offsetHeight <= innerHeight + 1
    if (hold === next) return
    if (hold) {
      const top = root.getBoundingClientRect().top
      if (top < 0 && -top <= root.offsetHeight - panel.offsetHeight + 1)
        scrollBy({ top, behavior: 'instant' })
    }
    hold = next
    root.toggleAttribute('data-pin', hold)
  }
  let previous = -1
  function update(offset: number, h: number) {
    if (offset <= -h || offset > h * 1.7) reveal = false
    const count =
      hold && !reveal
        ? Math.max(0, Math.min(rows.length, 1 + Math.floor((offset / h + 0.282) / 0.078)))
        : rows.length
    if (previous === count) return
    previous = count
    rows.forEach((row, i) => {
      const wait = i >= count
      if (row.hasAttribute('data-wait') === wait) return
      row.style.setProperty('--lag', (!wait && !reveal && offset >= -h * 0.055 ? i * 77 : 0) + 'ms')
      row.toggleAttribute('data-wait', wait)
    })
  }
  root.addEventListener('focusin', () => {
    reveal = true
    update(0, innerHeight)
  })
  return { panel, measure, update }
}
