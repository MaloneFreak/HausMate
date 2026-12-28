import { Hono } from 'hono'
import type { ChoreKind, House } from '../../shared/types'
import { CURRENCIES } from '../../shared/types'
import {
  ApiError, cleanCode, commit, lang, newId, now, oneOf, randomCode, readBody, sha256, text, timeZone,
  type App, type Body, type Ctx, type TokenStore,
} from '../http'
import { loadState } from '../state'

type OpenTurn = { id: string; kind: ChoreKind; assignee_id: string | null }

const MAX_MEMBERS = 30
const COLORS = 8

/** Creates the sign-in for this device. Only its hash goes into the database. */
async function signIn(c: Ctx, tokens: TokenStore, memberId: string) {
  const token = randomCode(40)
  tokens.write(c, token)
  return c.env.DB
    .prepare('INSERT INTO sessions (token_hash, member_id, created_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), memberId, now())
}

async function newMember(c: Ctx, houseId: string, body: Body, color: number, isAdmin: boolean) {
  const id = newId()
  const row = c.env.DB
    .prepare('INSERT INTO members (id, house_id, name, color, lang, is_admin, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, houseId, text(body.name, 30), color, lang(body.lang), isAdmin ? 1 : 0, now())
  return { id, row }
}

/**
 * Whoever sets up the house starts out with every turn. As people move in, each
 * takes over tasks that were never done yet from whoever has the most, until
 * the turns are even: kitchen, bathroom and hallway go to three people, not one.
 */
function takeOver(open: OpenTurn[], kind: ChoreKind) {
  const held = [...Map.groupBy(open.filter((chore) => chore.kind === kind), (chore) => chore.assignee_id).values()]
  const taken: string[] = []
  while (true) {
    const most = held.reduce((best, chores) => (chores.length > best.length ? chores : best), [])
    if (most.length - taken.length < 2) return taken
    taken.push(most.splice(1, 1)[0].id)
  }
}

/** The routes that work without being signed in. */
export function doorRoutes(tokens: TokenStore) {
  const app = new Hono<App>()

  const guard = async (c: Ctx) => {
    const result = await c.env.DOOR_LIMIT?.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' })
    if (result && !result.success) throw new ApiError('too_many_tries', 429)
  }

  const findHouse = async (c: Ctx, code: unknown) => {
    const house = await c.env.DB.prepare('SELECT * FROM houses WHERE invite_code = ?').bind(cleanCode(code)).first<House>()
    if (!house) throw new ApiError('not_found', 404)
    return house
  }

  app.post('/houses', async (c) => {
    await guard(c)
    const body = await readBody(c)
    const house: House = {
      id: newId(),
      name: text(body.house_name, 40),
      invite_code: randomCode(10),
      currency: oneOf(body.currency, CURRENCIES),
      time_zone: timeZone(body.time_zone),
      photo_mode: 'optional',
      party_rule: 'everyone',
      version: 1,
    }
    const { id, row } = await newMember(c, house.id, body, 0, true)
    c.set('house', house)
    c.set('me', { id, is_admin: true })
    return commit(c, [
      c.env.DB
        .prepare('INSERT INTO houses (id, name, invite_code, currency, time_zone, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(house.id, house.name, house.invite_code, house.currency, house.time_zone, now()),
      row,
      await signIn(c, tokens, id),
    ], { type: 'joined', data: {} })
  })

  app.get('/invite/:code', async (c) => {
    await guard(c)
    const house = await findHouse(c, c.req.param('code'))
    return c.json({ house_name: house.name })
  })

  app.post('/join', async (c) => {
    await guard(c)
    const body = await readBody(c)
    const house = await findHouse(c, body.code)
    const { DB } = c.env
    const { results } = await DB
      .prepare('SELECT color FROM members WHERE house_id = ? AND left_at IS NULL')
      .bind(house.id)
      .all<{ color: number }>()
    if (results.length >= MAX_MEMBERS) throw new ApiError('not_allowed', 403)
    const used = results.map((m) => m.color)
    const free = Array.from({ length: COLORS }, (_, i) => i).find((i) => !used.includes(i))

    const open = await DB
      .prepare(`SELECT id, kind, assignee_id FROM chores
                WHERE house_id = ? AND everyone = 1 AND turn = 1 AND archived_at IS NULL ORDER BY created_at, id`)
      .bind(house.id)
      .all<OpenTurn>()

    const { id, row } = await newMember(c, house.id, body, free ?? used.length % COLORS, !results.length)
    c.set('house', house)
    c.set('me', { id, is_admin: !results.length })
    return commit(c, [
      row,
      await signIn(c, tokens, id),
      DB.prepare(`INSERT INTO chore_rotation (chore_id, member_id, position)
                  SELECT id, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM chore_rotation WHERE chore_id = chores.id)
                  FROM chores WHERE house_id = ? AND everyone = 1 AND archived_at IS NULL`).bind(id, house.id),
      DB.prepare(`UPDATE chores SET assignee_id = ?
                  WHERE house_id = ? AND everyone = 1 AND archived_at IS NULL AND assignee_id IS NULL`).bind(id, house.id),
      ...[...takeOver(open.results, 'clean'), ...takeOver(open.results, 'trash')].map((choreId) =>
        DB.prepare('UPDATE chores SET assignee_id = ? WHERE id = ?').bind(id, choreId)),
    ], { type: 'joined', data: {} })
  })

  app.post('/device-login', async (c) => {
    await guard(c)
    const body = await readBody(c)
    const { DB } = c.env
    // Deleting while reading means a code works exactly once.
    const row = await DB
      .prepare('DELETE FROM device_codes WHERE code_hash = ? RETURNING member_id, expires_at')
      .bind(await sha256(cleanCode(body.code)))
      .first<{ member_id: string; expires_at: string }>()
    if (!row || row.expires_at < now()) throw new ApiError('code_expired', 404)
    const member = await DB
      .prepare('SELECT house_id FROM members WHERE id = ? AND left_at IS NULL')
      .bind(row.member_id)
      .first<{ house_id: string }>()
    if (!member) throw new ApiError('code_expired', 404)
    await (await signIn(c, tokens, row.member_id)).run()
    return c.json(await loadState(DB, row.member_id, member.house_id))
  })

  return app
}
