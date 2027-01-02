// The contract between the app and the API.

/**
 * A name a person reads. Presets start with "@" ("@kitchen") and are shown in
 * the reader's own language; anything else is shown as it was typed.
 */
export type Label = string

export const LANGS = ['en', 'pt', 'de', 'es', 'kn', 'bn'] as const
export type Lang = (typeof LANGS)[number]

export const CURRENCIES = ['EUR', 'CHF', 'USD', 'GBP', 'BRL', 'PLN', 'SEK', 'DKK', 'NOK', 'CZK'] as const

export const PLACES = [
  '@kitchen', '@bathroom', '@toilet', '@hallway', '@living_room', '@stairs', '@balcony', '@windows', '@basement',
] as const

/** German recycling bins, in their usual colours. */
export const BINS = ['@bin_rest', '@bin_paper', '@bin_packaging', '@bin_bio', '@bin_glass', '@bin_bottles'] as const

export const PRODUCTS = [
  '@toilet_paper', '@paper_towels', '@dish_soap', '@dishwasher_tabs', '@sponges', '@laundry_detergent',
  '@all_purpose_cleaner', '@bathroom_cleaner', '@hand_soap', '@trash_bags', '@spices', '@salt', '@oil', '@coffee',
] as const

export type PhotoMode = 'off' | 'optional' | 'required'
export type PartyRule = 'everyone' | 'majority'
export type ChoreKind = 'clean' | 'trash'
export type Unit = 'day' | 'week' | 'month'
export type PartyStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface House {
  id: string
  name: string
  invite_code: string
  currency: string
  time_zone: string
  photo_mode: PhotoMode
  party_rule: PartyRule
  version: number
}

export interface Member {
  id: string
  name: string
  color: number
  lang: Lang
  is_admin: boolean
  /** False once the person moved out. They stay visible in old records. */
  active: boolean
  /** Positive: the house owes them. Negative: they owe the house. */
  balance: number
}

export interface Completion {
  id: string
  chore_id: string
  turn: number
  member_id: string
  assignee_id: string | null
  done_at: string
  photo_id: string | null
  note: string
  confirmed_by: string | null
  reopened_by: string | null
}

export interface Chore {
  id: string
  kind: ChoreKind
  places: Label[]
  notes: string
  every_n: number | null
  every_unit: Unit | null
  due_date: string | null
  everyone: boolean
  assignee_id: string | null
  turn: number
  /** Active roommates, in the order they take turns. */
  rotation: string[]
  /** Newest first. */
  history: Completion[]
}

export interface Item {
  id: string
  name: Label
  needed: boolean
}

export interface Expense {
  id: string
  title: Label
  cents: number
  paid_by: string
  created_by: string
  spent_on: string
  created_at: string
  shares: { member_id: string; cents: number }[]
}

export interface Settlement {
  id: string
  from_id: string
  to_id: string
  cents: number
  created_by: string
  created_at: string
}

export interface Party {
  id: string
  host_id: string
  title: string
  starts_at: string
  ends_at: string
  guests: number
  note: string
  status: PartyStatus
  votes: { member_id: string; approve: boolean; comment: string }[]
}

export type EventType =
  | 'joined' | 'left'
  | 'chore_done' | 'chore_confirmed' | 'chore_reopened' | 'turn_given'
  | 'item_needed' | 'expense_added' | 'expense_deleted' | 'settled'
  | 'party_asked' | 'party_changed' | 'party_yes' | 'party_no' | 'party_cancelled'

export interface HouseEvent {
  id: number
  actor_id: string | null
  type: EventType
  data: { what?: Label[]; member_id?: string; cents?: number; trash?: boolean }
  created_at: string
}

/** Everything one screenful of the app needs. Shared homes are small, so it is sent whole. */
export interface HouseState {
  me: string
  today: string
  house: House
  members: Member[]
  chores: Chore[]
  items: Item[]
  expenses: Expense[]
  settlements: Settlement[]
  parties: Party[]
  events: HouseEvent[]
}

export type ErrorCode =
  | 'signed_out' | 'not_found' | 'invalid' | 'admin_only' | 'not_allowed' | 'already_done'
  | 'photo_required' | 'photo_too_big' | 'code_expired' | 'last_admin' | 'too_many_tries' | 'server'
