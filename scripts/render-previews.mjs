import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
import { registry } from '../src/domain/routes.ts'
import { copy, profile } from '../src/content/profile.ts'
import { privacyCopy } from '../src/content/privacy.ts'
import { parsePortfolio, readPortfolio } from '../src/content/catalogue.ts'
import { pageInfo } from '../src/content/discovery.ts'

const assets = (path) => readFileSync('src/assets/' + path).toString('base64')
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.route(/^https?:/, (route) => route.abort())
  await page.setContent(`<!doctype html><style>
 @font-face{font-family:Display;src:url(data:font/woff2;base64,${assets('fonts/FixelDisplay-Medium.woff2')})}
 @font-face{font-family:Text;src:url(data:font/woff2;base64,${assets('fonts/FixelText-Regular.woff2')})}
 body{min-height:630px;margin:0;color:#f6f7f8;background:#060708 url(data:image/webp;base64,${assets('relief.webp')}) center bottom/1200px 285px no-repeat;text-align:center}
 main{padding:82px 72px 0}
 header{font:34px Text;color:#abc0ff;letter-spacing:-.03em}
 h1{font:104px/1 Display;letter-spacing:-.065em;margin:44px auto 22px;text-wrap:balance}
 p{margin:0 auto;font:40px/1.15 Text;letter-spacing:-.035em;max-width:870px;text-wrap:balance}
 </style><main><header></header><h1></h1><p></p></main>`)
  mkdirSync('public/og', { recursive: true })
  for (const { locale, kind, study } of registry(parsePortfolio(readPortfolio()).cases)) {
    const subject = study
      ? { ...study, headline: study.headline[locale], description: study.description[locale] }
      : kind === 'privacy'
        ? 'privacy'
        : undefined
    const info = pageInfo(locale, { origin: '', indexable: false }, subject)
    const name = copy[locale].name
    const labels = study
      ? [name + '   /   ' + study.credit, study.name, study.headline[locale]]
      : kind === 'home'
        ? [profile.role, name, locale === 'uk' ? 'Портфоліо та досвід' : 'Portfolio and experience']
        : [
            name,
            privacyCopy[locale].title,
            locale === 'uk' ? 'Форма зв’язку та дані' : 'Contact form and data',
          ]
    const bottom = await page.evaluate(
      async ({ locale, labels }) => {
        globalThis.document.documentElement.lang = locale
        globalThis.document
          .querySelectorAll('main>*')
          .forEach((el, i) => (el.textContent = labels[i]))
        await globalThis.document.fonts.ready
        return globalThis.document.querySelector('p').getBoundingClientRect().bottom
      },
      { labels, locale },
    )
    if (bottom > 420) throw Error('Preview overflow ' + info.image)
    await page.screenshot({ path: 'public' + info.image })
  }
} finally {
  await browser.close()
}
