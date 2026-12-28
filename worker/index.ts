import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { createApp } from './app'
import type { Env, TokenStore } from './http'
import { cleanUp } from './cleanup'

const COOKIE = 'hausmate'
const YEAR = 365 * 24 * 60 * 60

const cookies: TokenStore = {
  read: (c) => getCookie(c, COOKIE),
  write: (c, token) =>
    setCookie(c, COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: YEAR,
      secure: new URL(c.req.url).protocol === 'https:',
    }),
  clear: (c) => { deleteCookie(c, COOKIE, { path: '/' }) },
}

const app = createApp(cookies)

export default {
  fetch: app.fetch,
  scheduled: (_event, env, ctx) => ctx.waitUntil(cleanUp(env.DB)),
} satisfies ExportedHandler<Env>
