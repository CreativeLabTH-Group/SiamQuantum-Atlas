import type { Database } from 'bun:sqlite'
import { ensureSqliteSchema, openSqlite } from '../src/db/sqlite'

const sqlitePath =
  process.env.SQLITE_PATH ??
  new URL('../../data/processed/siamquantum_atlas.db', import.meta.url).pathname

const apply = process.argv.includes('--apply')

type NotificationRow = {
  id: number
  user_id: string
  kind: string
  title: string
  body: string | null
  link: string | null
  created_at: string
}

function resolveBenchmarkRoute(
  db: Database,
  benchmarkId: number
): string | null {
  const row = db
    .query(
      `
      SELECT slug, starts_at, ends_at, rules_text
      FROM benchmarks
      WHERE id = ?
      LIMIT 1
    `
    )
    .get(benchmarkId) as {
    slug: string
    starts_at: string | null
    ends_at: string | null
    rules_text: string | null
  } | null
  if (!row) return null
  const isCompetition = Boolean(row.starts_at || row.ends_at || row.rules_text)
  return isCompetition ? `/competitions/${row.slug}` : `/benchmarks/${row.slug}`
}

function resolveDiscussionReplyHomeLink(
  db: Database,
  notif: NotificationRow
): string | null {
  const match = /^New reply on "(.+)"$/.exec(notif.title)
  const threadTitle = match?.[1]
  if (!threadTitle) return null
  const threads = db
    .query(
      `
      SELECT target_type, target_id
      FROM discussions
      WHERE author_id = ? AND title = ?
      LIMIT 2
    `
    )
    .all(notif.user_id, threadTitle) as Array<{ target_type: string; target_id: number }>

  const thread = threads.length === 1 ? threads[0] : undefined
  if (!thread) return null
  if (thread.target_type === 'dataset') {
    const ds = db
      .query('SELECT slug FROM datasets WHERE id = ? LIMIT 1')
      .get(thread.target_id) as { slug: string } | null
    return ds ? `/datasets/${ds.slug}#discussions` : null
  }
  if (thread.target_type === 'benchmark') {
    const base = resolveBenchmarkRoute(db, thread.target_id)
    return base ? `${base}#discussions` : null
  }
  return null
}

function resolveBenchmarkSubmissionHomeLink(
  db: Database,
  notif: NotificationRow
): string | null {
  const submissions = db
    .query(
      `
      SELECT bs.benchmark_id, b.title AS benchmark_title
      FROM benchmark_submissions bs
      INNER JOIN benchmarks b ON b.id = bs.benchmark_id
      WHERE bs.user_id = ?
    `
    )
    .all(notif.user_id) as Array<{ benchmark_id: number; benchmark_title: string }>

  const matched = submissions.filter(
    (s) => notif.title.includes(s.benchmark_title) || (notif.body ?? '').includes(s.benchmark_title)
  )
  const uniqueBenchmarkIds = [...new Set(matched.map((m) => m.benchmark_id))]
  const benchmarkId = uniqueBenchmarkIds.length === 1 ? uniqueBenchmarkIds[0] : undefined
  if (benchmarkId === undefined) return null
  return resolveBenchmarkRoute(db, benchmarkId)
}

const db = openSqlite(sqlitePath)

try {
  ensureSqliteSchema(db)

  const notifications = db
    .query(
      `
      SELECT id, user_id, kind, title, body, link, created_at
      FROM notifications
      ORDER BY id ASC
    `
    )
    .all() as NotificationRow[]

  const teamLinkChecks: Array<{ id: number; link: string; teamId: number; exists: boolean }> = []
  const homePlaceholders: Array<{
    id: number
    kind: string
    title: string
    resolvedLink: string | null
  }> = []

  const teamExistsStmt = db.prepare('SELECT id FROM teams WHERE id = ? LIMIT 1')

  for (const notif of notifications) {
    const link = notif.link ?? ''
    const teamMatch = /^\/teams\/(\d+)(?:[/?#].*)?$/.exec(link)
    if (teamMatch) {
      const teamId = Number(teamMatch[1])
      const exists = Boolean(teamExistsStmt.get(teamId))
      teamLinkChecks.push({ id: notif.id, link, teamId, exists })
    }

    if (
      link === '/home' &&
      (notif.kind === 'benchmark_submission' || notif.kind === 'discussion_reply')
    ) {
      const resolvedLink =
        notif.kind === 'discussion_reply'
          ? resolveDiscussionReplyHomeLink(db, notif)
          : resolveBenchmarkSubmissionHomeLink(db, notif)
      homePlaceholders.push({
        id: notif.id,
        kind: notif.kind,
        title: notif.title,
        resolvedLink,
      })
    }
  }

  const brokenTeamLinks = teamLinkChecks.filter((entry) => !entry.exists)
  const resolvableHomeLinks = homePlaceholders.filter((entry) => entry.resolvedLink !== null)
  const unresolvableHomeLinks = homePlaceholders.filter((entry) => entry.resolvedLink === null)

  console.log(`Database: ${sqlitePath}`)
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY-RUN'}`)
  console.log(`Total notifications scanned: ${notifications.length}`)
  console.log(
    `/teams/<id> links checked: ${teamLinkChecks.length} (valid: ${teamLinkChecks.length - brokenTeamLinks.length}, broken: ${brokenTeamLinks.length})`
  )
  console.log(
    `/home placeholders (benchmark_submission|discussion_reply): ${homePlaceholders.length} (resolvable: ${resolvableHomeLinks.length}, unresolvable/untouched: ${unresolvableHomeLinks.length})`
  )

  if (brokenTeamLinks.length > 0) {
    console.log('Broken /teams/<id> links (left untouched):')
    for (const item of brokenTeamLinks) {
      console.log(`  - [notification#${item.id}] link=${item.link} (missing team_id=${item.teamId})`)
    }
  }

  if (resolvableHomeLinks.length > 0) {
    console.log('Resolvable /home placeholders:')
    for (const item of resolvableHomeLinks) {
      console.log(
        `  - [notification#${item.id}] kind=${item.kind} -> ${item.resolvedLink} (${item.title})`
      )
    }
  }

  if (unresolvableHomeLinks.length > 0) {
    console.log('Unresolvable /home placeholders (left untouched):')
    for (const item of unresolvableHomeLinks) {
      console.log(`  - [notification#${item.id}] kind=${item.kind} (${item.title})`)
    }
  }

  if (apply && resolvableHomeLinks.length > 0) {
    const updateStmt = db.prepare('UPDATE notifications SET link = ? WHERE id = ?')
    let updated = 0
    for (const item of resolvableHomeLinks) {
      if (!item.resolvedLink) continue
      const res = updateStmt.run(item.resolvedLink, item.id)
      updated += res.changes
    }
    console.log(`Updated notification links: ${updated}`)
  } else if (!apply) {
    console.log('Dry-run complete. Re-run with --apply to update resolvable /home links.')
  }
} finally {
  db.close()
}
