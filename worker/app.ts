import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { House } from '../shared/types'
import { ApiError, sha256, type App, type TokenStore } from './http'
import { choreRoutes } from './routes/chores'
import { doorRoutes } from './routes/door'
import { houseRoutes } from './routes/house'
import { moneyRoutes } from './routes/money'
import { partyRoutes } from './routes/parties'
import { MAX_PHOTO_BYTES, photoRoutes } from './routes/photos'

export function createApp(tokens: TokenStore) {
  const app = new Hono<App>().basePath('/api')

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: error.code }, error.status)
    console.error(error)
    return c.json({ error: 'server' }, 500)
  })
  app.notFound((c) => c.json({ error: 'not_found' }, 404))

  app.use(async (c, next) => {
    // Another website must not be able to act as a signed-in roommate.
    const origin = c.req.header('Origin')
    if (c.req.method !== 'GET' && origin && origin !== new URL(c.req.url).origin) throw new ApiError('not_allowed', 403)
    await next()
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store')
  })
  app.use(bodyLimit({
    maxSize: MAX_PHOTO_BYTES,
    onError: () => { throw new ApiError('photo_too_big', 413) },
  }))

  // Before signing in: creating a house, joining one, signing in on a second device.
  app.route('/', doorRoutes(tokens))

  app.use(async (c, next) => {
    const token = tokens.read(c)
    const row = token && await c.env.DB
      .prepare(`SELECT m.id AS member_id, m.is_admin, h.* FROM sessions s
                JOIN members m ON m.id = s.member_id JOIN houses h ON h.id = m.house_id
                WHERE s.token_hash = ? AND m.left_at IS NULL`)
      .bind(await sha256(token))
      .first<House & { member_id: string; is_admin: number }>()
    if (!row) throw new ApiError('signed_out', 401)
    const { member_id, is_admin, ...house } = row
    c.set('me', { id: member_id, is_admin: !!is_admin })
    c.set('house', house)
    await next()
  })

  app.route('/', houseRoutes(tokens))
  app.route('/', choreRoutes())
  app.route('/', moneyRoutes())
  app.route('/', partyRoutes())
  app.route('/', photoRoutes())
  return app
}
