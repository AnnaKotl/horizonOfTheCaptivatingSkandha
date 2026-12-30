export const sections = ['work', 'about', 'contact', 'career', 'personal'] as const
export type Section = (typeof sections)[number]
