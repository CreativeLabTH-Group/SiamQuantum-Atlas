import { Database } from 'bun:sqlite'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Executor, Row } from './client'

export function createBunSqliteExecutor(db: Database): Executor {
  return async (query, params) => {
    const statement = db.prepare(query)
    const normalized = query.trimStart().toLowerCase()
    const returnsRows =
      normalized.startsWith('select') ||
      normalized.startsWith('with') ||
      normalized.startsWith('pragma') ||
      normalized.includes(' returning ')

    if (returnsRows) {
      return statement.all(...(params as never[])) as Row[]
    }

    statement.run(...(params as never[]))
    return []
  }
}

function hasColumn(db: Database, table: string, column: string): boolean {
  const columns = db.query(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return columns.some((entry) => entry.name === column)
}

export function ensureSqliteSchema(db: Database): void {
  const migrationsDir = join(import.meta.dir, '..', '..', 'migrations', 'd1')
  const migrationFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()

  const hasMigrationsTable = Boolean(
    db
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
      .get()
  )
  const applied = new Set<string>(
    hasMigrationsTable
      ? (db.query('SELECT filename FROM schema_migrations').all() as Array<{ filename: string }>).map(
          (row) => row.filename
        )
      : []
  )

  for (const filename of migrationFiles) {
    if (applied.has(filename)) continue
    const schema = readFileSync(join(migrationsDir, filename), 'utf8')
    db.exec(schema)
    db.run('INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)', [filename])
  }

  const columns: Array<[string, string, string]> = [
    ['local_users', 'organization', 'TEXT'],
    ['local_users', 'focus', 'TEXT'],
    ['local_users', 'citation', 'TEXT'],
    ['local_submitted_data', 'province_code', 'TEXT'],
  ]

  for (const [table, column, type] of columns) {
    if (!hasColumn(db, table, column)) {
      db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS competition_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      joined_at TEXT NOT NULL,
      UNIQUE(benchmark_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_competition_participants_benchmark ON competition_participants(benchmark_id, joined_at);
    CREATE INDEX IF NOT EXISTS idx_competition_participants_user ON competition_participants(user_id, joined_at);
  `)

  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
}

export function openSqlite(path: string): Database {
  mkdirSync(dirname(path), { recursive: true })
  return new Database(path, { create: true })
}
