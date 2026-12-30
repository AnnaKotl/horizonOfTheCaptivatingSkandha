import listing from './listing.txt?raw'
import { context, mix } from './pixels'
import { typing } from './timeline'

const rows = listing.split('\n')
const clock = typing(rows)
const keywords = /^(function|let|const|for|of|if|return|else|new|true|false)$/
const tokens = rows.map((code) =>
  Array.from(code.matchAll(/[a-zA-Z_]+|[0-9.]+|[^a-zA-Z_0-9.]+/g), (part) => {
    const word = part[0],
      start = part.index
    const tag = keywords.test(word)
      ? 'i'
      : /^[0-9.]/.test(word)
        ? 'span'
        : /[A-Za-z]/.test(word)
          ? code[start + word.length] === '('
            ? 'b'
            : 'em'
          : 'u'
    return { start, word, tag } as const
  }),
)
const colors = { i: '#d7aaf9', b: '#87baff', em: '#c1d1e9', span: '#ffc48c', u: '#93a1bb' }
export function stream(root: HTMLElement, signal: AbortSignal) {
  const src = root.querySelector<HTMLElement>('.source')!
  const editor = context(root.querySelector<HTMLCanvasElement>('.editor')!)
  editor.font = '600 17px ui-monospace,Menlo,Consolas,monospace'
  const total = rows.length,
    step = 10.5,
    left = 48
  const reel = document.createElement('div')
  reel.className = 'text'
  const caret = document.createElement('span')
  caret.textContent = '▏'
  const cells = [...tokens, ...tokens].map((parts) => {
    const row = document.createElement('div')
    row.className = 'line'
    for (const { tag, word } of parts) {
      const el = document.createElement(tag)
      el.textContent = word
      row.append(el)
    }
    reel.append(row)
    return row
  })
  src.append(reel)
  let last = -1,
    lastCount = -1,
    lastY = -1,
    base = 0,
    offsets: number[] = [],
    y = 0
  let priorBlink = false,
    hot = false
  function move() {
    reel.style.transform = 'translateY(' + (base - y) + 'px)'
  }
  function resize() {
    const h = src.clientHeight
    offsets = cells.map((c) => c.offsetTop)
    base = h * (h < 200 ? 0.76 : 0.86)
    if (last >= 0) {
      y = offsets[last]!
      move()
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(src)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    reel.remove()
  })
  resize()
  function write(pos: number, count: number) {
    const row = cells[pos]!
    for (const [i, { word, start }] of tokens[pos % total]!.entries()) {
      const cell = row.children[i]!,
        text = word.slice(0, Math.max(0, count - start))
      if (cell.textContent !== text) cell.textContent = text
    }
  }
  return (t: number, age: number, still: boolean) => {
    const { index, count, progress, blink } = clock.read(t, still)
    const pos = index + total
    const offset = mix(offsets[pos - 1]!, offsets[pos]!, progress)
    const current = cells[pos]!
    if (last !== pos) {
      if (last >= 0) {
        cells[last]!.classList.remove('hot')
        write(last, Infinity)
      }
      for (let i = total; i < cells.length; i++)
        cells[i]!.style.visibility = i > pos ? 'hidden' : 'visible'
      current.append(caret)
    }
    if (offset !== y) {
      y = offset
      move()
    }
    if (last !== pos || lastCount !== count) write(pos, count)
    if (last !== pos || blink !== priorBlink) caret.style.opacity = blink ? '1' : '0'
    if (last !== pos || hot !== age < 0.65) {
      hot = age < 0.65
      current.classList.toggle('hot', hot)
    }
    const baseline = 205 + (1 - progress) * 21
    if (last === pos && count === lastCount && blink === priorBlink && lastY === baseline) return
    last = pos
    lastCount = count
    lastY = baseline
    priorBlink = blink
    editor.clearRect(0, 0, 630, 210)
    editor.fillStyle = '#222e4c'
    editor.fillRect(0, baseline - 16, 630, 21)
    editor.fillStyle = '#36415a'
    editor.fillRect(left - 10, 0, 2, 210)
    for (let j = 10; j >= 0; j--) {
      const k = (index - j + total) % total,
        b = baseline - j * 21
      if (b <= 0 || b - 15 >= 210) continue
      editor.fillStyle = j ? '#707d9d' : '#d8defa'
      editor.fillText(String(k + 1).padStart(2, ' '), 6, b)
      const limit = j ? rows[k]!.length : count
      for (const { start, word, tag } of tokens[k]!) {
        if (start >= limit) break
        editor.fillStyle = colors[tag]
        for (let n = 0; n < word.length && n + start < limit; n++)
          editor.fillText(word[n]!, left + (start + n) * step, b)
      }
    }
    if (blink) {
      editor.fillStyle = '#ffcd91'
      editor.fillRect(left + count * step, baseline - 14, 6, 17)
    }
  }
}
