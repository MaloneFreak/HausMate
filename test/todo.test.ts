import { expect, it } from 'vitest'
import { addDays, today as dayIn } from '../shared/dates'
import type { HouseState } from '../shared/types'
import { todo } from '../src/todo'
import { anaBenClara } from './house'

const today = dayIn('Europe/Berlin')
const weekly = { kind: 'clean', notes: '', everyone: true, every_n: 1, every_unit: 'week' }
const bin = { kind: 'trash', everyone: true, every_n: null }

/** The places and names on the home page, which is what people would read there. */
const seen = (state: HouseState) => {
  const all = todo(state)
  const places = (chores: HouseState['chores']) => chores.map((chore) => chore.places[0])
  return {
    chores: places(all.chores), votes: all.votes.map((party) => party.title), whenNeeded: places(all.whenNeeded),
    debts: all.debts.map((debt) => debt.cents), later: places(all.later), others: places(all.others),
    undecided: all.undecided.map((party) => party.title), owedToMe: all.owedToMe.map((debt) => debt.cents),
    toBuy: all.toBuy.map((item) => item.name),
  }
}
const nothing = { chores: [], votes: [], whenNeeded: [], debts: [], later: [], others: [], undecided: [], owedToMe: [], toBuy: [] }

it('has nothing to say about an empty house', async () => {
  const { ana } = await anaBenClara()
  expect(seen(await ana.ok('GET', '/state'))).toEqual(nothing)
})

it('sorts chores by who has to do them and how soon', async () => {
  const { ana, ben, ids } = await anaBenClara()
  const add = (chore: object) => ana.ok('POST', '/chores', chore)
  await add({ ...weekly, places: ['@stairs'], due_date: addDays(today, 2), assignee_id: ids.a })
  await add({ ...weekly, places: ['@kitchen'], due_date: today, assignee_id: ids.a })
  await add({ ...weekly, places: ['@toilet'], due_date: addDays(today, -4), assignee_id: ids.a })
  await add({ ...weekly, places: ['@windows'], due_date: addDays(today, 3), assignee_id: ids.a })
  await add({ ...weekly, places: ['@basement'], every_n: null, assignee_id: ids.a })
  await add({ ...weekly, places: ['@hallway'], due_date: addDays(today, 6), assignee_id: ids.b })
  await add({ ...weekly, places: ['@balcony'], due_date: addDays(today, 7), assignee_id: ids.b })
  await add({ ...bin, places: ['@bin_bio'], assignee_id: ids.a })
  const state = await add({ ...bin, places: ['@bin_glass'], assignee_id: ids.b })

  expect(seen(state)).toEqual({
    ...nothing,
    chores: ['@toilet', '@kitchen', '@stairs'],
    whenNeeded: expect.toSatisfy((places: string[]) => places.toSorted().join() === '@basement,@bin_bio'),
    later: ['@windows'],
    others: ['@hallway'],
  })
  expect(seen(await ben.ok('GET', '/state'))).toMatchObject({
    chores: [], whenNeeded: ['@bin_glass'], later: ['@hallway', '@balcony'], others: ['@toilet', '@kitchen', '@stairs', '@windows'],
  })
})

it('asks for an answer until it is given or no longer matters', async () => {
  const { ana, ben, clara } = await anaBenClara()
  const day = addDays(today, 5)
  const { parties: [party] } = await ana.ok('POST', '/parties', {
    title: 'Birthday', starts_at: day + 'T20:00', ends_at: day + 'T23:00', guests: 5, note: '',
  })
  expect(seen(await ana.ok('GET', '/state'))).toEqual({ ...nothing, undecided: ['Birthday'] })
  expect(seen(await ben.ok('GET', '/state'))).toEqual({ ...nothing, votes: ['Birthday'] })

  const vote = (approve: boolean) => ({ approve, comment: '' })
  expect(seen(await ben.ok('POST', `/parties/${party.id}/vote`, vote(true)))).toEqual({ ...nothing, undecided: ['Birthday'] })
  // One no is enough here, so Clara has nothing left to decide.
  await ben.ok('POST', `/parties/${party.id}/vote`, vote(false))
  const late = await clara.ok('GET', '/state')
  expect(seen(late)).toEqual(nothing)
  // Nor does anyone who never answered a party that is over.
  const over = { ...party, starts_at: addDays(today, -1) + 'T20:00' }
  expect(seen({ ...late, parties: [over] })).toEqual(nothing)
})

it('shows a debt to both sides, and what is missing to everyone', async () => {
  const { ana, ben, clara, ids } = await anaBenClara()
  await ana.ok('POST', '/items', { name: '@coffee' })
  await ana.ok('POST', '/expenses', { title: 'Internet', cents: 2000, paid_by: ids.a, among: [ids.a, ids.b], spent_on: today })
  expect(seen(await ana.ok('GET', '/state'))).toEqual({ ...nothing, owedToMe: [1000], toBuy: ['@coffee'] })
  expect(seen(await ben.ok('GET', '/state'))).toEqual({ ...nothing, debts: [1000], toBuy: ['@coffee'] })
  expect(seen(await clara.ok('GET', '/state'))).toEqual({ ...nothing, toBuy: ['@coffee'] })
})
