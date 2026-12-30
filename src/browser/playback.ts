import type { Motion } from './motion'

export function playback(
  root: HTMLElement,
  motion: Motion,
  delay: number,
  advance: () => Promise<void>,
  cancel: () => void,
  signal?: AbortSignal,
) {
  let seen = false,
    manual = false,
    timer = 0,
    pending = false
  const active = () => seen && !manual && !motion.matches && !motion.paused && !signal?.aborted
  function sync() {
    clearTimeout(timer)
    if (!active()) {
      if (pending) cancel()
      return
    }
    if (!pending)
      timer = window.setTimeout(async () => {
        pending = true
        try {
          await advance()
        } finally {
          pending = false
          sync()
        }
      }, delay)
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      seen = !!entry && entry.intersectionRatio >= 0.42
      sync()
    },
    { threshold: [0, 0.42] },
  )
  observer.observe(root)
  const options = signal ? { signal } : {}
  motion.addEventListener('change', sync, options)
  motion.addEventListener('pause', sync, options)
  signal?.addEventListener('abort', () => {
    observer.disconnect()
    sync()
  })
  return (stop: boolean) => {
    manual = stop
    sync()
  }
}
