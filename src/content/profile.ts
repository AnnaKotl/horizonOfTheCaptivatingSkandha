import type { Locale } from '../domain/routes'
import channels from './channels.json' with { type: 'json' }

export const profile = {
  currentRole: 'head',
  channels,
  cv: { uk: 'cv/Anna-Kotliar-uk.pdf', en: 'cv/Anna-Kotliar-en.pdf' },
  role: 'Forward Deployed Engineer',
  email: 'kotlyaranya1771@gmail.com',
} as const

interface Copy {
  name: string
  flash: string
  landscape: string
  intro: string
  skip: string
  contact: string
  switchLanguage: string
  cta: string
  invitation: string
  message: string
  missing: string
  back: string
  moreCases: string
  work: string
  approach: string
  experience: string
  projectsAction: string
  contactAction: string
  personalNav: string
  present: string
  personal: string
  download: string
  view: string
  direction: string
  languages: string
  how: string
  tech: string
  interests: string
  browseDemo: string
  technologies: string
  close: string
  previous: string
  next: string
  compose: string
  topicLabel: string
  noReply: string
  badReply: string
  emptyNote: string
  followUp: string
  seeCases: string
  translationFailed: string
  question: string
  hint: string
  replyTo: string
  replyHint: string
  send: string
  sending: string
  sent: string
  failed: string
  unknown: string
  copyEmail: string
  copied: string
  backToTop: string
  copyright: string
}

export const copy = {
  uk: {
    moreCases: 'Інші кейси',
    work: 'Кейси',
    approach: 'Підхід',
    experience: 'Досвід',
    projectsAction: 'Проєкти',
    contactAction: 'Зв’язатись',
    personalNav: 'Власні проєкти',
    present: 'дотепер',
    personal: 'Власні проєкти',
    download: 'Завантажити CV',
    view: 'Переглянути CV',
    direction:
      'Досліджую, як застосовувати AI у розробці. Розглядаю перехід у MilTech або DefTech і вчуся пілотувати FPV-дрони.',
    languages: 'Україна. Українська — рідна, англійська — B1.',
    how: 'Як я працюю',
    tech: 'Мій техстек',
    interests: 'Захоплення',
    browseDemo:
      'Гортайте зображення стрілками ліворуч і праворуч або свайпом. Enter відкриває проєкт.',
    technologies: 'Технології',
    close: 'Закрити',
    previous: 'Попередній кадр',
    next: 'Наступний кадр',
    compose: 'Ваше повідомлення',
    topicLabel: 'Тема (необов’язково)',
    noReply: 'Залиште контакт для відповіді.',
    badReply: 'Перевірте email, @нік або номер.',
    emptyNote: 'Напишіть кілька слів про задачу.',
    followUp: 'Невдовзі зв’яжуся з вами',
    seeCases: 'Переглянути кейси',
    translationFailed: 'Не вдалося завантажити сторінку. Спробуйте ще раз.',
    question: 'Що хочете обговорити?',
    hint: 'Запитання, ідея або посилання',
    replyTo: 'Куди відповісти?',
    replyHint: 'Імейл або зручний месенджер',
    send: 'Надіслати',
    sending: 'Надсилаю…',
    sent: 'Успішно надіслано',
    failed: 'Не вдалося надіслати. Напишіть мені напряму.',
    unknown: 'Не вдалося підтвердити надсилання. Напишіть мені напряму.',
    copyEmail: 'Скопіювати email',
    copied: 'Адресу скопійовано',
    backToTop: 'Нагору',
    copyright: '© Анна Котляр, Україна',
    name: 'Анна Котляр',
    flash: 'Вікно Флеша',
    landscape: 'Змінити краєвид за вікном Флеша',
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
    moreCases: 'Other cases',
    work: 'Work',
    approach: 'Approach',
    experience: 'Experience',
    projectsAction: 'Projects',
    contactAction: 'Get in touch',
    personalNav: 'Personal',
    present: 'present',
    personal: 'My projects',
    download: 'Download CV',
    view: 'View CV',
    direction:
      'I’m exploring how AI can help with software development. I’m also considering a move into MilTech or DefTech and learning to fly FPV drones.',
    languages: 'Ukraine. Native Ukrainian, B1 English.',
    how: 'How I work',
    tech: 'My tech stack',
    interests: 'Interests',
    browseDemo:
      'Use the left and right arrow keys or swipe to browse images. Press Enter to open the project.',
    technologies: 'Technologies',
    close: 'Close',
    previous: 'Previous image',
    next: 'Next image',
    compose: 'Your message',
    topicLabel: 'Topic (optional)',
    noReply: 'Please leave a contact.',
    badReply: 'Check your email, @handle or number.',
    emptyNote: 'Tell me a little about the task.',
    followUp: 'I’ll be in touch soon',
    seeCases: 'View case studies',
    translationFailed: 'Couldn’t load the page. Please try again.',
    question: 'What would you like to discuss?',
    hint: 'A question, an idea or a link',
    replyTo: 'Where can I reach you?',
    replyHint: 'Email or your preferred messenger',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Message sent',
    failed: 'Sending failed. Please contact me directly.',
    unknown: 'Couldn’t confirm delivery. Please contact me directly.',
    copyEmail: 'Copy email',
    copied: 'Email copied',
    backToTop: 'Back to top',
    copyright: '© Anna Kotliar, Ukraine',
    name: 'Anna Kotliar',
    flash: 'Flash’s window',
    landscape: 'Change the view outside Flash’s window',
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
