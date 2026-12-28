import { Hono } from 'hono'
import { isLocalTime, localTime } from '../../shared/dates'
import { ApiError, commit, findRow, newId, now, readBody, text, whole, type App, type Ctx } from '../http'

interface PartyRow {
  id: string
  host_id: string
  title: string
  ends_at: string
  cancelled_at: string | null
}

async function readParty(c: Ctx) {
  const body = await readBody(c)
  const { starts_at, ends_at } = body
  if (!isLocalTime(starts_at) || !isLocalTime(ends_at) || ends_at <= starts_at) throw new ApiError('invalid')
  if (ends_at <= localTime(c.get('house').time_zone)) throw new ApiError('invalid')
  return {
    title: text(body.title, 60),
    starts_at,
    ends_at,
    guests: whole(body.guests, 0, 500),
    note: text(body.note, 500, { optional: true }),
  }
}

async function findOpenParty(c: Ctx) {
  const party = await findRow<PartyRow>(c, 'parties', c.req.param('id'))
  if (party.cancelled_at || party.ends_at <= localTime(c.get('house').time_zone)) throw new ApiError('not_allowed', 403)
  return party
}

export function partyRoutes() {
  const app = new Hono<App>()

  app.post('/parties', async (c) => {
    const party = await readParty(c)
    return commit(c, [
      c.env.DB
        .prepare(`INSERT INTO parties (id, house_id, host_id, title, starts_at, ends_at, guests, note, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(newId(), c.get('house').id, c.get('me').id, party.title, party.starts_at, party.ends_at, party.guests, party.note, now()),
    ], { type: 'party_asked', data: { what: [party.title] } })
  })

  /** A yes was a yes to the old plan, so changing it asks everyone again. */
  app.patch('/parties/:id', async (c) => {
    const { DB } = c.env
    const old = await findOpenParty(c)
    if (old.host_id !== c.get('me').id) throw new ApiError('not_allowed', 403)
    const party = await readParty(c)
    return commit(c, [
      DB.prepare('UPDATE parties SET title = ?, starts_at = ?, ends_at = ?, guests = ?, note = ? WHERE id = ?')
        .bind(party.title, party.starts_at, party.ends_at, party.guests, party.note, old.id),
      DB.prepare('DELETE FROM party_votes WHERE party_id = ?').bind(old.id),
    ], { type: 'party_changed', data: { what: [party.title] } })
  })

  app.post('/parties/:id/vote', async (c) => {
    const party = await findOpenParty(c)
    const me = c.get('me').id
    if (party.host_id === me) throw new ApiError('not_allowed', 403)
    const body = await readBody(c)
    if (typeof body.approve !== 'boolean') throw new ApiError('invalid')
    return commit(c, [
      c.env.DB
        .prepare(`INSERT INTO party_votes (party_id, member_id, approve, comment, voted_at) VALUES (?, ?, ?, ?, ?)
                  ON CONFLICT (party_id, member_id) DO UPDATE
                  SET approve = excluded.approve, comment = excluded.comment, voted_at = excluded.voted_at`)
        .bind(party.id, me, body.approve ? 1 : 0, text(body.comment, 200, { optional: true }), now()),
    ], { type: body.approve ? 'party_yes' : 'party_no', data: { what: [party.title] } })
  })

  app.post('/parties/:id/cancel', async (c) => {
    const party = await findOpenParty(c)
    if (party.host_id !== c.get('me').id) throw new ApiError('not_allowed', 403)
    return commit(
      c,
      [c.env.DB.prepare('UPDATE parties SET cancelled_at = ? WHERE id = ?').bind(now(), party.id)],
      { type: 'party_cancelled', data: { what: [party.title] } },
    )
  })

  return app
}
