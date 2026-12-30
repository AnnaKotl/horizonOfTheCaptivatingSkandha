export class Motion extends EventTarget {
  private system = matchMedia('(prefers-reduced-motion: reduce)')
  private away = false
  paused = false
  get matches() {
    return this.system.matches
  }
  constructor() {
    super()
    this.system.addEventListener('change', () => this.dispatchEvent(new Event('change')))
    const pause = () => {
      const next = this.away || document.hidden || !!document.querySelector('dialog[open]')
      if (this.paused === next) return
      this.paused = next
      this.dispatchEvent(new Event('pause'))
    }
    document.addEventListener('visibilitychange', pause)
    document.addEventListener('toggle', pause, true)
    window.addEventListener('pagehide', () => {
      this.away = true
      pause()
    })
    window.addEventListener('pageshow', () => {
      this.away = false
      pause()
    })
    pause()
  }
}
