import { fillValues } from '../domain/portfolio'
import type { Locale } from '../domain/routes'
import { parsePortfolio, readPortfolio } from './catalogue'
import { copy, profile } from './profile'

export function homeContent(locale: Locale) {
  const { cases, approach, career, personal } = parsePortfolio(readPortfolio())
  const text = copy[locale]
  const cv = '/' + profile.cv[locale]
  const navigation = {
    work: text.work,
    about: text.approach,
    contact: text.contact,
    career: text.experience,
    personal: text.personalNav,
  }
  const projects = cases
    .map((project) => ({
      name: project.name,
      headline: project.headline[locale],
      credit: project.credit,
      order: Math.min(...project.entries.map((entry) => entry.order)),
    }))
    .sort((a, b) => a.order - b.order)
  const answers = approach.map((answer) => {
    const project = cases.find((item) => item.id === answer.caseId)
    const metric = project?.metrics.find((item) => item.id === answer.metricId)
    const facts: Record<string, string | number> = project
      ? { case: project.name, ...metric?.values }
      : {}
    return {
      question: answer.question[locale],
      body: answer.body.map((p) => fillValues(p[locale], locale, facts)),
    }
  })
  const stages = career.map(({ role, start, end, track }) => ({
    role,
    start,
    end,
    company: track === 'echocode' ? 'Echocode' : '',
  }))
  const independent = personal.map(({ name, href, description }) => ({
    name,
    href: typeof href === 'string' ? href : href[locale],
    description: description[locale],
  }))
  return {
    text,
    cv,
    navigation,
    projects,
    answers,
    stages,
    independent,
    channels: profile.channels.filter((item) => item.placement === 'direct'),
  }
}
