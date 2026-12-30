export function distance(height: number) {
  return Math.round(Math.max(1180, Math.min(height * 1.66, 1770)))
}

export function questionIndex(offset: number, travel: number, count: number) {
  const step = Math.floor((count * (offset + 12)) / (travel + 24))
  return Math.max(0, Math.min(count - 1, step))
}

export interface Reading {
  id: string
  folded: boolean
}
