import { topicIds } from '../domain/contact.ts'
import { z } from 'astro/zod'

const text = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)
const date = z.iso.date()
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const url = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .refine((value) => !/^https:\/\/[^/]*@/i.test(value), 'Credentials are not allowed in links')
const translation = z.strictObject({ uk: text, en: text })
const label = z.union([text, translation])
const href = z.union([url, z.strictObject({ uk: url, en: url })])
const approved = z.strictObject({ checkedOn: date, approved: z.literal(true) })
const image = z.string().regex(/^media\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/)
const variant = z.strictObject({ file: image, previews: z.array(image).optional() })
const frame = z.strictObject({
  id,
  alt: translation,
  device: z.enum(['phone', 'tablet', 'laptop', 'monitor', 'screen']),
  focusY: z.number().min(0).max(100).optional(),
  screen: z
    .strictObject({ top: z.number(), left: z.number(), width: z.number().positive() })
    .optional(),
  demo: z.boolean().optional(),
  sources: z.union([
    z.strictObject({ shared: variant }),
    z.strictObject({ uk: variant, en: variant }),
  ]),
})
const link = z.strictObject({
  label,
  href,
  logo: image,
  ios: url.optional(),
  android: url.optional(),
})
const metric = approved
  .extend({
    id,
    scope: translation,
    from: date,
    to: date,
    values: z
      .record(id, z.number().positive())
      .refine((values) => Object.keys(values).length > 0, 'Missing metric values'),
  })
  .refine((m) => m.from <= m.to && m.to <= m.checkedOn, 'Invalid metric period')
export const caseSchema = approved.extend({
  id,
  slug: id,
  ready: z.boolean().optional(),
  name: text,
  role: text,
  credit: z.enum(['Freelance', 'Echocode']),
  headline: translation,
  description: translation,
  paragraphs: z
    .array(z.strictObject({ kind: z.enum(['contribution', 'team', 'result']), text: translation }))
    .min(1),
  stack: z.array(text).min(1),
  links: z.array(link),
  metrics: z.array(metric),
  frames: z.array(frame).min(1),
  gallery: z.array(z.array(id).min(1)).min(1),
  afterSelection: id.optional(),
  entries: z
    .array(
      z.strictObject({
        id,
        order: z.int().nonnegative(),
        first: id,
        scroll: z.strictObject({ next: id, threshold: z.number().gt(0).lt(1) }).optional(),
        motion: z.enum(['reveal', 'pan']).optional(),
        beat: z.number().gt(0).lt(1).optional(),
        step: z.number().min(0).max(1).optional(),
        mobile: z.boolean(),
        sequence: z.array(id).min(1).max(2),
      }),
    )
    .min(1),
})

const career = z.strictObject({
  id,
  track: id,
  milestone: z.literal(true).optional(),
  role: text,
  start: month,
  end: month.optional(),
  previous: id.optional(),
  description: translation,
})
const answer = z.strictObject({
  tone: z.enum(['gold', 'pink', 'blue', 'periwinkle', 'peach']),
  id,
  question: translation,
  title: translation,
  body: z.array(translation).min(1),
  caseId: id.optional(),
  note: translation.optional(),
  metricId: id.optional(),
})
const topic = z.strictObject({
  id: z.enum(topicIds),
  label: translation,
  question: translation,
  hint: translation,
  color: id,
})
const personal = approved.extend({
  id,
  name: text,
  href,
  description: translation,
  stage: id,
  scenes: z.array(z.array(id).min(1).max(2)).min(1),
  frames: z.array(frame).min(1),
})
const contact = z.strictObject({
  name: text,
  href: url,
  placement: z.enum(['direct', 'footer']),
  icon: image.optional(),
})
const skill = z.strictObject({ name: label, href: url })
export const portfolioSchema = z.strictObject({
  profile: z.strictObject({
    role: text,
    email: z.email(),
    currentRole: id,
    channels: z.array(contact).min(1),
    cv: z.strictObject({
      uk: z.string().regex(/^cv\/[\w-]+-uk\.pdf$/),
      en: z.string().regex(/^cv\/[\w-]+-en\.pdf$/),
    }),
  }),
  copy: z.strictObject({ uk: z.record(text, text), en: z.record(text, text) }),
  cases: z.array(caseSchema).min(1),
  personal: z.array(personal).min(1),
  career: z.array(career).min(1),
  approach: z.array(answer).min(1),
  topics: z.array(topic).length(3),
  skills: z.strictObject({
    groups: z.array(z.strictObject({ name: text, items: z.array(skill).min(1) })).min(1),
    technologies: z
      .array(
        z.strictObject({
          icon: z.enum([
            'app-store',
            'firebase',
            'cloud',
            'search',
            'typescript',
            'react',
            'next',
            'cloudflare',
            'vitals',
            'fps',
            'github',
          ]),
          name: text,
        }),
      )
      .min(1),
    interests: z.array(z.strictObject({ icon: id, name: translation })).min(1),
  }),
})
export type Portfolio = z.infer<typeof portfolioSchema>
