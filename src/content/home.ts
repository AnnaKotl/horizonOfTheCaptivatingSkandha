import { answerParts } from '../domain/portfolio'
import type { Locale } from '../domain/routes'
import { parsePortfolio, readPortfolio } from './catalogue'
import { studyContent } from './studies'
import { copy, profile } from './profile'

export function homeContent(locale: Locale) {
  const { cases, approach, career, personal, skills } = parsePortfolio(readPortfolio())
  const text = copy[locale]
  const cv = '/' + profile.cv[locale]
  const projects = cases
    .map((project) => ({
      study: project.ready ? studyContent(project, locale) : undefined,
      name: project.name,
      headline: project.headline[locale],
      credit: project.credit,
      order: Math.min(...project.entries.map((entry) => entry.order)),
    }))
    .sort((a, b) => a.order - b.order)
  const answers = approach.map((answer) => {
    const project = cases.find((item) => item.id === answer.caseId)
    const metric = project?.metrics.find((item) => item.id === answer.metricId)
    const study = projects.find((p) => p.study?.id === answer.caseId)?.study
    const facts: Record<string, number | string> = project
      ? { case: project.name, ...metric?.values }
      : {}
    const link = study && {
      name: study.name,
      slug: study.slug,
      href: study.href,
      logo: study.links[0]?.logo,
    }
    return {
      id: answer.id,
      tone: answer.tone,
      title: answer.title[locale],
      note: answer.note?.[locale],
      question: answer.question[locale],
      body: answer.body.map((p) => answerParts(p[locale], locale, facts, link)),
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
    projects,
    answers,
    technologies: skills.technologies,
    stages,
    independent,
    channels: profile.channels.filter((item) => item.placement === 'direct'),
  }
}
