import { Database } from 'bun:sqlite'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  MIN_PUBLIC_CONFIDENCE,
  assessSourceQuality,
  classifyCredibilityTier,
  formatRejectionReason,
  selectUniqueSources,
  type CredibilityTier,
  type QualitySourceFields,
} from '../server/src/lib/corpusQuality'

interface CorpusRow extends QualitySourceFields {
  id: number
  platform: string
  url: string
  title: string | null
  raw_text: string | null
  channel_title: string | null
  view_count: number | null
  like_count: number | null
  comment_count: number | null
  is_quantum_tech: number | null
  is_thailand_related: number | null
  relevance_confidence: number | null
  rejection_reason: string | null
  fetched_at: string
  published_year: number | null
}

interface PlannedRow {
  id: number
  platform: string
  title: string
  reason: string
}

interface CliOptions {
  help: boolean
  dryRun: boolean
  apply: boolean
  emitSqlPath: string | null
}

interface CountRow {
  n: number
}

const SELECT_COLUMNS = [
  'id',
  'platform',
  'url',
  'title',
  'raw_text',
  'channel_title',
  'view_count',
  'like_count',
  'comment_count',
  'is_quantum_tech',
  'is_thailand_related',
  'relevance_confidence',
  'rejection_reason',
  'fetched_at',
  'published_year',
].join(', ')

const USAGE = [
  'Usage: bun scripts/audit-corpus-quality.ts [options]',
  '',
  'Audit visible corpus rows with the shared quality gate and soft-hide noisy rows.',
  'No rows are deleted; noisy rows stay in place with rejection_reason metadata.',
  '',
  'Options:',
  '  --dry-run           Read-only audit (default)',
  '  --apply             Apply planned updates to the local SQLite database in a transaction',
  '  --emit-sql <path>   Write a SQL cleanup file for remote D1 database qatlas_db without mutating local DB',
  '  --help, -h          Show this help',
  '',
  'Environment:',
  '  SQLITE_PATH         Local SQLite corpus path (default: data/processed/siamquantum_atlas.db)',
].join('\n')

function exitWithUsage(message: string): never {
  console.error(`Error: ${message}`)
  console.error('')
  console.error(USAGE)
  process.exit(2)
}

function parseArgs(argv: string[]): CliOptions {
  let help = false
  let dryRun = false
  let apply = false
  let emitSqlPath: string | null = null

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--apply') {
      apply = true
    } else if (arg === '--emit-sql') {
      const value = argv[index + 1]
      if (!value || value.startsWith('-')) {
        exitWithUsage('--emit-sql requires a file path')
      }
      emitSqlPath = value
      index += 1
    } else {
      exitWithUsage(`Unknown argument: ${arg}`)
    }
  }

  if (apply && emitSqlPath) {
    exitWithUsage('--apply and --emit-sql cannot be combined')
  }

  return { help, dryRun, apply, emitSqlPath }
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function truncateTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim()
  if (!clean) return '(untitled)'
  if (clean.length <= 72) return clean
  return `${clean.slice(0, 69)}...`
}

function isStrictPublicScope(row: CorpusRow): boolean {
  if (Number(row.is_thailand_related) !== 1) return false
  if (row.rejection_reason !== null) return false
  if (row.relevance_confidence === null) return true
  return Number(row.relevance_confidence) >= MIN_PUBLIC_CONFIDENCE
}

function countValue(db: Database, sql: string): number {
  const row = db.query<CountRow, []>(sql).get()
  return Number(row?.n ?? 0)
}

function formatReasonBreakdown(plans: PlannedRow[]): Array<[string, number]> {
  const counts = new Map<string, number>()
  for (const plan of plans) {
    counts.set(plan.reason, (counts.get(plan.reason) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1]
    return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0
  })
}

function credibilityTierBreakdown(
  rows: CorpusRow[],
): Record<CredibilityTier, number> {
  const counts: Record<CredibilityTier, number> = { 1: 0, 2: 0, 3: 0 }
  for (const row of rows) {
    counts[classifyCredibilityTier(row).tier] += 1
  }
  return counts
}

function planCleanup(candidates: CorpusRow[]): PlannedRow[] {
  const planned = new Map<number, PlannedRow>()
  const accepted: CorpusRow[] = []

  for (const row of candidates) {
    const assessment = assessSourceQuality(row)
    if (!assessment.accepted) {
      const reason =
        assessment.rejectionReason ??
        formatRejectionReason(assessment.primaryReason ?? 'not_quantum_tech')
      planned.set(row.id, {
        id: row.id,
        platform: row.platform,
        title: row.title ?? '',
        reason,
      })
      continue
    }
    accepted.push(row)
  }

  const { duplicates } = selectUniqueSources(accepted)
  for (const row of duplicates) {
    if (planned.has(row.id)) continue
    planned.set(row.id, {
      id: row.id,
      platform: row.platform,
      title: row.title ?? '',
      reason: formatRejectionReason('duplicate_title'),
    })
  }

  return [...planned.values()].sort((a, b) => a.id - b.id)
}

function main(): void {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(USAGE)
    return
  }

  const repoRoot = resolve(import.meta.dir, '..')
  const defaultDbPath = resolve(repoRoot, 'data/processed/siamquantum_atlas.db')
  const configuredPath = process.env.SQLITE_PATH
  const dbPath =
    configuredPath && configuredPath.length > 0
      ? resolve(configuredPath)
      : defaultDbPath

  if (!existsSync(dbPath)) {
    console.error(`Error: SQLite database not found: ${dbPath}`)
    process.exit(1)
  }

  const mode = options.emitSqlPath
    ? 'emit-sql'
    : options.apply && !options.dryRun
      ? 'apply'
      : 'dry-run'
  const readOnly = mode !== 'apply'

  let db: Database
  try {
    db = new Database(dbPath, { readonly: readOnly })
  } catch (error) {
    console.error(
      `Error: failed to open SQLite database ${dbPath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
    process.exit(1)
  }

  try {
    const totalRows = countValue(db, 'SELECT COUNT(*) AS n FROM sources')
    const alreadyHidden = countValue(
      db,
      'SELECT COUNT(*) AS n FROM sources WHERE is_quantum_tech = 0',
    )
    const alreadyRejected = countValue(
      db,
      `SELECT COUNT(*) AS n FROM sources
       WHERE is_quantum_tech = 1 AND rejection_reason IS NOT NULL AND rejection_reason <> ''`,
    )
    const candidates = db
      .query<CorpusRow, []>(
        `SELECT ${SELECT_COLUMNS}
         FROM sources
         WHERE is_quantum_tech = 1 AND (rejection_reason IS NULL OR rejection_reason = '')
         ORDER BY id`,
      )
      .all()

    const strictScopeCandidates = candidates.filter(isStrictPublicScope)
    const plans = planCleanup(candidates)
    const plannedIds = new Set(plans.map((plan) => plan.id))
    const strictScopePlanned = strictScopeCandidates.filter((row) =>
      plannedIds.has(row.id),
    ).length
    const tierBreakdown = credibilityTierBreakdown(candidates)
    const breakdown = formatReasonBreakdown(plans)
    const shown = Math.min(30, plans.length)

    console.log(`Database: ${dbPath}`)
    console.log(`Mode: ${mode}`)
    console.log(`Total rows: ${totalRows}`)
    console.log(`Already soft-hidden (is_quantum_tech = 0): ${alreadyHidden}`)
    console.log(
      `Flagged rows left untouched (is_quantum_tech = 1 with rejection_reason): ${alreadyRejected}`,
    )
    console.log(`Visible candidates: ${candidates.length}`)
    console.log(
      `Candidates in strict public scope: ${strictScopeCandidates.length}`,
    )
    console.log(
      `Strict public-scope candidates to soft-hide: ${strictScopePlanned}`,
    )
    console.log(`Rows to soft-hide: ${plans.length}`)
    console.log('Breakdown by credibility_tier:')
    console.log(`  1 (institutional): ${tierBreakdown[1]}`)
    console.log(`  2 (verified_media): ${tierBreakdown[2]}`)
    console.log(`  3 (community): ${tierBreakdown[3]}`)
    console.log('Breakdown by reason:')
    if (breakdown.length === 0) {
      console.log('  (none)')
    } else {
      for (const [reason, count] of breakdown) {
        console.log(`  ${reason}: ${count}`)
      }
    }
    console.log(`Planned rows (showing ${shown} of ${plans.length}):`)
    if (plans.length === 0) {
      console.log('  (none)')
    } else {
      for (const plan of plans.slice(0, shown)) {
        console.log(
          `  id=${plan.id} platform=${plan.platform} title="${truncateTitle(
            plan.title,
          )}" reason=${plan.reason}`,
        )
      }
    }

    if (mode === 'emit-sql') {
      const sqlPath = resolve(options.emitSqlPath ?? '')
      mkdirSync(dirname(sqlPath), { recursive: true })
      const statements = [
        'BEGIN TRANSACTION;',
        ...plans.map(
          (plan) =>
            `UPDATE sources SET is_quantum_tech = 0, rejection_reason = ${sqlString(
              plan.reason,
            )} WHERE id = ${plan.id};`,
        ),
        'COMMIT;',
      ]
      writeFileSync(sqlPath, `${statements.join('\n')}\n`, 'utf8')
      console.log(`SQL written to: ${sqlPath}`)
      console.log(
        `Apply to remote D1 database qatlas_db with: wrangler d1 execute qatlas_db --remote --file="${sqlPath}"`,
      )
    } else if (mode === 'apply') {
      const update = db.prepare(
        'UPDATE sources SET is_quantum_tech = 0, rejection_reason = ? WHERE id = ? AND is_quantum_tech = 1',
      )
      const applyPlans = db.transaction((items: PlannedRow[]) => {
        let changes = 0
        for (const item of items) {
          const result = update.run(item.reason, item.id)
          changes += Number(result.changes)
        }
        return changes
      })
      const changed = Number(applyPlans(plans))
      console.log(`Rows actually updated: ${changed}`)
    } else {
      console.log('Dry run: no database changes made.')
    }
  } finally {
    db.close()
  }
}

try {
  main()
} catch (error) {
  console.error(
    `Error: ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exit(1)
}
