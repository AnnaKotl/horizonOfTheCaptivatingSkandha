import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { locales } from '../src/domain/routes.ts'
import { cases, approaches, channels } from '../src/domain/events.ts'

const sql = readFileSync(new URL('../reports/periods.sql', import.meta.url), 'utf8')
export const dictionary = locales.flatMap((locale) => [
  ...['cta_click', 'cv_download_click', 'locale_change', 'contact_sent'].map((name) => ({
    name,
    locale,
    dimension: '',
  })),
  ...channels.map((dimension) => ({ name: 'contact_click', locale, dimension })),
  ...cases.map((id) => ({ name: 'case_open', locale, dimension: id + '/gallery' })),
  ...approaches.map((id) => ({ name: 'case_open', locale, dimension: id + '/approach' })),
])
export function report(file, day = new Date().toISOString().slice(0, 10)) {
  if (!file || !/^\d{4}-\d\d-\d\d$/.test(day) || new Date(day).toISOString().slice(0, 10) !== day)
    throw Error('Expected a local SQLite file and optional YYYY-MM-DD')
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return db.prepare(sql).all(day, JSON.stringify(dictionary))
  } finally {
    db.close()
  }
}
if (import.meta.main) {
  console.error(
    'UTC [start, split) vs [split, end). Days with rows only. Coverage unknown. Missing totals are null. Confirmations may be undercounted.',
  )
  console.log(JSON.stringify(report(process.argv[2], process.argv[3]), null, 2))
}
