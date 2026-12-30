import type { Motion } from './motion'
export function pulseOnEntry(action: HTMLElement, wave: HTMLElement, reduced: Motion) {
  const { signal } = reduced
  let animation: Animation | undefined
  function pulse(event?: PointerEvent) {
    if (reduced.matches || !wave.animate) return
    const box = action.getBoundingClientRect()
    const x = event ? event.clientX - box.left : box.width / 2
    const y = event ? event.clientY - box.top : box.height / 2
    animation?.cancel()
    animation = wave.animate(
      [
        {
          transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(.016)',
          opacity: 0.19,
        },
        { opacity: 0.17, offset: 0.23 },
        {
          transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(1)',
          opacity: 0,
        },
      ],
      { duration: 720, easing: 'cubic-bezier(.21,.62,.32,1)' },
    )
  }
  action.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') pulse(event)
  })
  action.addEventListener('focus', () => {
    if (action.matches(':focus-visible')) pulse()
  })
  const cancel = () => animation?.cancel()
  reduced.addEventListener('change', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  window.addEventListener('pagehide', cancel, { signal })
  const observer = new IntersectionObserver((entries) => {
    if (!entries.at(-1)?.isIntersecting) cancel()
  })
  observer.observe(action)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancel()
  })
  return pulse
}
