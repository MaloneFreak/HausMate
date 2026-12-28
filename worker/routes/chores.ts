import { Hono } from 'hono'
import { nextDue, today } from '../../shared/dates'
import { lightest, nextAssignee } from '../../shared/rules'
import type { ChoreKind, Unit } from '../../shared/types'
import { BINS, PLACES } from '../../shared/types'
import {
  ApiError, activeMembers, commit, day, findRow, label, newId, now, oneOf, pickMembers, readBody, text, whole,
  type App, type Body, type Ctx,
} from '../http'

interface ChoreRow {
  id: string
  kind: ChoreKind
  places: string
  every_n: number | null
  every_unit: Unit | null
  anchor_date: string | null
  due_date: string | null
  assignee_id: string | null
  turn: number
  archived_at: string | null
}

interface CompletionRow {
  id: string
  chore_id: string
  turn: number
  member_id: string
  assignee_id: string | null
  due_date: string | null
  confirmed_by: string | null
  reopened_by: string | null
}

async function findChore(c: Ctx, id: unknown) {
  const chore = await findRow<ChoreRow>(c, 'chores', id)
  if (chore.archived_at) throw new ApiError('not_found', 404)
  return chore
}

async function rotationOf(c: Ctx, choreId: string) {
  const { results } = await c.env.DB
    .prepare('SELECT member_id FROM chore_rotation WHERE chore_id = ? ORDER BY position')
    .bind(choreId)
    .all<{ member_id: string }>()
  return results.map((row) => row.member_id)
}

async function currentTurns(c: Ctx, kind: ChoreKind) {
  const { results } = await c.env.DB
    .prepare('SELECT assignee_id FROM chores WHERE house_id = ? AND kind = ? AND archived_at IS NULL')
    .bind(c.get('house').id, kind)
    .all<{ assignee_id: string | null }>()
  return results.map((row) => row.assignee_id)
}

/** The form behind "new" and "edit" is the same, so it is read in one place. */
async function readChore(c: Ctx, body: Body, kind: ChoreKind) {
  if (!Array.isArray(body.places) || !body.places.length || body.places.length > 8) throw new ApiError('invalid')
  const presets = kind === 'trash' ? BINS : PLACES
  const scheduled = body.every_n !== null
  const everyone = body.everyone === true
  const rotation = everyone ? await activeMembers(c) : await pickMembers(c, body.rotation)
  const assignee = body.assignee_id ?? lightest(rotation, await currentTurns(c, kind))
  if (!rotation.includes(assignee as string)) throw new ApiError('invalid')
  return {
    places: JSON.stringify([...new Set(body.places.map((place) => label(place, presets)))]),
    notes: text(body.notes, 500, { optional: true }),
    every_n: scheduled ? whole(body.every_n, 1, 52) : null,
    every_unit: scheduled ? oneOf<Unit>(body.every_unit, ['day', 'week', 'month']) : null,
    due_date: scheduled ? day(body.due_date) : null,
    everyone: everyone ? 1 : 0,
    rotation,
    assignee: assignee as string,
  }
}

const rotationRows = (c: Ctx, choreId: string, rotation: string[]) =>
  rotation.map((memberId, position) =>
    c.env.DB
      .prepare('INSERT INTO chore_rotation (chore_id, member_id, position) VALUES (?, ?, ?)')
      .bind(choreId, memberId, position))

export function choreRoutes() {
  const app = new Hono<App>()

  app.post('/chores', async (c) => {
    const body = await readBody(c)
    const kind = oneOf<ChoreKind>(body.kind, ['clean', 'trash'])
    const chore = await readChore(c, body, kind)
    const id = newId()
    return commit(c, [
      c.env.DB
        .prepare(`INSERT INTO chores
                  (id, house_id, kind, places, notes, every_n, every_unit, anchor_date, due_date, everyone, assignee_id, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, c.get('house').id, kind, chore.places, chore.notes, chore.every_n, chore.every_unit,
          chore.due_date, chore.due_date, chore.everyone, chore.assignee, now()),
      ...rotationRows(c, id, chore.rotation),
    ])
  })

  app.patch('/chores/:id', async (c) => {
    const old = await findChore(c, c.req.param('id'))
    const chore = await readChore(c, await readBody(c), old.kind)
    const sameSchedule = chore.every_n === old.every_n && chore.every_unit === old.every_unit && chore.due_date === old.due_date
    return commit(c, [
      c.env.DB
        .prepare(`UPDATE chores SET places = ?, notes = ?, every_n = ?, every_unit = ?, anchor_date = ?, due_date = ?,
                  everyone = ?, assignee_id = ? WHERE id = ?`)
        .bind(chore.places, chore.notes, chore.every_n, chore.every_unit, sameSchedule ? old.anchor_date : chore.due_date,
          chore.due_date, chore.everyone, chore.assignee, old.id),
      c.env.DB.prepare('DELETE FROM chore_rotation WHERE chore_id = ?').bind(old.id),
      ...rotationRows(c, old.id, chore.rotation),
    ])
  })

  app.delete('/chores/:id', async (c) => {
    const chore = await findChore(c, c.req.param('id'))
    return commit(c, [c.env.DB.prepare('UPDATE chores SET archived_at = ? WHERE id = ?').bind(now(), chore.id)])
  })

  app.post('/chores/:id/done', async (c) => {
    const { DB } = c.env
    const body = await readBody(c)
    const chore = await findChore(c, c.req.param('id'))
    if (body.turn !== chore.turn) throw new ApiError('already_done', 409)
    const me = c.get('me').id
    const house = c.get('house')

    let photoId: string | null = null
    if (chore.kind === 'clean' && house.photo_mode !== 'off') {
      if (body.photo_id) {
        const photo = await findRow<{ id: string; member_id: string }>(c, 'photos', body.photo_id)
        if (photo.member_id !== me) throw new ApiError('not_allowed', 403)
        photoId = photo.id
      } else if (house.photo_mode === 'required') throw new ApiError('photo_required')
    }

    const next = nextAssignee(await rotationOf(c, chore.id), chore.assignee_id, me)
    const day = today(house.time_zone)
    const due = chore.every_n && chore.every_unit && chore.anchor_date && chore.due_date
      ? nextDue(chore.anchor_date, chore.every_n, chore.every_unit, day > chore.due_date ? day : chore.due_date)
      : null
    try {
      return await commit(c, [
        DB.prepare(`INSERT INTO completions (id, house_id, chore_id, turn, member_id, assignee_id, due_date, done_at, photo_id, note)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(newId(), house.id, chore.id, chore.turn, me, chore.assignee_id, chore.due_date, now(), photoId,
            text(body.note, 200, { optional: true })),
        DB.prepare('UPDATE chores SET turn = turn + 1, assignee_id = ?, due_date = ? WHERE id = ?').bind(next, due, chore.id),
      ], {
        type: 'chore_done',
        data: {
          what: JSON.parse(chore.places),
          trash: chore.kind === 'trash',
          ...(chore.assignee_id && chore.assignee_id !== me && { member_id: chore.assignee_id }),
        },
      })
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new ApiError('already_done', 409)
      throw error
    }
  })

  /** Swapping: hand the current turn to someone else in the rotation. */
  app.post('/chores/:id/assign', async (c) => {
    const chore = await findChore(c, c.req.param('id'))
    const { member_id } = await readBody(c)
    if (!(await rotationOf(c, chore.id)).includes(member_id as string)) throw new ApiError('invalid')
    return commit(
      c,
      [c.env.DB.prepare('UPDATE chores SET assignee_id = ? WHERE id = ?').bind(member_id, chore.id)],
      { type: 'turn_given', data: { what: JSON.parse(chore.places), member_id: member_id as string } },
    )
  })

  app.post('/completions/:id/confirm', async (c) => {
    const done = await findRow<CompletionRow>(c, 'completions', c.req.param('id'))
    const me = c.get('me').id
    if (done.member_id === me || done.reopened_by) throw new ApiError('not_allowed', 403)
    const chore = await findChore(c, done.chore_id)
    return commit(
      c,
      [c.env.DB.prepare('UPDATE completions SET confirmed_by = ? WHERE id = ?').bind(me, done.id)],
      { type: 'chore_confirmed', data: { what: JSON.parse(chore.places), member_id: done.member_id } },
    )
  })

  /** "This is not done yet", or undoing your own tap. Puts the turn and the date back. */
  app.post('/completions/:id/reopen', async (c) => {
    const { DB } = c.env
    const done = await findRow<CompletionRow>(c, 'completions', c.req.param('id'))
    const chore = await findChore(c, done.chore_id)
    if (done.reopened_by || chore.turn !== done.turn + 1) throw new ApiError('already_done', 409)
    const me = c.get('me').id
    const stillThere = done.assignee_id && (await rotationOf(c, chore.id)).includes(done.assignee_id)
    return commit(c, [
      DB.prepare('UPDATE completions SET reopened_by = ?, confirmed_by = NULL WHERE id = ?').bind(me, done.id),
      DB.prepare('UPDATE chores SET turn = turn + 1, assignee_id = ?, due_date = ? WHERE id = ?')
        .bind(stillThere ? done.assignee_id : chore.assignee_id, chore.every_n ? done.due_date ?? chore.due_date : null, chore.id),
    ], { type: 'chore_reopened', data: { what: JSON.parse(chore.places), member_id: done.member_id } })
  })

  return app
}
