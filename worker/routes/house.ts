import { Hono } from 'hono'
import { CURRENCIES } from '../../shared/types'
import { heir } from '../../shared/rules'
import { localTime } from '../../shared/dates'
import {
  ApiError, activeMembers, commit, eventRow, findRow, lang, now, oneOf, randomCode, readBody, requireAdmin, sha256,
  text, timeZone, whole, type App, type TokenStore,
} from '../http'
import { loadState } from '../state'

const CODE_MINUTES = 15

export function houseRoutes(tokens: TokenStore) {
  const app = new Hono<App>()

  app.get('/state', async (c) => {
    const { id, version } = c.get('house')
    if (Number(c.req.query('v')) === version) return c.json({ unchanged: true })
    // Using the app keeps this device signed in for another year.
    tokens.write(c, tokens.read(c)!)
    return c.json(await loadState(c.env.DB, c.get('me').id, id))
  })

  app.patch('/house', async (c) => {
    requireAdmin(c)
    const body = await readBody(c)
    const house = { ...c.get('house') }
    if ('name' in body) house.name = text(body.name, 40)
    if ('currency' in body) house.currency = oneOf(body.currency, CURRENCIES)
    if ('time_zone' in body) house.time_zone = timeZone(body.time_zone)
    if ('photo_mode' in body) house.photo_mode = oneOf(body.photo_mode, ['off', 'optional', 'required'])
    if ('party_rule' in body) house.party_rule = oneOf(body.party_rule, ['everyone', 'majority'])
    return commit(c, [
      c.env.DB
        .prepare('UPDATE houses SET name = ?, currency = ?, time_zone = ?, photo_mode = ?, party_rule = ? WHERE id = ?')
        .bind(house.name, house.currency, house.time_zone, house.photo_mode, house.party_rule, house.id),
    ])
  })

  /** A new invite link. The old one stops working. */
  app.post('/house/invite', async (c) => {
    requireAdmin(c)
    return commit(c, [
      c.env.DB.prepare('UPDATE houses SET invite_code = ? WHERE id = ?').bind(randomCode(10), c.get('house').id),
    ])
  })

  /** Deletes the house and, through the foreign keys, everything in it. */
  app.delete('/house', async (c) => {
    requireAdmin(c)
    await deleteHouse(c.env.DB, c.get('house').id)
    tokens.clear(c)
    return c.json({ left: true })
  })

  app.patch('/me', async (c) => {
    const body = await readBody(c)
    const { DB } = c.env
    const id = c.get('me').id
    const changes: D1PreparedStatement[] = []
    if ('name' in body) changes.push(DB.prepare('UPDATE members SET name = ? WHERE id = ?').bind(text(body.name, 30), id))
    if ('lang' in body) changes.push(DB.prepare('UPDATE members SET lang = ? WHERE id = ?').bind(lang(body.lang), id))
    if ('color' in body) changes.push(DB.prepare('UPDATE members SET color = ? WHERE id = ?').bind(whole(body.color, 0, 7), id))
    return commit(c, changes)
  })

  /**
   * A short code that signs in one more device. Everyone can make one for
   * themselves; an admin can make one for a roommate who lost their phone.
   */
  app.post('/device-code', async (c) => {
    const body = await readBody(c)
    const id = body.member_id === undefined ? c.get('me').id : String(body.member_id)
    if (id !== c.get('me').id) requireAdmin(c)
    if (!(await activeMembers(c)).includes(id)) throw new ApiError('not_found', 404)
    const code = randomCode(8)
    const expires_at = new Date(Date.now() + CODE_MINUTES * 60_000).toISOString()
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM device_codes WHERE member_id = ?').bind(id),
      c.env.DB.prepare('INSERT INTO device_codes (code_hash, member_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(code), id, expires_at),
    ])
    return c.json({ code, expires_at })
  })

  app.post('/logout', async (c) => {
    await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(tokens.read(c)!)).run()
    tokens.clear(c)
    return c.json({ left: true })
  })

  app.post('/members/:id/admin', async (c) => {
    requireAdmin(c)
    const body = await readBody(c)
    const member = await findRow<{ id: string; left_at: string | null }>(c, 'members', c.req.param('id'))
    if (member.left_at) throw new ApiError('not_found', 404)
    if (!body.is_admin) {
      const other = await c.env.DB
        .prepare('SELECT id FROM members WHERE house_id = ? AND is_admin = 1 AND left_at IS NULL AND id != ?')
        .bind(c.get('house').id, member.id)
        .first()
      if (!other) throw new ApiError('last_admin', 409)
    }
    return commit(c, [
      c.env.DB.prepare('UPDATE members SET is_admin = ? WHERE id = ?').bind(body.is_admin ? 1 : 0, member.id),
    ])
  })

  /** Moving out: by yourself, or by an admin. Past records and open debts stay. */
  app.post('/members/:id/remove', async (c) => {
    const { DB } = c.env
    const me = c.get('me')
    const house = c.get('house')
    const id = c.req.param('id')
    if (id !== me.id) requireAdmin(c)
    const here = await activeMembers(c)
    if (!here.includes(id)) throw new ApiError('not_found', 404)
    const rest = here.filter((other) => other !== id)

    if (!rest.length) {
      await deleteHouse(DB, house.id)
      tokens.clear(c)
      return c.json({ left: true })
    }

    const { results: turns } = await DB
      .prepare(`SELECT c.id, r.member_id FROM chores c JOIN chore_rotation r ON r.chore_id = c.id
                WHERE c.house_id = ? AND c.assignee_id = ? ORDER BY r.position`)
      .bind(house.id, id)
      .all<{ id: string; member_id: string }>()
    const handOver = [...Map.groupBy(turns, (row) => row.id)].map(([choreId, rows]) =>
      DB.prepare('UPDATE chores SET assignee_id = ? WHERE id = ?').bind(heir(rows.map((r) => r.member_id), id), choreId))

    const changes = [
      ...handOver,
      DB.prepare('DELETE FROM chore_rotation WHERE member_id = ?').bind(id),
      DB.prepare('DELETE FROM sessions WHERE member_id = ?').bind(id),
      DB.prepare('DELETE FROM device_codes WHERE member_id = ?').bind(id),
      DB.prepare('UPDATE parties SET cancelled_at = ? WHERE host_id = ? AND cancelled_at IS NULL AND starts_at > ?')
        .bind(now(), id, localTime(house.time_zone)),
      DB.prepare('UPDATE members SET left_at = ?, is_admin = 0 WHERE id = ?').bind(now(), id),
      // A house always keeps an admin: the one who has lived here longest.
      DB.prepare(`UPDATE members SET is_admin = 1 WHERE id = ?1 AND NOT EXISTS
                  (SELECT 1 FROM members WHERE house_id = ?2 AND is_admin = 1 AND left_at IS NULL)`).bind(rest[0], house.id),
    ]
    const event = { type: 'left', data: { member_id: id } } as const
    if (id !== me.id) return commit(c, changes, event)

    await DB.batch([
      ...changes,
      DB.prepare('UPDATE houses SET version = version + 1 WHERE id = ?').bind(house.id),
      eventRow(DB, house.id, me.id, event),
    ])
    tokens.clear(c)
    return c.json({ left: true })
  })

  return app
}

/** Children first: several tables point at members without a cascade, on purpose. */
async function deleteHouse(db: D1Database, id: string) {
  const inHouse = (table: string) => db.prepare(`DELETE FROM ${table} WHERE house_id = ?`).bind(id)
  await db.batch([
    ...['events', 'settlements', 'expenses', 'parties', 'completions', 'chores', 'photos', 'items', 'members'].map(inHouse),
    db.prepare('DELETE FROM houses WHERE id = ?').bind(id),
  ])
}
