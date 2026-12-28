import { describe, expect, it } from 'vitest'
import { addDays, today } from '../shared/dates'
import type { HouseState } from '../shared/types'
import { cleanUp } from '../worker/cleanup'
import { anaBenClara, openHouse } from './house'

const day = today('Europe/Berlin')
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

const kitchen = {
  kind: 'clean', places: ['@kitchen'], notes: '', every_n: 1, every_unit: 'week', due_date: day, everyone: true,
}
const paperBin = { kind: 'trash', places: ['@bin_paper'], notes: '', every_n: null, everyone: true }
const party = {
  title: 'Birthday', starts_at: addDays(day, 5) + 'T20:00', ends_at: addDays(day, 6) + 'T02:00', guests: 15, note: '',
}

describe('getting in', () => {
  it('joins with the invite link, each in their own colour', async () => {
    const { ana, ids } = await anaBenClara()
    const state = await ana.ok('GET', '/state')
    expect(state.members.map((m) => [m.name, m.color, m.is_admin])).toEqual([['Ana', 0, true], ['Ben', 1, false], ['Clara', 2, false]])
    expect(state.me).toBe(ids.a)
  })
  it('keeps strangers out', async () => {
    const { phone, ana } = await anaBenClara()
    expect(await phone().refused('GET', '/state')).toBe('signed_out')
    expect(await phone().refused('POST', '/join', { code: 'WRONG', name: 'Eve', lang: 'en' })).toBe('not_found')
    const response = await ana.send('POST', '/items', { name: 'Salt' }, { Origin: 'https://evil.test' })
    expect(response.status).toBe(403)
  })
  it('kills the old link when an admin makes a new one', async () => {
    const { ana, ben, phone, code } = await anaBenClara()
    expect(await ben.refused('POST', '/house/invite')).toBe('admin_only')
    const state = await ana.ok('POST', '/house/invite')
    expect(await phone().refused('GET', '/invite/' + code)).toBe('not_found')
    expect(await phone().ok('GET', '/invite/' + state.house.invite_code)).toEqual({ house_name: 'WG Sonnenallee' })
  })
  it('signs in a second device once per code', async () => {
    const { ben, phone, ids } = await anaBenClara()
    const { code } = await ben.ok<{ code: string }>('POST', '/device-code', {})
    const tablet = phone()
    const typed = code.slice(0, 4).toLowerCase() + '-' + code.slice(4)
    expect((await tablet.ok('POST', '/device-login', { code: typed })).me).toBe(ids.b)
    expect((await tablet.ok('GET', '/state')).me).toBe(ids.b)
    expect(await phone().refused('POST', '/device-login', { code })).toBe('code_expired')
  })
  it('lets only an admin make a code for someone else', async () => {
    const { ana, ben, phone, ids } = await anaBenClara()
    expect(await ben.refused('POST', '/device-code', { member_id: ids.a })).toBe('admin_only')
    const { code } = await ana.ok<{ code: string }>('POST', '/device-code', { member_id: ids.b })
    expect((await phone().ok('POST', '/device-login', { code })).me).toBe(ids.b)
  })
  it('never mixes up two houses', async () => {
    const { ana, phone } = await anaBenClara()
    const stranger = phone()
    await stranger.ok('POST', '/houses', { house_name: 'Next door', name: 'Zoe', lang: 'en', currency: 'EUR', time_zone: 'Europe/Berlin' })
    const { chores } = await ana.ok('POST', '/chores', kitchen)
    const { items } = await ana.ok('POST', '/items', { name: '@salt' })
    const { id } = await ana.ok<{ id: string }>('POST', '/photos', JPEG)
    expect(await stranger.refused('POST', `/chores/${chores[0].id}/done`, { turn: 1 })).toBe('not_found')
    expect(await stranger.refused('DELETE', '/items/' + items[0].id)).toBe('not_found')
    expect(await stranger.refused('GET', '/photos/' + id)).toBe('not_found')
    expect((await stranger.ok('GET', '/state')).chores).toEqual([])
  })
  it('answers "unchanged" until something happens', async () => {
    const { ana, ben } = await anaBenClara()
    const { house } = await ana.ok('GET', '/state')
    expect(await ana.ok('GET', '/state?v=' + house.version)).toEqual({ unchanged: true })
    await ben.ok('POST', '/items', { name: '@salt' })
    expect((await ana.ok('GET', '/state?v=' + house.version)).items).toHaveLength(1)
  })
})

describe('cleaning and trash', () => {
  it('rotates the turn and moves the date on', async () => {
    const { ana, ben, ids } = await anaBenClara()
    let { chores: [chore] } = await ana.ok('POST', '/chores', kitchen)
    expect([chore.assignee_id, chore.due_date]).toEqual([ids.a, day]);
    ({ chores: [chore] } = await ana.ok('POST', `/chores/${chore.id}/done`, { turn: chore.turn }))
    expect([chore.assignee_id, chore.due_date]).toEqual([ids.b, addDays(day, 7)]);
    ({ chores: [chore] } = await ben.ok('POST', `/chores/${chore.id}/done`, { turn: chore.turn }))
    expect([chore.assignee_id, chore.due_date]).toEqual([ids.c, addDays(day, 14)])
    expect(chore.history.map((h) => h.member_id)).toEqual([ids.b, ids.a])
  })
  it('keeps the turn with the person someone covered for', async () => {
    const { ana, clara, ids } = await anaBenClara()
    let { chores: [bin] } = await ana.ok('POST', '/chores', paperBin)
    const state = await clara.ok('POST', `/chores/${bin.id}/done`, { turn: bin.turn });
    [bin] = state.chores
    expect([bin.assignee_id, bin.due_date, bin.history[0].member_id]).toEqual([ids.a, null, ids.c])
    expect(state.events[0]).toMatchObject({ type: 'chore_done', data: { member_id: ids.a, trash: true } })
  })
  it('counts a double tap once', async () => {
    const { ana, ben } = await anaBenClara()
    const { chores: [bin] } = await ana.ok('POST', '/chores', paperBin)
    const results = await Promise.all([ana, ben].map((p) => p.send('POST', `/chores/${bin.id}/done`, { turn: bin.turn })))
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    expect((await ana.ok('GET', '/state')).chores[0].history).toHaveLength(1)
  })
  it('puts everything back when a roommate reopens it', async () => {
    const { ana, ben, ids } = await anaBenClara()
    let { chores: [chore] } = await ana.ok('POST', '/chores', kitchen);
    ({ chores: [chore] } = await ana.ok('POST', `/chores/${chore.id}/done`, { turn: chore.turn }))
    const done = chore.history[0]
    expect(await ana.refused('POST', `/completions/${done.id}/confirm`)).toBe('not_allowed');
    ({ chores: [chore] } = await ben.ok('POST', `/completions/${done.id}/confirm`))
    expect(chore.history[0].confirmed_by).toBe(ids.b);
    ({ chores: [chore] } = await ben.ok('POST', `/completions/${done.id}/reopen`))
    expect([chore.assignee_id, chore.due_date, chore.history[0].reopened_by]).toEqual([ids.a, day, ids.b])
    expect(await ben.refused('POST', `/completions/${done.id}/reopen`)).toBe('already_done')
    await ana.ok('POST', `/chores/${chore.id}/done`, { turn: chore.turn })
  })
  it('adds new roommates to "everyone" chores only', async () => {
    const { ana, phone, ids, code } = await anaBenClara()
    await ana.ok('POST', '/chores', kitchen)
    await ana.ok('POST', '/chores', { ...paperBin, everyone: false, rotation: [ids.b, ids.a] })
    const state = await phone().ok('POST', '/join', { code, name: 'Dora', lang: 'en' })
    const byKind = Object.fromEntries(state.chores.map((c) => [c.kind, c.rotation]))
    expect(byKind).toEqual({ clean: [ids.a, ids.b, ids.c, state.me], trash: [ids.b, ids.a] })
  })
  it('gives each new roommate a different task, and keeps them apart', async () => {
    const { phone } = openHouse()
    const [ana, ben, clara] = [phone(), phone(), phone()]
    await ana.ok('POST', '/houses', { house_name: 'WG', name: 'Ana', lang: 'en', currency: 'EUR', time_zone: 'Europe/Berlin' })
    for (const place of ['@kitchen', '@bathroom', '@hallway']) await ana.ok('POST', '/chores', { ...kitchen, places: [place] })
    for (const bin of ['@bin_rest', '@bin_bio', '@bin_glass', '@bin_packaging']) await ana.ok('POST', '/chores', { ...paperBin, places: [bin] })
    const { house } = await ana.ok('POST', '/chores', paperBin)
    await ben.ok('POST', '/join', { code: house.invite_code, name: 'Ben', lang: 'en' })
    let state = await clara.ok('POST', '/join', { code: house.invite_code, name: 'Clara', lang: 'en' })
    const [a, b, c] = state.members.map((m) => m.id)
    const cleaning = () => state.chores.filter((chore) => chore.kind === 'clean')
    expect(cleaning().map((chore) => chore.assignee_id).sort()).toEqual([a, b, c].sort())
    const bins = state.chores.filter((chore) => chore.kind === 'trash').map((chore) => chore.assignee_id)
    expect([a, b, c].map((id) => bins.filter((other) => other === id).length).sort()).toEqual([1, 2, 2])
    for (const chore of cleaning()) {
      const person = { [a]: ana, [b]: ben, [c]: clara }[chore.assignee_id!]
      state = await person.ok('POST', `/chores/${chore.id}/done`, { turn: chore.turn })
    }
    expect(new Set(cleaning().map((chore) => chore.assignee_id)).size).toBe(3)
  })
  it('gives a new task to whoever has the fewest', async () => {
    const { ana, ids } = await anaBenClara()
    let state = await ana.ok('POST', '/chores', kitchen)
    state = await ana.ok('POST', '/chores', { ...kitchen, places: ['@bathroom'] })
    expect(state.chores.map((chore) => chore.assignee_id)).toEqual([ids.a, ids.b])
  })
  it('asks for a photo only where the house wants one', async () => {
    const { ana, ben } = await anaBenClara()
    await ana.ok('PATCH', '/house', { photo_mode: 'required' })
    await ana.ok('POST', '/chores', kitchen)
    const { chores } = await ana.ok('POST', '/chores', paperBin)
    const [chore, bin] = chores
    expect(await ana.refused('POST', `/chores/${chore.id}/done`, { turn: 1 })).toBe('photo_required')
    await ana.ok('POST', `/chores/${bin.id}/done`, { turn: 1 })
    expect(await ana.refused('POST', '/photos', new Uint8Array([1, 2, 3]))).toBe('invalid')
    const { id } = await ana.ok<{ id: string }>('POST', '/photos', JPEG)
    await ana.ok('POST', `/chores/${chore.id}/done`, { turn: 1, photo_id: id })
    const photo = await ben.send('GET', '/photos/' + id)
    expect(photo.headers.get('Content-Type')).toBe('image/jpeg')
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(JPEG)
  })
  it('deletes photos after 30 days but keeps the record', async () => {
    const { db, ana } = await anaBenClara()
    const { chores: [chore] } = await ana.ok('POST', '/chores', kitchen)
    const { id } = await ana.ok<{ id: string }>('POST', '/photos', JPEG)
    await ana.ok('POST', `/chores/${chore.id}/done`, { turn: 1, photo_id: id })
    await cleanUp(db, Date.now() + 29 * 86_400_000)
    expect((await ana.send('GET', '/photos/' + id)).status).toBe(200)
    await cleanUp(db, Date.now() + 31 * 86_400_000)
    expect((await ana.send('GET', '/photos/' + id)).status).toBe(404)
    expect((await ana.ok('GET', '/state')).chores[0].history[0].photo_id).toBe(null)
  })
  it('lets a turn be swapped, and edited without losing the schedule', async () => {
    const { ana, ids } = await anaBenClara()
    let { chores: [chore] } = await ana.ok('POST', '/chores', { ...kitchen, every_unit: 'month', due_date: '2027-01-31' });
    ({ chores: [chore] } = await ana.ok('POST', `/chores/${chore.id}/assign`, { member_id: ids.c }))
    expect(chore.assignee_id).toBe(ids.c)
    ;({ chores: [chore] } = await ana.ok('PATCH', '/chores/' + chore.id, { ...chore, places: ['@kitchen', 'Oven'] }))
    expect([chore.places, chore.assignee_id, chore.due_date]).toEqual([['@kitchen', 'Oven'], ids.c, '2027-01-31'])
    expect(await ana.refused('PATCH', '/chores/' + chore.id, { ...chore, places: ['@nonsense'] })).toBe('invalid')
  })
})

describe('shared products and money', () => {
  const balances = (state: HouseState) => state.members.map((m) => m.balance)

  it('buys an item, splits it and settles up', async () => {
    const { ana, ben, ids } = await anaBenClara()
    let state = await ben.ok('POST', '/items', { name: '@toilet_paper' })
    expect(state.items[0].needed).toBe(true)
    state = await ana.ok('POST', `/items/${state.items[0].id}/buy`, { cents: 1000, paid_by: ids.a, among: [ids.b, ids.a, ids.c] })
    expect(state.items[0].needed).toBe(false)
    expect(balances(state)).toEqual([666, -333, -333])
    state = await ben.ok('POST', '/settlements', { from_id: ids.b, to_id: ids.a, cents: 333 })
    expect(balances(state)).toEqual([333, 0, -333])
    expect(state.expenses[0].title).toBe('@toilet_paper')
  })
  it('does not list the same product twice', async () => {
    const { ana } = await anaBenClara()
    let state = await ana.ok('POST', '/items', { name: 'Oregano' })
    await ana.ok('DELETE', '/items/' + state.items[0].id)
    state = await ana.ok('POST', '/items', { name: 'oregano' })
    expect(state.items).toHaveLength(1)
  })
  it('protects other people\'s expenses', async () => {
    const { ana, ben, clara, ids } = await anaBenClara()
    let state = await ben.ok('POST', '/expenses', { title: 'Internet', cents: 3000, paid_by: ids.b, among: [ids.a, ids.b, ids.c] })
    const id = state.expenses[0].id
    expect(await clara.refused('DELETE', '/expenses/' + id)).toBe('not_allowed')
    expect(await clara.refused('POST', '/settlements', { from_id: ids.a, to_id: ids.b, cents: 100 })).toBe('not_allowed')
    state = await ana.ok('DELETE', '/expenses/' + id)
    expect(balances(state)).toEqual([0, 0, 0])
  })
  it('refuses amounts and people that make no sense', async () => {
    const { ana, ids } = await anaBenClara()
    const base = { title: 'X', cents: 100, paid_by: ids.a, among: [ids.a] }
    for (const wrong of [{ cents: 0 }, { cents: 1.5 }, { cents: -5 }, { cents: '100' }, { among: [] }, { among: ['nobody'] }, { paid_by: 'nobody' }, { title: ' ' }]) {
      expect(await ana.refused('POST', '/expenses', { ...base, ...wrong })).toBe('invalid')
    }
  })
  it('pages through old expenses', async () => {
    const { db, ana, ids } = await anaBenClara()
    await ana.ok('POST', '/expenses', { title: 'First', cents: 100, paid_by: ids.a, among: [ids.a] })
    await db.prepare("UPDATE expenses SET created_at = '2020-01-01T00:00:00.000Z'").run()
    const state = await ana.ok('POST', '/expenses', { title: 'Second', cents: 100, paid_by: ids.a, among: [ids.a] })
    const older = await ana.ok<{ title: string }[]>('GET', '/expenses?before=' + state.expenses[0].created_at)
    expect(older.map((e) => e.title)).toEqual(['First'])
  })
})

describe('parties', () => {
  it('waits for everyone, and asks again when the plan changes', async () => {
    const { ana, ben, clara } = await anaBenClara()
    let state = await ana.ok('POST', '/parties', party)
    const id = state.parties[0].id
    expect(state.parties[0].status).toBe('pending')
    expect(await ana.refused('POST', `/parties/${id}/vote`, { approve: true })).toBe('not_allowed')
    await ben.ok('POST', `/parties/${id}/vote`, { approve: true })
    state = await clara.ok('POST', `/parties/${id}/vote`, { approve: false, comment: 'Exam the next day' })
    expect(state.parties[0]).toMatchObject({ status: 'rejected', votes: [{ approve: true }, { approve: false, comment: 'Exam the next day' }] })
    expect(await ben.refused('PATCH', '/parties/' + id, party)).toBe('not_allowed')
    state = await ana.ok('PATCH', '/parties/' + id, { ...party, guests: 8 })
    expect(state.parties[0]).toMatchObject({ status: 'pending', votes: [], guests: 8 })
    await ben.ok('POST', `/parties/${id}/vote`, { approve: true })
    state = await clara.ok('POST', `/parties/${id}/vote`, { approve: true })
    expect(state.parties[0].status).toBe('approved')
    state = await ana.ok('POST', `/parties/${id}/cancel`)
    expect(state.parties[0].status).toBe('cancelled')
  })
  it('follows the majority when the house chose that', async () => {
    const { ana, ben, clara, phone, code } = await anaBenClara()
    await phone().ok('POST', '/join', { code, name: 'Dora', lang: 'en' })
    await ana.ok('PATCH', '/house', { party_rule: 'majority' })
    const { parties: [{ id }] } = await ana.ok('POST', '/parties', party)
    await ben.ok('POST', `/parties/${id}/vote`, { approve: true })
    const state = await clara.ok('POST', `/parties/${id}/vote`, { approve: true })
    expect(state.parties[0].status).toBe('approved')
  })
  it('refuses parties in the past or that end before they start', async () => {
    const { ana } = await anaBenClara()
    expect(await ana.refused('POST', '/parties', { ...party, starts_at: '2020-01-01T20:00', ends_at: '2020-01-02T02:00' })).toBe('invalid')
    expect(await ana.refused('POST', '/parties', { ...party, ends_at: party.starts_at })).toBe('invalid')
  })
})

describe('moving out', () => {
  it('hands over turns and the admin role, and keeps the debts', async () => {
    const { ana, ben, ids } = await anaBenClara()
    await ana.ok('POST', '/chores', kitchen)
    await ana.ok('POST', '/parties', party)
    await ana.ok('POST', '/expenses', { title: 'Internet', cents: 3000, paid_by: ids.a, among: [ids.a, ids.b, ids.c] })
    expect(await ben.refused('POST', `/members/${ids.a}/remove`)).toBe('admin_only')
    expect(await ana.ok('POST', `/members/${ids.a}/remove`)).toEqual({ left: true })
    expect(await ana.refused('GET', '/state')).toBe('signed_out')
    const state = await ben.ok('GET', '/state')
    expect(state.members.map((m) => [m.active, m.is_admin, m.balance])).toEqual([[false, false, 2000], [true, true, -1000], [true, false, -1000]])
    expect([state.chores[0].assignee_id, state.chores[0].rotation]).toEqual([ids.b, [ids.b, ids.c]])
    expect(state.parties[0].status).toBe('cancelled')
    await ben.ok('POST', '/settlements', { from_id: ids.b, to_id: ids.a, cents: 1000 })
  })
  it('always keeps one admin', async () => {
    const { ana, ids } = await anaBenClara()
    expect(await ana.refused('POST', `/members/${ids.a}/admin`, { is_admin: false })).toBe('last_admin')
    await ana.ok('POST', `/members/${ids.b}/admin`, { is_admin: true })
    await ana.ok('POST', `/members/${ids.a}/admin`, { is_admin: false })
  })
  it('deletes every trace of a house', async () => {
    const { db, ana, ben, ids } = await anaBenClara()
    const { chores: [chore] } = await ana.ok('POST', '/chores', kitchen)
    const { id } = await ana.ok<{ id: string }>('POST', '/photos', JPEG)
    await ana.ok('POST', `/chores/${chore.id}/done`, { turn: 1, photo_id: id })
    await ana.ok('POST', '/items', { name: '@salt' })
    await ana.ok('POST', '/expenses', { title: 'X', cents: 100, paid_by: ids.a, among: [ids.a, ids.b] })
    await ana.ok('POST', '/settlements', { from_id: ids.a, to_id: ids.b, cents: 100 })
    const { parties } = await ana.ok('POST', '/parties', party)
    await ben.ok('POST', `/parties/${parties[0].id}/vote`, { approve: true })
    expect(await ben.refused('DELETE', '/house')).toBe('admin_only')
    await ana.ok('DELETE', '/house')
    const { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>()
    for (const { name } of results) {
      expect([name, (await db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).first<{ n: number }>())!.n]).toEqual([name, 0])
    }
  })
  it('removes the house with its last resident', async () => {
    const { db, phone } = openHouse()
    const zoe = phone()
    const { me } = await zoe.ok('POST', '/houses', { house_name: 'Solo', name: 'Zoe', lang: 'en', currency: 'EUR', time_zone: 'Europe/Berlin' })
    await zoe.ok('POST', `/members/${me}/remove`)
    expect(await db.prepare('SELECT id FROM houses').first()).toBe(null)
  })
})
