import type { Locale } from '../domain/routes'

export const profile = {
  role: 'Forward Deployed Engineer',
  email: 'kotlyaranya1771@gmail.com',
} as const

interface Copy {
  name: string
  intro: string
  skip: string
  contact: string
  switchLanguage: string
  cta: string
  invitation: string
  message: string
  missing: string
  back: string
}

export const copy = {
  uk: {
    name: 'Анна Котляр',
    intro:
      'Керую full-stack розробкою в Echocode. Беруся за окремий модуль у команді або за весь продукт від ідеї до релізу.',
    skip: 'До основного вмісту',
    contact: 'Контакти',
    switchLanguage: 'Перемкнути на англійську',
    cta: 'Обговорити задачу',
    invitation: 'Поговорімо?',
    message: 'Надішліть вакансію або розкажіть, над чим працюєте.',
    missing: 'Сторінку не знайдено',
    back: 'На головну',
  },
  en: {
    name: 'Anna Kotliar',
    intro:
      'I lead full-stack engineering at Echocode. I can own a single module on your team or take a product from an idea to launch.',
    skip: 'Skip to content',
    contact: 'Contact',
    switchLanguage: 'Switch to Ukrainian',
    cta: 'Let’s talk',
    invitation: 'Let’s talk',
    message: 'Send a job description or tell me what you’re working on.',
    missing: 'Page not found',
    back: 'Home',
  },
} satisfies Record<Locale, Copy>
