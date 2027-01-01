import { addDays, today } from '../shared/dates'
import type { HouseState, Lang } from '../shared/types'
import type { startServer } from './server'

export const ROOMMATES: { name: string; lang: Lang }[] = [
  { name: 'Ana', lang: 'pt' },
  { name: 'Ben', lang: 'de' },
  { name: 'Clara', lang: 'es' },
  { name: 'Emma', lang: 'en' },
]

/** A house in the middle of an ordinary week, built through the API like any other. */
export async function moveIn({ db, transport, usePhone }: Awaited<ReturnType<typeof startServer>>) {
  const as = async (name: string, method: string, path: string, body: object = {}) => {
    usePhone(name)
    const response = await transport.send(method, path, body)
    if (!response.ok) throw new Error(`${name} ${path}: ${await response.text()}`)
    return response.json() as Promise<HouseState>
  }
  const zone = 'Europe/Berlin'
  const now = today(zone)

  const [ana, ...others] = ROOMMATES
  const { house } = await as(ana.name, 'POST', '/houses', { ...ana, house_name: 'WG Sonnenallee', currency: 'EUR', time_zone: zone })
  let state!: HouseState
  for (const other of others) state = await as(other.name, 'POST', '/join', { ...other, code: house.invite_code })
  const id = Object.fromEntries(state.members.map((m) => [m.name, m.id]))
  const everyone = state.members.map((m) => m.id)

  const weekly = { kind: 'clean', notes: '', everyone: true, every_n: 1, every_unit: 'week' }
  await as('Ana', 'POST', '/chores', { ...weekly, places: ['@kitchen'], notes: 'Fogão, pia, chão e geladeira', due_date: now, assignee_id: id.Ana })
  await as('Ana', 'POST', '/chores', { ...weekly, places: ['@bathroom', '@toilet'], due_date: addDays(now, -1), assignee_id: id.Ben })
  await as('Ana', 'POST', '/chores', { ...weekly, places: ['@hallway'], due_date: addDays(now, 3), assignee_id: id.Clara })
  await as('Ana', 'POST', '/chores', { ...weekly, places: ['@living_room'], due_date: now, assignee_id: id.Emma })
  await as('Ana', 'POST', '/chores', { ...weekly, places: ['@windows'], every_n: 3, every_unit: 'month', due_date: addDays(now, 24), assignee_id: id.Ana })

  const bins = [['@bin_rest', 'Clara'], ['@bin_paper', 'Ana'], ['@bin_packaging', 'Ben'], ['@bin_bio', 'Emma'], ['@bin_glass', 'Ben'], ['@bin_bottles', 'Clara']]
  for (const [bin, who] of bins) {
    state = await as('Ana', 'POST', '/chores', { kind: 'trash', places: [bin], everyone: true, every_n: null, assignee_id: id[who] })
  }
  const chore = (place: string) => state.chores.find((c) => c.places[0] === place)!
  await as('Clara', 'POST', `/chores/${chore('@bin_rest').id}/done`, { turn: 1 })
  await as('Ana', 'POST', `/chores/${chore('@bin_bio').id}/done`, { turn: 1 })
  await as('Emma', 'POST', `/chores/${chore('@living_room').id}/done`, { turn: 1 })

  for (const name of ['@toilet_paper', '@dish_soap', '@spices', '@coffee', 'Hafermilch']) state = await as('Ben', 'POST', '/items', { name })
  const item = (name: string) => state.items.find((i) => i.name === name)!.id
  await as('Clara', 'POST', `/items/${item('@spices')}/buy`, { cents: 1140, paid_by: id.Clara, among: everyone })
  await as('Emma', 'POST', `/items/${item('@coffee')}/buy`, { cents: 749, paid_by: id.Emma, among: [id.Emma, id.Ben, id.Ana] })
  await as('Ben', 'POST', '/expenses', { title: 'Internet', cents: 3999, paid_by: id.Ben, among: everyone, spent_on: addDays(now, -4) })

  state = await as('Ben', 'POST', '/parties', {
    title: 'Geburtstag', starts_at: addDays(now, 9) + 'T20:00', ends_at: addDays(now, 10) + 'T02:00', guests: 15,
    note: 'Ab Mitternacht leise. Ich putze am Sonntag alles.',
  })
  await as('Emma', 'POST', `/parties/${state.parties[0].id}/vote`, { approve: true, comment: 'I will bring cake' })

  // Spread it over the last few days, so it does not look like it all happened this minute.
  const past = (table: string, column: string) =>
    db.prepare(`UPDATE ${table} SET ${column} = strftime('%Y-%m-%dT%H:%M:%fZ', ${column}, '-' || ((SELECT COUNT(*) FROM ${table} later WHERE later.rowid > ${table}.rowid) * 7) || ' hours')`)
  await db.batch([past('events', 'created_at'), past('completions', 'done_at'), past('expenses', 'created_at')])
}
