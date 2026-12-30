import type { Locale } from '../domain/routes'

interface Period {
  track: string
  start: string
  end?: string | undefined
  milestone?: boolean | undefined
}

export function period({ track, start, end, milestone }: Period, locale: Locale) {
  const uk = locale === 'uk'
  function date(value: string, genitive = false) {
    const formatter = new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      month: 'long',
      ...(genitive ? { day: 'numeric' } : {}),
    })
    const month = formatter
      .formatToParts(new Date(value + '-01'))
      .find((p) => p.type === 'month')!.value
    return month + ' ' + value.slice(0, 4)
  }
  if (milestone)
    return uk ? 'GoIT, ' + date(start) + ' · початок навчання' : 'GoIT, started in ' + date(start)
  const company = track === 'echocode' ? 'Echocode' : uk ? 'Фриланс' : 'Freelance'
  if (!end) return company + (uk ? ' із ' : ' since ') + date(start, uk)
  const from = date(start)
  return (
    (track === 'echocode' ? company + ', ' + from : from[0]!.toUpperCase() + from.slice(1)) +
    (uk ? ' — ' : ' – ') +
    date(end)
  )
}
