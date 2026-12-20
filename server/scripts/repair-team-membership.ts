import { ensureSqliteSchema, openSqlite } from '../src/db/sqlite'

const sqlitePath =
  process.env.SQLITE_PATH ??
  new URL('../../data/processed/siamquantum_atlas.db', import.meta.url).pathname

const apply = process.argv.includes('--apply')

type MissingMembershipRow = {
  source: 'benchmark_submissions' | 'competition_participants'
  source_id: number
  team_id: number
  user_id: string
}

const db = openSqlite(sqlitePath)

try {
  ensureSqliteSchema(db)

  const fromSubmissions = db
    .query(
      `
      SELECT 'benchmark_submissions' AS source, bs.id AS source_id, bs.team_id, bs.user_id
      FROM benchmark_submissions bs
      LEFT JOIN team_members tm ON tm.team_id = bs.team_id AND tm.user_id = bs.user_id
      WHERE bs.team_id IS NOT NULL AND tm.id IS NULL
      ORDER BY bs.team_id ASC, bs.user_id ASC, bs.id ASC
    `
    )
    .all() as MissingMembershipRow[]

  const fromParticipants = db
    .query(
      `
      SELECT 'competition_participants' AS source, cp.id AS source_id, cp.team_id, cp.user_id
      FROM competition_participants cp
      LEFT JOIN team_members tm ON tm.team_id = cp.team_id AND tm.user_id = cp.user_id
      WHERE cp.team_id IS NOT NULL AND tm.id IS NULL
      ORDER BY cp.team_id ASC, cp.user_id ASC, cp.id ASC
    `
    )
    .all() as MissingMembershipRow[]

  const allRows = [...fromSubmissions, ...fromParticipants]
  const uniquePairs = new Map<string, { team_id: number; user_id: string }>()
  for (const row of allRows) {
    uniquePairs.set(`${row.team_id}:${row.user_id}`, {
      team_id: row.team_id,
      user_id: row.user_id,
    })
  }

  console.log(`Database: ${sqlitePath}`)
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN'}`)
  console.log(`Missing from benchmark_submissions: ${fromSubmissions.length}`)
  console.log(`Missing from competition_participants: ${fromParticipants.length}`)
  console.log(`Unique (team_id, user_id) pairs to insert: ${uniquePairs.size}`)

  if (allRows.length > 0) {
    console.log('Rows:')
    for (const row of allRows) {
      console.log(
        `  - [${row.source}#${row.source_id}] team_id=${row.team_id} user_id=${row.user_id}`
      )
    }
  }

  if (apply && uniquePairs.size > 0) {
    const now = new Date().toISOString()
    const insertStmt = db.prepare(
      `
      INSERT OR IGNORE INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
      VALUES (?, ?, 'member', 'accepted', NULL, ?, ?)
    `
    )
    let inserted = 0
    for (const pair of uniquePairs.values()) {
      const result = insertStmt.run(pair.team_id, pair.user_id, now, now)
      inserted += result.changes
    }
    console.log(`Inserted team_members rows: ${inserted}`)
  } else if (!apply) {
    console.log('Dry-run complete. Re-run with --apply to insert missing team_members rows.')
  }
} finally {
  db.close()
}
