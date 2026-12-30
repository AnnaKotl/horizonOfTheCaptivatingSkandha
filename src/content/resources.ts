import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { imageMetadata } from 'astro/assets/utils'
import { z } from 'astro/zod'
import type { Portfolio } from './schemas.ts'

const fingerprint = z.string().regex(/^[a-f0-9]{64}$/)
const manifest = z.strictObject({
  approved: z.literal(true),
  checkedOn: z.iso.date(),
  files: z.record(
    z.string(),
    z.strictObject({
      sha256: fingerprint,
      width: z.int().positive().optional(),
      height: z.int().positive().optional(),
    }),
  ),
})

function resourcePaths(portfolio: Portfolio) {
  const files = new Set<string>(Object.values(portfolio.profile.cv))
  for (const channel of portfolio.profile.channels) if (channel.icon) files.add(channel.icon)
  for (const project of portfolio.cases) for (const link of project.links) files.add(link.logo)
  for (const project of [...portfolio.cases, ...portfolio.personal]) {
    for (const frame of project.frames) {
      for (const variant of Object.values(frame.sources)) {
        files.add(variant.file)
        for (const preview of variant.previews ?? []) files.add(preview)
      }
    }
  }
  return files
}

export async function verifyResources(portfolio: Portfolio, root = 'public') {
  const { files } = manifest.parse(JSON.parse(readFileSync('src/content/resources.json', 'utf8')))
  const expected = resourcePaths(portfolio)
  for (const path of expected)
    if (!Object.hasOwn(files, path)) throw new Error('Unapproved resource: ' + path)
  for (const path of Object.keys(files))
    if (!expected.has(path)) throw new Error('Unused resource: ' + path)
  for (const folder of ['cv', 'media']) {
    if (!lstatSync(root + '/' + folder).isDirectory()) throw new Error('Invalid folder: ' + folder)
    for (const entry of readdirSync(root + '/' + folder, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isDirectory()) continue
      const path = (entry.parentPath + '/' + entry.name)
        .slice(root.length + 1)
        .replaceAll('\\', '/')
      if (!entry.isFile() || !expected.has(path)) throw new Error('Unexpected resource: ' + path)
    }
  }
  for (const path of expected) {
    const approved = files[path]!
    const actual = await inspectFile(root + '/' + path)
    if (actual.sha256 !== approved.sha256) throw new Error('Resource changed since review: ' + path)
    if ('width' in actual && (actual.width !== approved.width || actual.height !== approved.height))
      throw new Error('Invalid WebP dimensions: ' + path)
  }
  return expected
}

export async function inspectFile(path: string) {
  const data = readFileSync(path)
  const sha256 = createHash('sha256').update(data).digest('hex')
  if (path.endsWith('.pdf')) {
    if (!data.subarray(0, 5).equals(Buffer.from('%PDF-')) || !data.subarray(-32).includes('%%EOF'))
      throw new Error('Invalid PDF: ' + path)
    return { sha256 }
  }
  const { width, height, format } = await imageMetadata(data, path)
  if (format !== 'webp') throw new Error('Invalid WebP format: ' + path)
  return { sha256, width, height }
}
