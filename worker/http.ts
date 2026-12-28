import type { Context } from 'hono'
import type { ErrorCode, House, HouseEvent, Label, Lang } from '../shared/types'
import { LANGS } from '../shared/types'
import { isDay } from '../shared/dates'
import { loadState } from './state'

export interface Env {
  DB: D1Database
  /** Missing in tests and in the browser demo. */
  DOOR_LIMIT?: RateLimit
}

export interface Me {
  id: string
  is_admin: boolean
}

export type App = { Bindings: Env; Variables: { me: Me; house: House } }
export type Ctx = Context<App>

/** Where the sign-in token lives. A cookie in production, a variable in the demo. */
export interface TokenStore {
  read(c: Ctx): string | undefined
  write(c: Ctx, token: string): void
  clear(c: Ctx): void
}

export class ApiError extends Error {
  constructor(readonly code: ErrorCode, readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 429 = 400) {
    super(code)
  }
}

export const newId = () => randomCode(16)
export const now = () => new Date().toISOString()

/** 32 characters that are hard to mix up when read aloud: no 0/O and no 1/I. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const randomCode = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte & 31]).join('')

export const cleanCode = (value: unknown) => String(value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// --- Reading what the app sends ---------------------------------------------

export type Body = Record<string, unknown>

export async function readBody(c: Ctx): Promise<Body> {
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError('invalid')
  return body as Body
}

export function text(value: unknown, max: number, { optional = false } = {}) {
  const clean = typeof value === 'string' ? value.trim() : ''
  if ((!clean && !optional) || clean.length > max) throw new ApiError('invalid')
  return clean
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) throw new ApiError('invalid')
  return value as T
}

export function whole(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new ApiError('invalid')
  return value
}

export const cents = (value: unknown) => whole(value, 1, 100_000_00)
export const lang = (value: unknown): Lang => oneOf(value, LANGS)

export function day(value: unknown) {
  if (!isDay(value)) throw new ApiError('invalid')
  return value
}

/** A custom name, or one of the presets. Unknown "@names" would show up untranslated. */
export function label(value: unknown, presets: readonly string[]): Label {
  const clean = text(value, 60)
  if (clean.startsWith('@') && !presets.includes(clean)) throw new ApiError('invalid')
  return clean
}

export function timeZone(value: unknown) {
  const zone = text(value, 60)
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return zone
  } catch {
    throw new ApiError('invalid')
  }
}

// --- Looking things up, always inside the caller's own house ------------------

export async function activeMembers(c: Ctx) {
  const { results } = await c.env.DB
    .prepare('SELECT id FROM members WHERE house_id = ? AND left_at IS NULL ORDER BY joined_at, id')
    .bind(c.get('house').id)
    .all<{ id: string }>()
  return results.map((row) => row.id)
}

/** Keeps the caller's order, drops doubles, and refuses anyone who does not live here. */
export async function pickMembers(c: Ctx, value: unknown) {
  if (!Array.isArray(value) || !value.length) throw new ApiError('invalid')
  const here = await activeMembers(c)
  const picked = [...new Set(value)]
  if (picked.some((id) => !here.includes(id))) throw new ApiError('invalid')
  return picked as string[]
}

export async function findRow<T>(c: Ctx, table: 'chores' | 'completions' | 'items' | 'expenses' | 'settlements' | 'parties' | 'members' | 'photos', id: unknown) {
  const row = await c.env.DB
    .prepare(`SELECT * FROM ${table} WHERE id = ? AND house_id = ?`)
    .bind(String(id), c.get('house').id)
    .first<T>()
  if (!row) throw new ApiError('not_found', 404)
  return row
}

export function requireAdmin(c: Ctx) {
  if (!c.get('me').is_admin) throw new ApiError('admin_only', 403)
}

// --- Saving -------------------------------------------------------------------

export type NewEvent = Pick<HouseEvent, 'type' | 'data'>

/**
 * Runs the changes in one transaction, marks the house as changed so other
 * phones refresh, and answers with the fresh state.
 */
export async function commit(c: Ctx, changes: D1PreparedStatement[], event?: NewEvent) {
  const { DB } = c.env
  const house = c.get('house')
  const extra = [DB.prepare('UPDATE houses SET version = version + 1 WHERE id = ?').bind(house.id)]
  if (event) extra.push(eventRow(DB, house.id, c.get('me').id, event))
  await DB.batch([...changes, ...extra])
  return c.json(await loadState(DB, c.get('me').id, house.id))
}

export const eventRow = (db: D1Database, houseId: string, actorId: string, event: NewEvent) =>
  db
    .prepare('INSERT INTO events (house_id, actor_id, type, data, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(houseId, actorId, event.type, JSON.stringify(event.data), now())
