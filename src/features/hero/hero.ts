import { pulseOnEntry } from '../../browser/pulse'
import { flight } from './flight'
import type { Motion } from '../../browser/motion'
import { relief } from './relief'
export function hero(top: HTMLElement, reduced: Motion) {
  const action = top.querySelector('a')!
  const bloom = pulseOnEntry(action, action.querySelector('span')!, reduced)
  action.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') bloom(event)
  })
  relief(top, reduced)
  flight(top, reduced)
}
