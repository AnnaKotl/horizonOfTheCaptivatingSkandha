import { navigation } from './navigation'
import { hero } from '../features/hero/hero'
import { Motion } from './motion'
const reduced = new Motion()
const header = document.querySelector('header')
const top = document.getElementById('top')
if (header) navigation(header, reduced)
if (top) hero(top, reduced)
const flash = document.querySelector<HTMLElement>('.flash')
if (
  flash &&
  !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
) {
  const life = new AbortController()
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      near.disconnect()
      void import('../features/flash/window')
        .then((module) => module.mount(flash, reduced, life))
        .catch(() => life.abort())
    },
    { rootMargin: '650px 0px' },
  )
  near.observe(flash)
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) {
      near.disconnect()
      life.abort()
    }
  })
}
