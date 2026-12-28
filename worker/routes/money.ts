import { Hono } from 'hono'
import { splitEvenly } from '../../shared/rules'
import type { Label } from '../../shared/types'
import { PRODUCTS } from '../../shared/types'
import { today } from '../../shared/dates'
import {
  ApiError, activeMembers, cents, commit, day, findRow, label, newId, now, pickMembers, readBody, type App, type Body, type Ctx,
} from '../http'
import { loadExpenses } from '../state'

/** One expense plus everyone's share. The payer goes first and so picks up a leftover cent. */
async function expenseRows(c: Ctx, body: Body, title: Label, itemId: string | null) {
  const { DB } = c.env
  const total = cents(body.cents)
  const among = await pickMembers(c, body.among)
  const paidBy = String(body.paid_by)
  if (!(await activeMembers(c)).includes(paidBy)) throw new ApiError('invalid')
  among.sort((a, b) => Number(b === paidBy) - Number(a === paidBy))
  const id = newId()
  const spentOn = body.spent_on === undefined ? today(c.get('house').time_zone) : day(body.spent_on)
  return [
    DB.prepare(`INSERT INTO expenses (id, house_id, item_id, title, cents, paid_by, created_by, spent_on, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, c.get('house').id, itemId, title, total, paidBy, c.get('me').id, spentOn, now()),
    ...splitEvenly(total, among).map((share) =>
      DB.prepare('INSERT INTO expense_shares (expense_id, member_id, cents) VALUES (?, ?, ?)').bind(id, share.member_id, share.cents)),
  ]
}

export function moneyRoutes() {
  const app = new Hono<App>()

  /** Adding something that is already on the shelf list just marks it as needed again. */
  app.post('/items', async (c) => {
    const { DB } = c.env
    const houseId = c.get('house').id
    const name = label((await readBody(c)).name, PRODUCTS)
    const known = await DB
      .prepare('SELECT id FROM items WHERE house_id = ? AND LOWER(name) = LOWER(?)')
      .bind(houseId, name)
      .first<{ id: string }>()
    return commit(c, [
      known
        ? DB.prepare('UPDATE items SET needed = 1, archived_at = NULL WHERE id = ?').bind(known.id)
        : DB.prepare('INSERT INTO items (id, house_id, name, created_at) VALUES (?, ?, ?, ?)').bind(newId(), houseId, name, now()),
    ], { type: 'item_needed', data: { what: [name] } })
  })

  app.post('/items/:id/needed', async (c) => {
    const item = await findRow<{ id: string; name: Label }>(c, 'items', c.req.param('id'))
    const needed = (await readBody(c)).needed === true
    return commit(
      c,
      [c.env.DB.prepare('UPDATE items SET needed = ? WHERE id = ?').bind(needed ? 1 : 0, item.id)],
      needed ? { type: 'item_needed', data: { what: [item.name] } } : undefined,
    )
  })

  app.post('/items/:id/buy', async (c) => {
    const item = await findRow<{ id: string; name: Label }>(c, 'items', c.req.param('id'))
    const body = await readBody(c)
    return commit(c, [
      c.env.DB.prepare('UPDATE items SET needed = 0 WHERE id = ?').bind(item.id),
      ...await expenseRows(c, body, item.name, item.id),
    ], { type: 'expense_added', data: { what: [item.name], cents: cents(body.cents) } })
  })

  app.delete('/items/:id', async (c) => {
    const item = await findRow<{ id: string }>(c, 'items', c.req.param('id'))
    return commit(c, [c.env.DB.prepare('UPDATE items SET archived_at = ? WHERE id = ?').bind(now(), item.id)])
  })

  app.get('/expenses', async (c) => c.json(await loadExpenses(c.env.DB, c.get('house').id, c.req.query('before'))))

  app.post('/expenses', async (c) => {
    const body = await readBody(c)
    const title = label(body.title, PRODUCTS)
    return commit(c, await expenseRows(c, body, title, null), {
      type: 'expense_added', data: { what: [title], cents: cents(body.cents) },
    })
  })

  app.delete('/expenses/:id', async (c) => {
    const { DB } = c.env
    const me = c.get('me')
    const expense = await findRow<{ id: string; title: Label; cents: number; paid_by: string; created_by: string }>(c, 'expenses', c.req.param('id'))
    if (!me.is_admin && me.id !== expense.paid_by && me.id !== expense.created_by) throw new ApiError('not_allowed', 403)
    return commit(c, [
      DB.prepare('DELETE FROM expense_shares WHERE expense_id = ?').bind(expense.id),
      DB.prepare('DELETE FROM expenses WHERE id = ?').bind(expense.id),
    ], { type: 'expense_deleted', data: { what: [expense.title], cents: expense.cents } })
  })

  /** Money that changed hands outside the app. Someone who moved out can still settle. */
  app.post('/settlements', async (c) => {
    const body = await readBody(c)
    const me = c.get('me')
    const from = await findRow<{ id: string }>(c, 'members', body.from_id)
    const to = await findRow<{ id: string }>(c, 'members', body.to_id)
    if (from.id === to.id) throw new ApiError('invalid')
    if (!me.is_admin && me.id !== from.id && me.id !== to.id) throw new ApiError('not_allowed', 403)
    return commit(c, [
      c.env.DB
        .prepare('INSERT INTO settlements (id, house_id, from_id, to_id, cents, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(newId(), c.get('house').id, from.id, to.id, cents(body.cents), me.id, now()),
    ], { type: 'settled', data: { member_id: to.id === me.id ? from.id : to.id, cents: cents(body.cents) } })
  })

  app.delete('/settlements/:id', async (c) => {
    const me = c.get('me')
    const row = await findRow<{ id: string; created_by: string }>(c, 'settlements', c.req.param('id'))
    if (!me.is_admin && me.id !== row.created_by) throw new ApiError('not_allowed', 403)
    return commit(c, [c.env.DB.prepare('DELETE FROM settlements WHERE id = ?').bind(row.id)])
  })

  return app
}
