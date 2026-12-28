// A stand-in for Cloudflare D1 on top of any plain SQLite, so the real API can
// run in tests (node:sqlite) and in the browser demo (sql.js).

type Value = string | number | null | Uint8Array

export interface Sqlite {
  /** Runs one statement and returns its rows. */
  run(sql: string, values: Value[]): Record<string, unknown>[]
}

class Statement {
  constructor(readonly db: Sqlite, readonly sql: string, readonly values: Value[] = []) {}

  bind(...values: unknown[]) {
    return new Statement(this.db, this.sql, values.map((value) => {
      if (value instanceof ArrayBuffer) return new Uint8Array(value)
      // D1 refuses undefined as well, so mistakes show up here too.
      if (value === undefined) throw new Error('D1_TYPE_ERROR: undefined is not supported')
      return value as Value
    }))
  }

  execute() {
    return { success: true, results: this.db.run(this.sql, this.values), meta: {} }
  }

  async all() { return this.execute() }
  async run() { return this.execute() }
  async first() { return this.execute().results[0] ?? null }
}

export function createD1(db: Sqlite) {
  db.run('PRAGMA foreign_keys = ON', [])
  return {
    prepare: (sql: string) => new Statement(db, sql),
    async batch(statements: Statement[]) {
      db.run('BEGIN', [])
      try {
        const results = statements.map((statement) => statement.execute())
        db.run('COMMIT', [])
        return results
      } catch (error) {
        db.run('ROLLBACK', [])
        throw error
      }
    },
  } as unknown as D1Database
}
