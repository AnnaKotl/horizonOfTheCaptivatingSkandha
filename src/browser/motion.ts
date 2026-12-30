export class Motion extends EventTarget {
  private life = new AbortController()
  readonly signal = this.life.signal
  destroy() {
    this.paused = true
    this.life.abort()
    this.dispatchEvent(new Event('pause'))
  }
  private system = matchMedia('(prefers-reduced-motion: reduce)')
  private away = false
  paused = false
  get matches() {
    return this.system.matches
  }
  constructor() {
    super()
    this.system.addEventListener('change', () => this.dispatchEvent(new Event('change')), {
      signal: this.signal,
    })
    const pause = () => {
      const next = this.away || document.hidden || !!document.querySelector('dialog[open]')
      if (this.paused === next) return
      this.paused = next
      this.dispatchEvent(new Event('pause'))
    }
    document.addEventListener('visibilitychange', pause, { signal: this.signal })
    document.addEventListener('toggle', pause, { capture: true, signal: this.signal })
    window.addEventListener(
      'pagehide',
      () => {
        this.away = true
        pause()
      },
      { signal: this.signal },
    )
    window.addEventListener(
      'pageshow',
      () => {
        this.away = false
        pause()
      },
      { signal: this.signal },
    )
    pause()
  }
}
