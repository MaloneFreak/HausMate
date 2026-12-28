// A small shared home to test against: the real API on an in-memory database.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../worker/app'
import type { HouseState } from '../shared/types'
import { createD1 } from './d1'

export function openHouse() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
  const db = createD1({ run: (sql, values) => sqlite.prepare(sql).all(...values) as Record<string, unknown>[] })

  const app = createApp({
    read: (c) => c.req.header('X-Test-Token'),
    write: (c, token) => c.header('X-Test-Token', token),
    clear: (c) => c.header('X-Test-Token', ''),
  })

  /** One phone. It remembers its own sign-in, like a browser does. */
  class Phone {
    token = ''
    async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const raw = body instanceof Uint8Array
      const response = await app.request('http://hausmate.test/api' + path, {
        method,
        headers: { ...(this.token && { 'X-Test-Token': this.token }), ...headers },
        body: body === undefined ? undefined : raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
      }, { DB: db })
      const token = response.headers.get('X-Test-Token')
      if (token !== null) this.token = token
      return response
    }
    /** For calls that must work. */
    async ok<T = HouseState>(method: string, path: string, body?: unknown): Promise<T> {
      const response = await this.send(method, path, body)
      if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`)
      return response.json() as Promise<T>
    }
    /** For calls that must be refused. Returns the error code. */
    async refused(method: string, path: string, body?: unknown) {
      const response = await this.send(method, path, body)
      if (response.ok) throw new Error(`${method} ${path} should have been refused`)
      return ((await response.json()) as { error: string }).error
    }
  }

  return { db, phone: () => new Phone() }
}

/** Ana founded the house. Ben and Clara joined through her link. */
export async function anaBenClara() {
  const { db, phone } = openHouse()
  const [ana, ben, clara] = [phone(), phone(), phone()]
  let state = await ana.ok('POST', '/houses', {
    house_name: 'WG Sonnenallee', name: 'Ana', lang: 'pt', currency: 'EUR', time_zone: 'Europe/Berlin',
  })
  const code = state.house.invite_code
  await ben.ok('POST', '/join', { code, name: 'Ben', lang: 'de' })
  state = await clara.ok('POST', '/join', { code, name: 'Clara', lang: 'es' })
  const [a, b, c] = state.members.map((member) => member.id)
  return { db, phone, ana, ben, clara, ids: { a, b, c }, code }
}
