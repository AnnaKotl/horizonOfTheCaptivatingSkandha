export const privacyCopy = {
  uk: {
    title: 'Приватність',
    link: 'Приватність (нова вкладка)',
    back: 'До контакту',
    description:
      'Як працюють форма зв’язку, перемикання мови й завантаження CV на сайті Анни Котляр.',
    sections: [
      [
        'Коли ви пишете мені',
        'Надсилаючи форму, ви передаєте сайту текст повідомлення, контакт для відповіді, мову сторінки й тему, якщо вибрали її. У цій версії пересилання форми вимкнено. Щоб обговорити задачу, напишіть мені напряму.',
      ],
      [
        'Чернетка й навігація',
        'Поки вкладка відкрита, форма тримає чернетку в пам’яті сторінки. Зміна мови зберігає текст, а перезавантаження стирає його. Для повернення до секції або кадру сайт може тимчасово зберегти позицію у сховищі вкладки. Після підтвердження відправки там залишається позначка з вибраною темою або без неї.',
      ],
      [
        'Перегляд сторінок і CV',
        'Браузер запитує сторінки й файли у сервера сайту. Сервер отримує мережеву адресу та відомості про запит і може записувати їх у технічні журнали. PDF завантажується, коли ви натискаєте посилання. Аналітику дій на сайті вимкнено.',
      ],
      [
        'Зовнішні сервіси',
        'Якщо ви переходите до соцмережі чи месенджера або пишете електронною поштою, дані обробляє також вибраний сервіс за своїми правилами. З питаннями про ваші дані напишіть мені.',
      ],
    ],
  },
  en: {
    title: 'Privacy',
    link: 'Privacy (opens in a new tab)',
    back: 'Back to contact',
    description:
      'How the contact form, language switch and CV downloads work on Anna Kotliar’s website.',
    sections: [
      [
        'Getting in touch',
        'When you submit the form, your browser sends your message, reply details, page language and optional topic to this site. Forwarding is disabled in this version. To discuss a project, contact me directly.',
      ],
      [
        'Drafts and navigation',
        'The page keeps your draft in memory. Switching languages preserves the text. Reloading clears it. The site can temporarily save your position in this tab’s session storage to return you to a section or gallery image. After a confirmed submission, the tab keeps a success marker with the topic, if selected.',
      ],
      [
        'Browsing and CV downloads',
        'Your browser requests pages and files from the site’s server. The server receives your network address and request details and may record them in technical logs. Your browser downloads the PDF when you follow the link. Activity analytics are off.',
      ],
      [
        'External services',
        'When you visit a social network, use a messenger or send an email, the service you choose also processes your data under its own terms. You can email me with questions about your data.',
      ],
    ],
  },
} as const
