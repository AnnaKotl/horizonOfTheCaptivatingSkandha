import { metadata, serialize } from '../domain/discovery'
import type { Locale } from '../domain/routes'

const graphSelector = 'script[type="application/ld+json"]'
const selector =
  'meta[name="description"],meta[property^="og:"],link[rel="canonical"],link[rel="alternate"],' +
  graphSelector
const origin = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')
const site = {
  origin: origin ? new URL(origin).origin : '',
  indexable:
    document.head.querySelector('meta[name=robots]')?.getAttribute('content') === 'index, follow',
}
function identity() {
  try {
    return JSON.parse(document.head.querySelector(graphSelector)?.textContent ?? 'null')[
      '@graph'
    ][1]
  } catch {
    return undefined
  }
}
const person = identity()

// Rebuild the graph and links from known fields. Never adopt executable nodes from a fetched document.
export function readHead(source: ParentNode, locale: Locale, slug?: string) {
  const graph = source.querySelector(graphSelector)
  const [page, author] = JSON.parse(graph?.textContent ?? 'null')['@graph']
  const title = source.querySelector('title')?.textContent
  const description = source.querySelector('meta[name="description"]')?.getAttribute('content')
  if (
    !title ||
    !description ||
    typeof author.name !== 'string' ||
    (slug && typeof page.about?.name !== 'string')
  )
    throw Error('Incomplete head')
  const info = metadata(
    {
      locale,
      title,
      description,
      name: author.name,
      ...(slug ? { slug, subject: page.about.name } : {}),
    },
    site,
    person.jobTitle,
    person.sameAs,
  )
  const nodes: HTMLElement[] = []
  function add(tag: string, attrs: Record<string, string>) {
    const el = document.createElement(tag)
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
    nodes.push(el)
  }
  add('meta', { name: 'description', content: description })
  for (const link of info.links) add('link', link)
  for (const [key, content] of Object.entries(info.og))
    add('meta', { property: 'og:' + key, content })
  add('script', { type: 'application/ld+json' })
  nodes.at(-1)!.textContent = serialize(info.graph)
  const received = source.querySelectorAll(selector)
  if (
    received.length !== nodes.length ||
    nodes.some((el, i) => !el.isEqualNode(received[i]!)) ||
    source.querySelector('meta[name=robots]')?.getAttribute('content') !== info.robots
  )
    throw Error('Inconsistent head')
  return () => {
    document.title = title
    for (const node of document.head.querySelectorAll(selector)) node.remove()
    document.head.append(...nodes)
  }
}
