import { observeActions } from '../../src/browser/actions.ts'
let life
function grant() {
  life?.abort()
  life = new globalThis.AbortController()
  observeActions(() => globalThis.window.syntheticPermission === true, life.signal)
}
globalThis.window.addEventListener('permission', () => {
  life?.abort()
  if (globalThis.window.syntheticPermission) grant()
})
if (globalThis.window.syntheticPermission) grant()
