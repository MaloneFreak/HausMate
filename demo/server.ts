// The real API, running inside the page on a database that lives in memory.
import initSqlJs from 'sql.js/dist/sql-asm.js'
import schema from '../migrations/0001_init.sql?raw'
import type { Transport } from '../src/api'
import { createD1 } from '../test/d1'
import { createApp } from '../worker/app'

const ORIGIN = 'https://hausmate.example'

export async function startServer() {
  const SQL = await initSqlJs()
  const sqlite = new SQL.Database()
  sqlite.exec(schema)
  const db = createD1({
    run(sql, values) {
      const statement = sqlite.prepare(sql, values)
      const rows: Record<string, unknown>[] = []
      while (statement.step()) rows.push(statement.getAsObject())
      statement.free()
      return rows
    },
  })

  // Every roommate has a phone in this demo. The current one decides who is asking.
  const tokens = new Map<string, string>()
  let phone = ''
  const app = createApp({
    read: () => tokens.get(phone),
    write: (_, token) => { tokens.set(phone, token) },
    clear: () => { tokens.delete(phone) },
  })

  const transport: Transport = {
    origin: ORIGIN,
    send: async (method, path, body) =>
      app.request(ORIGIN + '/api' + path, {
        method,
        body: body === undefined ? undefined : body instanceof Blob ? await body.arrayBuffer() : JSON.stringify(body),
      }, { DB: db }),
    photoUrl: async (id) => URL.createObjectURL(await (await transport.send('GET', '/photos/' + id)).blob()),
  }
  return { db, transport, usePhone: (name: string) => { phone = name } }
}
