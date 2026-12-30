import { answerParts } from '../domain/portfolio'
import type { Locale } from '../domain/routes'
import { parsePortfolio, readPortfolio } from './catalogue'
import { studyContent } from './studies'
import { frameImage } from './images'
import { period } from './period'
import { copy, profile } from './profile'

export function homeContent(locale: Locale) {
  const { cases, approach, career, personal, skills, topics } = parsePortfolio(readPortfolio())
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
  const stages = career
    .toSorted((a, b) => a.start.localeCompare(b.start))
    .map((stage) => ({
      id: stage.id,
      role: stage.role,
      start: stage.start,
      period: period(stage, locale),
      description: stage.description[locale],
    }))
  const groups = skills.groups.map(({ name, items }) => ({
    name,
    items: items.map(({ name, href }) => ({
      name: typeof name === 'string' ? name : name[locale],
      href,
    })),
  }))
  const independent = personal.map(({ id, name, href, description, frames, scenes }) => ({
    id,
    scenes: scenes.map((keys) =>
      keys.map((key) =>
        frameImage(
          frames.find((f) => f.id === key)!,
          locale,
        ),
      ),
    ),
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
    groups,
    independent,
    interests: skills.interests.map(({ name, icon }) => ({ name: name[locale], icon })),
    topics: topics.map(({ id, color, label, question, hint }) => ({
      id,
      color,
      label: label[locale],
      question: question[locale],
      hint: hint[locale],
    })),
    channels: profile.channels
      .filter((item) => item.placement === 'direct')
      .map(({ name, href }) => {
        const handle = new URL(href).pathname.replace(/^\/|\/$/g, '')
        return { name, href, handle: name === 'Telegram' ? '@' + handle : handle }
      }),
  }
}
