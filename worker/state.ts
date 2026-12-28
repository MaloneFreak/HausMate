import { addDays, today } from '../shared/dates'
import { partyStatus } from '../shared/rules'
import type { Chore, Completion, Expense, House, HouseEvent, HouseState, Item, Member, Party, Settlement } from '../shared/types'

const HISTORY = 200
const PER_CHORE = 10
export const EXPENSES_PER_PAGE = 50

type ChoreRow = Omit<Chore, 'places' | 'everyone' | 'rotation' | 'history'> & { places: string; everyone: number }
type PartyRow = Omit<Party, 'status' | 'votes'> & { cancelled_at: string | null }
type VoteRow = { party_id: string; member_id: string; approve: number; comment: string }

/** Everything about one house. Each table is read once, by index, to stay inside D1's free tier. */
export async function loadState(db: D1Database, meId: string, houseId: string): Promise<HouseState> {
  const house = await db
    .prepare('SELECT id, name, invite_code, currency, time_zone, photo_mode, party_rule, version FROM houses WHERE id = ?')
    .bind(houseId)
    .first<House>()
  if (!house) throw new Error('House is gone')
  const day = today(house.time_zone)

  const ask = (sql: string, ...values: unknown[]) => db.prepare(sql).bind(houseId, ...values)
  const [results, expenses] = await Promise.all([db.batch([
    ask('SELECT id, name, color, lang, is_admin, left_at FROM members WHERE house_id = ? ORDER BY joined_at, id'),
    ask(`SELECT id, kind, places, notes, every_n, every_unit, due_date, everyone, assignee_id, turn
         FROM chores WHERE house_id = ? AND archived_at IS NULL ORDER BY due_date IS NULL, due_date, created_at`),
    ask(`SELECT r.chore_id, r.member_id FROM chore_rotation r JOIN chores c ON c.id = r.chore_id
         WHERE c.house_id = ? AND c.archived_at IS NULL ORDER BY r.position`),
    ask(`SELECT id, chore_id, turn, member_id, assignee_id, done_at, photo_id, note, confirmed_by, reopened_by
         FROM completions WHERE house_id = ? ORDER BY done_at DESC LIMIT ${HISTORY}`),
    ask('SELECT id, name, needed FROM items WHERE house_id = ? AND archived_at IS NULL ORDER BY created_at, id'),
    ask(`SELECT id, from_id, to_id, cents, created_by, created_at
         FROM settlements WHERE house_id = ? ORDER BY created_at DESC LIMIT ${EXPENSES_PER_PAGE}`),
    // One day of slack keeps last night's party around the morning after.
    ask(`SELECT id, host_id, title, starts_at, ends_at, guests, note, cancelled_at
         FROM parties WHERE house_id = ? AND ends_at >= ? ORDER BY starts_at`, addDays(day, -1)),
    ask(`SELECT v.party_id, v.member_id, v.approve, v.comment FROM party_votes v JOIN parties p ON p.id = v.party_id
         WHERE p.house_id = ? AND p.ends_at >= ? ORDER BY v.voted_at`, addDays(day, -1)),
    ask('SELECT id, actor_id, type, data, created_at FROM events WHERE house_id = ? ORDER BY id DESC LIMIT 20'),
    // Paid and handed over counts for you, your share and what you received counts against you.
    ask(`SELECT member_id, SUM(cents) AS balance FROM (
           SELECT paid_by AS member_id, cents FROM expenses WHERE house_id = ?1
           UNION ALL SELECT s.member_id, -s.cents FROM expense_shares s JOIN expenses e ON e.id = s.expense_id WHERE e.house_id = ?1
           UNION ALL SELECT from_id, cents FROM settlements WHERE house_id = ?1
           UNION ALL SELECT to_id, -cents FROM settlements WHERE house_id = ?1
         ) GROUP BY member_id`),
  ]), loadExpenses(db, houseId)])
  const rows = <T>(i: number) => results[i].results as T[]

  const balances = new Map(rows<{ member_id: string; balance: number }>(9).map((row) => [row.member_id, row.balance]))
  const members = rows<Omit<Member, 'is_admin' | 'active' | 'balance'> & { is_admin: number; left_at: string | null }>(0).map(
    ({ left_at, ...m }): Member => ({ ...m, is_admin: !!m.is_admin, active: !left_at, balance: balances.get(m.id) ?? 0 }),
  )
  const rotation = rows<{ chore_id: string; member_id: string }>(2)
  const completions = rows<Completion>(3)
  const votes = rows<VoteRow>(7)

  return {
    me: meId,
    today: day,
    house,
    members,
    chores: rows<ChoreRow>(1).map((chore) => ({
      ...chore,
      places: JSON.parse(chore.places),
      everyone: !!chore.everyone,
      rotation: rotation.filter((r) => r.chore_id === chore.id).map((r) => r.member_id),
      history: completions.filter((done) => done.chore_id === chore.id).slice(0, PER_CHORE),
    })),
    items: rows<Omit<Item, 'needed'> & { needed: number }>(4).map((item) => ({ ...item, needed: !!item.needed })),
    expenses,
    settlements: rows<Settlement>(5),
    parties: rows<PartyRow>(6).map(({ cancelled_at, ...party }): Party => {
      const cast = votes
        .filter((vote) => vote.party_id === party.id)
        .map(({ member_id, approve, comment }) => ({ member_id, approve: !!approve, comment }))
      const voters = members.filter((m) => m.active && m.id !== party.host_id).map((m) => m.id)
      return { ...party, votes: cast, status: cancelled_at ? 'cancelled' : partyStatus(house.party_rule, voters, cast) }
    }),
    events: rows<Omit<HouseEvent, 'data'> & { data: string }>(8).map((e) => ({ ...e, data: JSON.parse(e.data) })),
  }
}

/** Newest first. Pass the `created_at` of the last one you have to get the next page. */
export async function loadExpenses(db: D1Database, houseId: string, before = '9999'): Promise<Expense[]> {
  const page = `SELECT id FROM expenses WHERE house_id = ?1 AND created_at < ?2 ORDER BY created_at DESC LIMIT ${EXPENSES_PER_PAGE}`
  const [expenses, shares] = await db.batch([
    db
      .prepare(`SELECT id, title, cents, paid_by, created_by, spent_on, created_at FROM expenses WHERE id IN (${page}) ORDER BY created_at DESC`)
      .bind(houseId, before),
    db.prepare(`SELECT expense_id, member_id, cents FROM expense_shares WHERE expense_id IN (${page})`).bind(houseId, before),
  ])
  const all = shares.results as { expense_id: string; member_id: string; cents: number }[]
  return (expenses.results as Omit<Expense, 'shares'>[]).map((expense) => ({
    ...expense,
    shares: all.filter((s) => s.expense_id === expense.id).map(({ member_id, cents }) => ({ member_id, cents })),
  }))
}
