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

export function handleFromEmail(email: string): string {
  let base = (email.split('@')[0] ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '')
  if (base.length < 3) base = (base + 'user').slice(0, Math.max(4, base.length))
  return base.slice(0, 24)
}

function backfillHandles(db: Database): void {
  const rows = db
    .query('SELECT id, email FROM local_users WHERE handle IS NULL ORDER BY created_at ASC, id ASC')
    .all() as Array<{ id: string; email: string }>
  if (rows.length === 0) return
  const taken = new Set(
    (db.query('SELECT handle FROM local_users WHERE handle IS NOT NULL').all() as Array<{ handle: string }>).map(
      (r) => r.handle
    )
  )
  for (const row of rows) {
    const base = handleFromEmail(row.email)
    let candidate = base
    for (let n = 2; taken.has(candidate); n++) candidate = `${base}-${n}`
    taken.add(candidate)
    db.run('UPDATE local_users SET handle = ? WHERE id = ?', [candidate, row.id])
  }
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
    ['notebooks', 'colab_url', 'TEXT'],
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
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
  `)

  backfillHandles(db)

  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
}

export function openSqlite(path: string): Database {
  mkdirSync(dirname(path), { recursive: true })
  return new Database(path, { create: true })
}
