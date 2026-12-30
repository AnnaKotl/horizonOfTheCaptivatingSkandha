import { flight } from './flight'
import type { Motion } from '../../browser/motion'
import { relief } from './relief'
export function hero(top: HTMLElement, reduced: Motion) {
  const action = top.querySelector('a')!
  const wave = action.querySelector('span')!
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
          transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(0)',
          opacity: 0.19,
        },
        {
          transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(1)',
          opacity: 0,
        },
      ],
      { duration: 720, easing: 'cubic-bezier(.22,.75,.2,1)' },
    )
  }
  action.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') pulse(event)
  })
  action.addEventListener('focus', () => {
    if (action.matches(':focus-visible')) pulse()
  })
  const cancel = () => animation?.cancel()
  reduced.addEventListener('change', cancel)
  document.addEventListener('visibilitychange', cancel)
  window.addEventListener('pagehide', cancel)
  new IntersectionObserver((entries) => {
    if (!entries.at(-1)?.isIntersecting) cancel()
  }).observe(action)
  relief(top, reduced)
  flight(top, reduced)
}
