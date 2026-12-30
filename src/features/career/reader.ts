export function reader(root: HTMLElement, bios: HTMLElement[]) {
  const dialog = root.querySelector('dialog')!
  if (!dialog.showModal) return dialog
  const trigger = root.querySelector<HTMLButtonElement>('[data-cv]')!
  const paper = dialog.querySelector<HTMLElement>('.document')!
  const download = root.querySelector('a[download]')!
  paper.append(download)
  trigger.hidden = false
  trigger.onclick = () => {
    if (!paper.querySelector('dl')) {
      const content = document.createDocumentFragment()
      for (const bio of bios.toReversed()) {
        for (const child of bio.querySelectorAll('h3,small,p')) {
          const copy = child.cloneNode(true) as HTMLElement
          copy.removeAttribute('id')
          content.append(copy)
        }
      }
      content.append(root.querySelector('details dl')!.cloneNode(true))
      paper.children[1]!.after(content)
    }
    // WebKit does not focus buttons on pointer activation.
    trigger.focus({ preventScroll: true })
    dialog.showModal()
    dialog.scrollTop = 0
  }
  dialog.onclose = () => {
    if (!dialog.open && document.activeElement === document.body)
      trigger.focus({ preventScroll: true })
  }
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close()
  }
  return dialog
}
