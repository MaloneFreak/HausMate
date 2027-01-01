// What waits for whom. Nothing here touches the screen, so it can be tested on its own.
import { daysBetween } from '../shared/dates'
import { settleUp } from '../shared/rules'
import type { Chore, HouseState, Party } from '../shared/types'

/** Late or due within two days is "now". Everything else can wait. */
const NOW = 2
const WEEK = 7

/** A party that is off, or already over, needs no answer any more. */
const isAhead = ({ today }: HouseState, party: Party) =>
  (party.status === 'pending' || party.status === 'approved') && party.starts_at.slice(0, 10) >= today

export const needsVote = (state: HouseState, party: Party) =>
  isAhead(state, party) && party.host_id !== state.me && !party.votes.some((vote) => vote.member_id === state.me)

const byDate = (a: Chore, b: Chore) => (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0)

export function todo(state: HouseState) {
  const { me, today, chores, parties, items, members } = state
  const within = (days: number) => (chore: Chore) => daysBetween(today, chore.due_date!) <= days
  const dated = chores.filter((chore) => chore.due_date).sort(byDate)
  const mine = dated.filter((chore) => chore.assignee_id === me)
  const transfers = settleUp(members)
  return {
    /** Mine, and it should happen now. */
    chores: mine.filter(within(NOW)),
    votes: parties.filter((party) => needsVote(state, party)),
    /** Mine, but without a date or not yet due. */
    whenNeeded: chores.filter((chore) => !chore.due_date && chore.assignee_id === me),
    debts: transfers.filter(({ from }) => from === me),
    later: mine.filter((chore) => !within(NOW)(chore)),
    /** Waiting for someone else. */
    others: dated.filter((chore) => chore.assignee_id !== me && within(WEEK - 1)(chore)),
    undecided: parties.filter((party) => party.status === 'pending' && isAhead(state, party) && !needsVote(state, party)),
    owedToMe: transfers.filter(({ to }) => to === me),
    toBuy: items.filter((item) => item.needed),
  }
}
