import { readHead } from './head'
import { home, type Locale } from '../domain/routes'
import { sections } from '../domain/sections'

function styles(doc: Document) {
  return Array.from(doc.querySelectorAll('head link[rel=stylesheet]'), (el) =>
    el.getAttribute('href'),
  ).join('|')
}
const baseStyles = styles(document)
const entry = document.querySelector('script[type=module][src]')?.getAttribute('src')
const pages = new Map<Locale, Document>()
async function load(locale: Locale, signal: AbortSignal) {
  const cached = pages.get(locale)
  if (cached) return cached
  const response = await fetch(home(locale), {
    mode: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  })
  if (!response.ok || response.headers.get('Content-Type')?.split(';')[0] !== 'text/html')
    throw Error()
  const page = new DOMParser().parseFromString(await response.text(), 'text/html')
  if (
    page.documentElement.lang !== locale ||
    !page.title ||
    !page.querySelector('header [hreflang]') ||
    !page.querySelector('#contact #compose') ||
    !page.querySelector('#top') ||
    sections.some((id) => !page.getElementById(id)) ||
    page.querySelector('base,iframe,embed,object,body link') ||
    styles(page) !== baseStyles ||
    page.querySelector('script[type=module][src]')?.getAttribute('src') !== entry ||
    !page.querySelector('main')
  )
    throw Error()
  for (const node of page.body.querySelectorAll('script,style')) node.remove()
  pages.set(locale, page)
  return page
}
export async function translation(url: URL, signal: AbortSignal) {
  const locale = url.pathname.startsWith('/en/') ? 'en' : 'uk'
  const page = await load(locale, signal)
  const applyHead = readHead(page.head, locale)
  return () => {
    document.documentElement.lang = locale
    applyHead()
    const body = document.importNode(page.body, true)
    document.body.replaceWith(body)
  }
}
