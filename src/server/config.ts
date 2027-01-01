import type { Transport } from './telegram.ts'

export interface Bindings {
  APP_ENV?: string
  SITE_ORIGIN?: string
  CONTACT_ENABLED?: string
  EVENTS_ENABLED?: string
  CONTACT_HASH_KEY?: string
  TELEGRAM_BOT_TOKEN?: string
  TELEGRAM_CHAT_ID?: string
  DB?: D1Database
}

export interface Runtime {
  permit?: () => boolean
  post: Transport
  now: () => number
}

// P6 has no production egress. Only an isolated local caller can supply a transport.
export function settings(env: Bindings, runtime?: Runtime) {
  const {
    SITE_ORIGIN: origin,
    CONTACT_HASH_KEY: secret,
    TELEGRAM_BOT_TOKEN: token,
    TELEGRAM_CHAT_ID: chat,
    DB: db,
  } = env
  if (
    !runtime ||
    env.APP_ENV !== 'local' ||
    env.CONTACT_ENABLED !== 'true' ||
    !db ||
    !origin ||
    !/^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(origin) ||
    !secret ||
    !/^[\da-f]{64}$/.test(secret) ||
    !token ||
    !/^\d{5,16}:[\w-]{32,64}$/.test(token) ||
    !chat ||
    !/^[1-9]\d{0,15}$/.test(chat) ||
    !Number.isSafeInteger(Number(chat))
  )
    return
  return { origin, secret, db, recipient: { token, chat }, ...runtime }
}
