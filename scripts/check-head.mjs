import assert from 'node:assert/strict'
import { serialize } from '../src/domain/discovery.ts'

export function checkHead(html, locale, info) {
  const end = html.indexOf('</head>')
  assert(end > 0 && html.includes('<html lang="' + locale + '">'))
  let head = html.slice(0, end)
  const consume = (tag) => {
    assert(head.includes(tag), 'Missing or malformed ' + tag.slice(0, 50))
    head = head.replace(tag, '')
  }
  const escape = (text) =>
    text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  consume('<meta name="robots" content="' + (info?.robots ?? 'noindex, nofollow') + '">')
  if (info) {
    consume('<title>' + escape(info.title) + '</title>')
    consume('<meta name="description" content="' + escape(info.description) + '">')
    for (const link of info.links)
      consume(
        '<link rel="' +
          link.rel +
          '"' +
          (link.hreflang ? ' hreflang="' + link.hreflang + '"' : '') +
          ' href="' +
          link.href +
          '">',
      )
    for (const [key, value] of Object.entries(info.og))
      consume('<meta property="og:' + key + '" content="' + escape(value) + '">')
    consume('<script type="application/ld+json">' + serialize(info.graph) + '</script>')
  } else {
    assert.match(head, /<title>404 — [^<]+<\/title>/)
    head = head.replace(/<title>404 — [^<]+<\/title>/, '')
  }
  const remaining = head + html.slice(end)
  assert.doesNotMatch(
    remaining,
    /<script\b|<title\b|<meta\b(?! charset="utf-8"| name="viewport")|<link\b(?! rel="(?:icon|stylesheet)")/i,
  )
  return remaining
}
