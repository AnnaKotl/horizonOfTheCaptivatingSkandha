import { pulseOnEntry } from '../../browser/pulse'
import type { Motion } from '../../browser/motion'
import { isTopic, limits, parseInquiry, type Inquiry, type Topic } from '../../domain/contact'
import { send, type Result } from './delivery'
import { streams } from './receipt'

const marker = 'relief:sent'
interface Attempt {
  key: string
  value: Inquiry
}

export interface Draft {
  topic?: Topic
  replyTo?: string
  message?: string
  height?: string
  attempt?: Attempt | undefined
  pending?: Promise<Result> | undefined
  status?: Result | undefined
  invalid?: boolean
}

function copyAddress(root: HTMLElement, motion: Motion) {
  const button = root.querySelector<HTMLButtonElement>('#copy')!
  const status = root.querySelector<HTMLElement>('.copy-result')!
  const address = root.querySelector('address b')!
  let timer = 0
  button.hidden = !navigator.clipboard?.writeText
  button.onclick = async () => {
    clearTimeout(timer)
    status.textContent = ''
    try {
      await navigator.clipboard.writeText(address.textContent!)
      if (motion.signal.aborted) return
      status.textContent = status.dataset.copied!
      timer = window.setTimeout(() => {
        status.textContent = ''
      }, 2400)
    } catch {
      if (!motion.signal.aborted) window.getSelection()?.selectAllChildren(address)
    }
  }
  motion.signal.addEventListener('abort', () => clearTimeout(timer))
}

export function mount(root: HTMLElement, motion: Motion, draft: Draft) {
  const card = root.querySelector<HTMLElement>('#inquiry')!
  const form = card.querySelector('form')!
  const receipt = card.querySelector<HTMLElement>('.receipt')!
  const reply = form.querySelector<HTMLInputElement>('#reach')!
  const note = form.querySelector('textarea')!
  const trap = form.querySelector<HTMLInputElement>('[name=website]')!
  const submit = form.querySelector<HTMLButtonElement>('#review')!
  const label = submit.querySelector('span')!
  const status = form.querySelector<HTMLElement>('[role=status]')!
  const buttons = form.querySelectorAll('button[data-topic]')
  const count = form.querySelector('#limit')!
  const hint = form.querySelector<HTMLElement>('#question-note')!
  const signal = motion.signal
  let shake: Animation | undefined
  copyAddress(root, motion)
  try {
    const saved = sessionStorage.getItem(marker)
    if (saved === 'none' || isTopic(saved)) {
      draft.status = 'sent'
      if (isTopic(saved)) draft.topic = saved
    }
  } catch {
    /* Session storage is optional. */
  }
  function choose() {
    for (const button of buttons) {
      const active = button.getAttribute('data-topic') === draft.topic
      button.setAttribute('aria-pressed', String(active))
      if (active) root.dataset.tone = button.getAttribute('data-color')!
    }
    for (const node of form.querySelectorAll<HTMLElement>('[data-for]'))
      node.setAttribute('aria-hidden', String(node.dataset.for !== (draft.topic ?? '')))
  }
  function tally() {
    count.textContent = note.value.length >= 400 ? note.value.length + ' / ' + limits.message : ''
  }
  function error(field: HTMLInputElement | HTMLTextAreaElement, code?: 'required' | 'invalid') {
    const feedback = form.querySelector<HTMLElement>('#' + field.id + '-error')!
    if (code) field.setAttribute('aria-invalid', 'true')
    else field.removeAttribute('aria-invalid')
    feedback.textContent = code
      ? feedback.dataset[code === 'required' ? 'missing' : 'invalid']!
      : ''
  }
  function parse() {
    return parseInquiry({
      locale: document.documentElement.lang,
      topic: draft.topic,
      replyTo: reply.value,
      message: note.value,
      website: trap.value,
    })
  }
  function validate() {
    const parsed = parse()
    error(reply, parsed?.fields?.replyTo)
    error(note, parsed?.fields?.message)
    draft.invalid = !!parsed?.fields
    return parsed
  }
  function changed() {
    root.toggleAttribute('data-draft', !!(draft.topic || reply.value || note.value))
    draft.replyTo = reply.value
    draft.message = note.value
    status.textContent = ''
    draft.status = undefined
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const topic = button.getAttribute('data-topic')
      if (draft.pending || topic === draft.topic || !isTopic(topic)) return
      draft.topic = topic
      changed()
      choose()
      if (!motion.matches)
        hint.animate(
          [
            { opacity: 0.3, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 250 },
        )
    })
  }
  for (const field of [reply, note]) {
    field.oninput = () => {
      changed()
      error(field)
      tally()
    }
    field.onblur = () => {
      if (field.value.trim() && !draft.pending) {
        const parsed = parse()
        error(field, parsed?.fields?.[field === reply ? 'replyTo' : 'message'])
      }
    }
  }
  const ping = pulseOnEntry(submit, submit.querySelector('i')!, motion)
  motion.addEventListener('change', () => {
    if (motion.matches) for (const a of card.getAnimations({ subtree: true })) a.cancel()
  })
  function wobble() {
    if (motion.matches) return
    shake?.cancel()
    shake = submit.animate(
      [0, -3, 3, -2, 2, -1, 0].map((x) => ({ translate: x + 'px 0' })),
      { duration: 275, easing: 'ease-in-out' },
    )
  }
  function focus(node: HTMLElement) {
    node.focus({ preventScroll: true })
    const rect = node.getBoundingClientRect(),
      viewport = window.visualViewport
    const top = viewport?.offsetTop ?? 0
    if (
      rect.top < top + (innerWidth < 670 ? 20 : 85) ||
      rect.bottom > top + (viewport?.height ?? innerHeight) - (innerWidth < 670 ? 100 : 20)
    )
      node.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' })
  }
  function confirm(animate: boolean) {
    root.removeAttribute('data-draft')
    const reading =
      form.contains(document.activeElement) || document.activeElement === document.body
    form.inert = true
    receipt.hidden = false
    if (animate) {
      try {
        sessionStorage.setItem(marker, draft.topic ?? 'none')
      } catch {
        /* The live receipt stays visible. */
      }
      if (reading) focus(receipt)
      if (!motion.matches)
        receipt.animate(
          [{ clipPath: 'circle(0 at 20% 85%)' }, { clipPath: 'circle(131% at 20% 85%)' }],
          { duration: 635, easing: 'cubic-bezier(.22,.73,.27,1)' },
        )
    }
    form.reset()
    delete draft.replyTo
    delete draft.message
    draft.attempt = undefined
    streams(receipt, motion)
  }
  function busy(value: boolean) {
    reply.readOnly = note.readOnly = value
    for (const button of buttons) button.toggleAttribute('disabled', value)
    if (value) submit.setAttribute('aria-busy', 'true')
    else submit.removeAttribute('aria-busy')
    submit.setAttribute('aria-disabled', String(value))
    label.textContent = submit.dataset[value ? 'sending' : 'send']!
  }
  function render(result: Result, active: boolean) {
    if (result === 'sent') return confirm(active)
    if (result === 'replyTo' || result === 'message') {
      const field = result === 'replyTo' ? reply : note
      error(field, 'invalid')
      if (active) focus(field)
    } else status.textContent = status.dataset[result]!
    if (active) wobble()
  }
  async function wait(request: Promise<Result>) {
    busy(true)
    const result = await request
    if (signal.aborted) return
    draft.pending = undefined
    draft.status = result
    if (result !== 'unknown') draft.attempt = undefined
    busy(false)
    render(result, true)
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (draft.pending || draft.status === 'sent') return
    status.textContent = ''
    const parsed = validate()
    if (!parsed?.value) {
      draft.status = undefined
      wobble()
      if (!parsed) render('failed', false)
      else focus(parsed.fields.replyTo ? reply : note)
      return
    }
    const { value } = parsed
    const old = draft.attempt?.value
    const checking =
      !!old &&
      value.replyTo === old.replyTo &&
      value.message === old.message &&
      value.topic === old.topic
    if (!checking) {
      if (!crypto.randomUUID) {
        render('failed', true)
        return
      }
      draft.attempt = { key: crypto.randomUUID(), value }
    }
    // WebKit can leave focus on the section after pointer submission.
    submit.focus({ preventScroll: true })
    ping()
    const attempt = draft.attempt!
    draft.pending = send(attempt.value, attempt.key, checking)
    void wait(draft.pending)
  }
  reply.value = draft.replyTo ?? ''
  note.value = draft.message ?? ''
  note.style.height = draft.height ?? ''
  choose()
  tally()
  root.toggleAttribute('data-draft', !!(draft.topic || reply.value || note.value))
  card.inert = false
  if (draft.pending) void wait(draft.pending)
  else if (draft.status) render(draft.status, false)
  else if (draft.invalid) validate()
  signal.addEventListener('abort', () => {
    draft.height = note.style.height
  })
}
