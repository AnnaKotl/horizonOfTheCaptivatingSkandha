import { defineCollection } from 'astro:content'
import { loadPortfolio } from './content/catalogue'
import { caseSchema } from './content/schemas'

const cases = defineCollection({
  loader: async () => (await loadPortfolio()).cases,
  schema: caseSchema,
})

export const collections = { cases }
