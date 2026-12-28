// House rules with no database in them, so the app and the API agree.
import type { PartyRule, PartyStatus } from './types'

/**
 * Whose turn comes after this one. Doing it on your own turn passes it on.
 * Covering for someone does not: they keep the turn, so nobody can skip out.
 */
export function nextAssignee(rotation: string[], assignee: string | null, doneBy: string) {
  if (!rotation.length) return null
  const at = assignee ? rotation.indexOf(assignee) : -1
  if (at < 0) return rotation[(rotation.indexOf(doneBy) + 1) % rotation.length]
  return doneBy === assignee ? rotation[(at + 1) % rotation.length] : assignee
}

/** Who inherits the turn when `leaving` moves out. */
export function heir(rotation: string[], leaving: string) {
  const rest = rotation.filter((id) => id !== leaving)
  if (!rest.length) return null
  const at = rotation.indexOf(leaving)
  return at < 0 ? rest[0] : rest[at % rest.length]
}

/** Splits so the parts always add up to the total: 10.00 for three is 3.34, 3.33, 3.33. */
export function splitEvenly(cents: number, among: string[]) {
  const base = Math.floor(cents / among.length)
  const extra = cents - base * among.length
  return among.map((member_id, i) => ({ member_id, cents: base + (i < extra ? 1 : 0) }))
}

/** The fewest simple transfers that bring everyone to zero, biggest first. */
export function settleUp(balances: { id: string; balance: number }[]) {
  const debtors = balances.filter((b) => b.balance < 0).map((b) => ({ id: b.id, left: -b.balance }))
  const creditors = balances.filter((b) => b.balance > 0).map((b) => ({ id: b.id, left: b.balance }))
  const transfers: { from: string; to: string; cents: number }[] = []
  while (true) {
    debtors.sort((a, b) => b.left - a.left)
    creditors.sort((a, b) => b.left - a.left)
    const [from, to] = [debtors[0], creditors[0]]
    if (!from?.left || !to?.left) return transfers
    const cents = Math.min(from.left, to.left)
    transfers.push({ from: from.id, to: to.id, cents })
    from.left -= cents
    to.left -= cents
  }
}

/**
 * "everyone": one no is enough to stop it. "majority": more than half must say yes.
 * Only people who live here now and are not the host have a say.
 */
export function partyStatus(
  rule: PartyRule,
  voters: string[],
  votes: { member_id: string; approve: boolean }[],
): Exclude<PartyStatus, 'cancelled'> {
  const counted = votes.filter((vote) => voters.includes(vote.member_id))
  const yes = counted.filter((vote) => vote.approve).length
  const no = counted.length - yes
  if (rule === 'everyone') return no ? 'rejected' : yes === voters.length ? 'approved' : 'pending'
  if (yes * 2 > voters.length || !voters.length) return 'approved'
  return no * 2 >= voters.length ? 'rejected' : 'pending'
}

/** Whoever has the fewest turns right now, so new chores spread out over the house. */
export function lightest(rotation: string[], turns: (string | null)[]) {
  const load = (id: string) => turns.filter((turn) => turn === id).length
  return rotation.reduce((best, id) => (load(id) < load(best) ? id : best))
}
