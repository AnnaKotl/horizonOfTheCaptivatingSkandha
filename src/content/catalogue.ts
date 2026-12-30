import { readFileSync, readdirSync } from 'node:fs'
import { checkCareer, checkProjects, checkText } from '../domain/portfolio.ts'
import { copy, profile } from './profile.ts'
import { portfolioSchema, type Portfolio } from './schemas.ts'
import { verifyResources } from './resources.ts'

function read(name: string): unknown {
  const path = 'src/content/' + name + '.json'
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error('Cannot read ' + path, { cause: error })
  }
}

export function readPortfolio() {
  const cases = readdirSync('src/content/cases')
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => read('cases/' + file.slice(0, -5)))
  return {
    profile,
    copy,
    cases,
    personal: read('personal'),
    career: read('career'),
    approach: read('approach'),
    skills: read('skills'),
    topics: read('topics'),
  }
}

export function parsePortfolio(input: unknown): Portfolio {
  const result = portfolioSchema.safeParse(input)
  if (!result.success) {
    const errors = result.error.issues.map((issue) => {
      const [group, index, ...field] = issue.path
      const record = (input as Portfolio)?.[group as keyof Portfolio]
      const key = Array.isArray(record) && typeof index === 'number' ? record[index]?.id : index
      return [group, key, ...field].join('.') + ': ' + issue.message
    })
    throw new Error(errors.join('\n'))
  }
  const data = result.data
  checkCareer(data.career, data.profile.currentRole)
  checkProjects(data.cases, data.approach)
  checkText(data)
  return data
}

export async function loadPortfolio() {
  const portfolio = parsePortfolio(readPortfolio())
  await verifyResources(portfolio)
  return portfolio
}
