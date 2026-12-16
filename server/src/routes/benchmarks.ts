import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { currentUser, requireAdmin, requireUser, type LocalUser } from '../lib/auth'
import {
  MAX_SCORING_BYTES,
  contentTypeForArtifact,
  decodeText,
  isScorableArtifact,
  safeFileName,
  sha256Hex,
} from '../lib/artifacts'
import { fail, intParam, nowIso, ok, safeJsonParse } from '../lib/http'
import {
  ScorerError,
  scoreSubmission,
  type ScorerConfig,
  type ScorerDirection,
  type ScorerMetric,
} from '../lib/scorer'
import { compareSemver } from '../lib/semver'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'
import { getStorage } from '../lib/storage'

export const benchmarkRoutes = new Hono<AppEnv>()

type BenchmarkRow = {
  id: number
  slug: string
  owner_id: string
  title: string
  description: string | null
  task_type: string
  metric_name: string
  metric_direction: string
  dataset_id: number | null
  dataset_version_id: number | null
  ground_truth_key: string | null
  scorer_config_json: string
  status: string
  starts_at: string | null
  ends_at: string | null
  rules_text: string | null
  submission_limit_per_user: number | null
  submission_limit_per_team: number | null
  created_at: string
  updated_at: string
  dataset_slug?: string | null
  dataset_title?: string | null
  dataset_latest_version?: string | null
  dataset_version_tag?: string | null
  dataset_version_file?: string | null
  dataset_version_sha256?: string | null
  submission_count?: number
  participant_count?: number
  joined?: number | boolean
}

type CompetitionParticipantRow = {
  id: number
  benchmark_id: number
  user_id: string
  team_id: number | null
  joined_at: string
}

type BenchmarkSubmissionRow = {
  id: number
  benchmark_id: number
  user_id: string
  team_id: number | null
  title: string
  notes: string | null
  artifact_key: string
  sha256: string
  status: string
  score: number | null
  metrics_json: string | null
  error_text: string | null
  evaluated_at: string | null
  created_at: string
}

type DatasetVersionRow = {
  id: number
  dataset_id: number
  version_tag: string
  file_name: string
  content_type: string
  storage_key: string
  sha256: string
  size_bytes: number
}

const scorerConfigSchema = z
  .object({
    format: z.enum(['csv', 'tsv', 'json', 'jsonl', 'qasm']).optional(),
    id_column: z.string().trim().min(1).max(64).optional(),
    prediction_column: z.string().trim().min(1).max(64).optional(),
    target_column: z.string().trim().min(1).max(64).optional(),
    positive_label: z.string().trim().max(64).optional(),
    gate_metric: z.enum(['two_qubit', 'total']).optional(),
  })
  .passthrough()

const createBenchmarkSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    slug: slugSchema.optional(),
    description: z.string().trim().max(20_000).optional().nullable(),
    task_type: z.enum(['classification', 'regression', 'qasm']),
    metric_name: z.enum(['accuracy', 'f1', 'rmse', 'fidelity', 'gate_count']),
    metric_direction: z.enum(['asc', 'desc']).optional(),
    dataset_id: z.number().int().positive().optional().nullable(),
    dataset_version_id: z.number().int().positive().optional().nullable(),
    scorer_config: scorerConfigSchema.default({}),
    status: z.enum(['active', 'closed', 'draft']).default('active'),
    starts_at: z.string().trim().datetime({ offset: true }).optional().nullable(),
    ends_at: z.string().trim().datetime({ offset: true }).optional().nullable(),
    rules_text: z.string().trim().max(20_000).optional().nullable(),
    submission_limit_per_user: z.number().int().positive().max(1000).optional().nullable(),
    submission_limit_per_team: z.number().int().positive().max(1000).optional().nullable(),
  })
  .superRefine((value, ctx) => {
    const classificationMetric = value.metric_name === 'accuracy' || value.metric_name === 'f1'
    const regressionMetric = value.metric_name === 'rmse' || value.metric_name === 'fidelity'

    if (value.metric_name === 'gate_count' && value.task_type !== 'qasm') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'gate_count requires a qasm task.' })
    }
    if (value.task_type === 'qasm' && value.metric_name !== 'gate_count') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'qasm tasks require the gate_count metric.' })
    }
    if (classificationMetric && value.task_type !== 'classification') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'accuracy and f1 require a classification task.',
      })
    }
    if (regressionMetric && value.task_type !== 'regression') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'rmse and fidelity require a regression task.' })
    }
    if (value.metric_name === 'gate_count' && value.scorer_config.format && value.scorer_config.format !== 'qasm') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'gate_count requires qasm format.' })
    }
    if (value.metric_name !== 'gate_count' && value.scorer_config.format === 'qasm') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'QASM format only supports gate_count.' })
    }
    if (value.starts_at && value.ends_at && Date.parse(value.ends_at) <= Date.parse(value.starts_at)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ends_at must be after starts_at.' })
    }
  })

function benchmarkPayload(row: BenchmarkRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    task_type: row.task_type,
    metric_name: row.metric_name,
    metric_direction: row.metric_direction,
    status: row.status,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    rules_text: row.rules_text ?? null,
    submission_limit_per_user: row.submission_limit_per_user ?? null,
    submission_limit_per_team: row.submission_limit_per_team ?? null,
    scorer_config: safeJsonParse<Record<string, unknown>>(row.scorer_config_json, {}),
    dataset: row.dataset_id
      ? {
          id: row.dataset_id,
          slug: row.dataset_slug ?? null,
          title: row.dataset_title ?? null,
          latest_version: row.dataset_latest_version ?? null,
        }
      : null,
    dataset_version: row.dataset_version_id
      ? {
          id: row.dataset_version_id,
          version_tag: row.dataset_version_tag ?? null,
          file_name: row.dataset_version_file ?? null,
          sha256: row.dataset_version_sha256 ?? null,
        }
      : null,
    submission_count: Number(row.submission_count ?? 0),
    participant_count: Number(row.participant_count ?? 0),
    joined: Boolean(row.joined),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function submissionPayload(row: BenchmarkSubmissionRow, user: LocalUser) {
  return {
    id: row.id,
    benchmark_id: row.benchmark_id,
    user_id: row.user_id,
    team_id: row.team_id ?? null,
    title: row.title,
    notes: row.notes,
    sha256: row.sha256,
    status: row.status,
    score: row.score,
    metrics: safeJsonParse<Record<string, number>>(row.metrics_json, {}),
    evaluated_at: row.evaluated_at,
    created_at: row.created_at,
    user: {
      id: user.id,
      display_name: user.display_name,
      organization: user.organization,
      avatar_url: user.avatar_url,
    },
  }
}

type BenchmarkLookup =
  | { status: 'ok'; benchmark: BenchmarkRow }
  | { status: 'not_found' }
  | { status: 'ambiguous' }

function canViewBenchmark(benchmark: BenchmarkRow, user: LocalUser | null): boolean {
  if (benchmark.status !== 'draft') return true
  return Boolean(user && (user.role === 'admin' || user.id === benchmark.owner_id))
}

async function findBenchmark(
  sql: SqlClient,
  slug: string,
  user: LocalUser | null,
  ownerId?: string
): Promise<BenchmarkLookup> {
  const userId = user?.id ?? null
  const rows = ownerId
    ? await sql<BenchmarkRow[]>`
        SELECT b.*, d.slug AS dataset_slug, d.title AS dataset_title,
               d.latest_version AS dataset_latest_version,
               v.version_tag AS dataset_version_tag, v.file_name AS dataset_version_file,
               v.sha256 AS dataset_version_sha256,
               (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
               (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
               CASE WHEN ${userId} IS NOT NULL AND EXISTS (
                 SELECT 1 FROM competition_participants cp WHERE cp.benchmark_id = b.id AND cp.user_id = ${userId}
               ) THEN 1 ELSE 0 END AS joined
        FROM benchmarks b
        LEFT JOIN datasets d ON d.id = b.dataset_id
        LEFT JOIN dataset_versions v ON v.id = b.dataset_version_id
        WHERE b.slug = ${slug} AND b.owner_id = ${ownerId}
        LIMIT 1
      `
    : await sql<BenchmarkRow[]>`
        SELECT b.*, d.slug AS dataset_slug, d.title AS dataset_title,
               d.latest_version AS dataset_latest_version,
               v.version_tag AS dataset_version_tag, v.file_name AS dataset_version_file,
               v.sha256 AS dataset_version_sha256,
               (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
               (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
               CASE WHEN ${userId} IS NOT NULL AND EXISTS (
                 SELECT 1 FROM competition_participants cp WHERE cp.benchmark_id = b.id AND cp.user_id = ${userId}
               ) THEN 1 ELSE 0 END AS joined
        FROM benchmarks b
        LEFT JOIN datasets d ON d.id = b.dataset_id
        LEFT JOIN dataset_versions v ON v.id = b.dataset_version_id
        WHERE b.slug = ${slug}
      `

  const visible = rows.filter((row) => canViewBenchmark(row, user))
  const [first] = visible
  if (!first) return { status: 'not_found' }
  if (visible.length > 1) return { status: 'ambiguous' }
  return { status: 'ok', benchmark: first }
}

async function getDatasetVersion(
  sql: SqlClient,
  versionId: number
): Promise<DatasetVersionRow | null> {
  const [row] = await sql<DatasetVersionRow[]>`
    SELECT * FROM dataset_versions WHERE id = ${versionId} LIMIT 1
  `
  return row ?? null
}

async function resolveBenchmarkSlug(
  sql: SqlClient,
  ownerId: string,
  title: string,
  requested?: string
): Promise<{ ok: true; slug: string } | { ok: false }> {
  const ownerHasSlug = async (candidate: string) => {
    const [existing] = await sql<{ id: number }[]>`
      SELECT id FROM benchmarks WHERE owner_id = ${ownerId} AND slug = ${candidate} LIMIT 1
    `
    return Boolean(existing)
  }

  if (requested !== undefined) {
    if (await ownerHasSlug(requested)) return { ok: false }
    return { ok: true, slug: requested }
  }

  const slug = await allocateSuffixedSlug(slugify(title, 'benchmark'), ownerHasSlug)
  return { ok: true, slug }
}

benchmarkRoutes.get('/benchmarks', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const q = c.req.query('q')?.trim() ?? ''
  const status = c.req.query('status')?.trim() ?? ''
  const taskType = c.req.query('task_type')?.trim() ?? ''
  const metric = c.req.query('metric')?.trim() ?? ''
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const offset = (page - 1) * limit

  const conditions: string[] = []
  const params: unknown[] = []

  if (status && status !== 'all') {
    params.push(status)
    conditions.push(`b.status = $${params.length}`)
  }
  if (!user || user.role !== 'admin') {
    conditions.push("b.status <> 'draft'")
  }
  if (taskType) {
    params.push(taskType)
    conditions.push(`b.task_type = $${params.length}`)
  }
  if (metric) {
    params.push(metric)
    conditions.push(`b.metric_name = $${params.length}`)
  }
  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&')
    params.push(`%${escaped}%`)
    conditions.push(
      `(b.title LIKE $${params.length} ESCAPE '\\' OR b.description LIKE $${params.length} ESCAPE '\\')`
    )
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const [countRow] = await sql.unsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM benchmarks b ${where}`,
    params
  )
  const userJoinExpr = user
    ? (() => {
        params.push(user.id)
        return `CASE WHEN EXISTS (SELECT 1 FROM competition_participants cp WHERE cp.benchmark_id = b.id AND cp.user_id = $${params.length}) THEN 1 ELSE 0 END AS joined`
      })()
    : '0 AS joined'

  const rows = await sql.unsafe<BenchmarkRow[]>(
    `SELECT b.*, d.slug AS dataset_slug, d.title AS dataset_title,
            d.latest_version AS dataset_latest_version,
            v.version_tag AS dataset_version_tag, v.file_name AS dataset_version_file,
            v.sha256 AS dataset_version_sha256,
            (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
            (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
            ${userJoinExpr}
     FROM benchmarks b
     LEFT JOIN datasets d ON d.id = b.dataset_id
     LEFT JOIN dataset_versions v ON v.id = b.dataset_version_id
     ${where}
     ORDER BY CASE WHEN b.status = 'active' THEN 0 ELSE 1 END, b.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  )

  return ok(c, {
    items: rows.map(benchmarkPayload),
    page,
    limit,
    total: countRow?.total ?? 0,
  })
})

benchmarkRoutes.get('/benchmarks/:slug', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'benchmark_slug_ambiguous',
      'Multiple benchmarks share this slug; specify ?owner=<owner_id>.'
    )
  }
  return ok(c, { benchmark: benchmarkPayload(lookup.benchmark) })
})

benchmarkRoutes.get('/benchmarks/:slug/participation', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'benchmark_slug_ambiguous',
      'Multiple benchmarks share this slug; specify ?owner=<owner_id>.'
    )
  }

  const benchmark = lookup.benchmark
  let participant: CompetitionParticipantRow | null = null
  if (user) {
    const [row] = await sql<CompetitionParticipantRow[]>`
      SELECT id, benchmark_id, user_id, team_id, joined_at
      FROM competition_participants
      WHERE benchmark_id = ${benchmark.id} AND user_id = ${user.id}
      LIMIT 1
    `
    participant = row ?? null
  }

  return ok(c, {
    joined: Boolean(participant),
    participant_count: Number(benchmark.participant_count ?? 0),
    participant,
  })
})

const joinCompetitionSchema = z.object({
  team_id: z.number().int().positive().optional().nullable(),
})

benchmarkRoutes.post('/benchmarks/:slug/join', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'benchmark_slug_ambiguous',
      'Multiple benchmarks share this slug; specify ?owner=<owner_id>.'
    )
  }

  const benchmark = lookup.benchmark
  const rawBody = await c.req.json().catch(() => ({}))
  const parsed = joinCompetitionSchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    return fail(c, 422, 'competition_join_invalid', 'Invalid competition join payload.', parsed.error.flatten())
  }

  const [existing] = await sql<CompetitionParticipantRow[]>`
    SELECT id, benchmark_id, user_id, team_id, joined_at
    FROM competition_participants
    WHERE benchmark_id = ${benchmark.id} AND user_id = ${user.id}
    LIMIT 1
  `
  if (existing) {
    return ok(c, {
      joined: true,
      already_joined: true,
      participant: existing,
      participant_count: Number(benchmark.participant_count ?? 1),
    })
  }

  if (benchmark.status !== 'active') {
    return fail(c, 409, 'benchmark_closed', 'This competition is not open for joining.')
  }
  if (benchmark.ends_at && Date.parse(benchmark.ends_at) < Date.now()) {
    return fail(c, 409, 'benchmark_ended', 'This competition has ended.')
  }

  let teamId: number | null = null
  if (parsed.data.team_id) {
    const [member] = await sql<{ id: number }[]>`
      SELECT id FROM team_members
      WHERE team_id = ${parsed.data.team_id} AND user_id = ${user.id} AND status = 'accepted'
      LIMIT 1
    `
    if (!member) {
      return fail(c, 403, 'team_forbidden', 'You must be an accepted member of this team to join with it.')
    }
    teamId = parsed.data.team_id
  }

  const joinedAt = nowIso()
  const [participant] = await sql<CompetitionParticipantRow[]>`
    INSERT INTO competition_participants (benchmark_id, user_id, team_id, joined_at)
    VALUES (${benchmark.id}, ${user.id}, ${teamId}, ${joinedAt})
    ON CONFLICT (benchmark_id, user_id) DO UPDATE SET user_id = excluded.user_id
    RETURNING id, benchmark_id, user_id, team_id, joined_at
  `
  const [countRow] = await sql<{ count: number }[]>`
    SELECT COUNT(*) AS count FROM competition_participants WHERE benchmark_id = ${benchmark.id}
  `

  return c.json(
    {
      ok: true,
      data: {
        joined: true,
        already_joined: false,
        participant,
        participant_count: Number(countRow?.count ?? 1),
      },
      error: null,
    },
    201
  )
})

benchmarkRoutes.post('/benchmarks', async (c) => {
  const sql = getSql(c)
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const parsed = createBenchmarkSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_invalid', 'Invalid benchmark fields.', parsed.error.flatten())
  }

  let datasetId = parsed.data.dataset_id ?? null
  let datasetVersionId = parsed.data.dataset_version_id ?? null

  if (datasetVersionId !== null) {
    const version = await getDatasetVersion(sql, datasetVersionId)
    if (!version) {
      return fail(c, 422, 'benchmark_dataset_version_invalid', 'Dataset version not found.')
    }
    if (datasetId !== null && datasetId !== version.dataset_id) {
      return fail(
        c,
        422,
        'benchmark_dataset_version_invalid',
        'Dataset version does not belong to the selected dataset.'
      )
    }
    datasetId = version.dataset_id
  } else if (datasetId !== null) {
    const versions = await sql<DatasetVersionRow[]>`
      SELECT * FROM dataset_versions
      WHERE dataset_id = ${datasetId}
    `
    if (versions.length === 0) {
      return fail(c, 422, 'benchmark_dataset_version_invalid', 'Dataset has no published versions.')
    }
    versions.sort((a, b) => compareSemver(b.version_tag, a.version_tag) || b.id - a.id)
    const [latest] = versions
    if (!latest) {
      return fail(c, 422, 'benchmark_dataset_version_invalid', 'Dataset has no published versions.')
    }
    datasetVersionId = latest.id
  }

  if (parsed.data.metric_name !== 'gate_count' && (datasetId === null || datasetVersionId === null)) {
    return fail(
      c,
      422,
      'benchmark_dataset_required',
      'This metric requires a dataset with a published ground truth version.'
    )
  }

  if (datasetId !== null) {
    const [dataset] = await sql<{ id: number }[]>`
      SELECT id FROM datasets WHERE id = ${datasetId} LIMIT 1
    `
    if (!dataset) return fail(c, 422, 'benchmark_dataset_invalid', 'Dataset not found.')
  }

  const slugResult = await resolveBenchmarkSlug(sql, admin.id, parsed.data.title, parsed.data.slug)
  if (!slugResult.ok) {
    return fail(c, 409, 'benchmark_slug_taken', 'A benchmark with this slug already exists.')
  }
  const slug = slugResult.slug
  const direction: ScorerDirection =
    parsed.data.metric_direction ??
    (parsed.data.metric_name === 'gate_count' || parsed.data.metric_name === 'rmse' ? 'asc' : 'desc')
  const startsAt = parsed.data.starts_at ? new Date(parsed.data.starts_at).toISOString() : null
  const endsAt = parsed.data.ends_at ? new Date(parsed.data.ends_at).toISOString() : null
  const now = nowIso()

  let row: BenchmarkRow | undefined
  try {
    ;[row] = await sql<BenchmarkRow[]>`
      INSERT INTO benchmarks
        (slug, owner_id, title, description, task_type, metric_name, metric_direction,
         dataset_id, dataset_version_id, ground_truth_key, scorer_config_json, status,
         starts_at, ends_at, rules_text, submission_limit_per_user, submission_limit_per_team,
         created_at, updated_at)
      VALUES
        (${slug}, ${admin.id}, ${parsed.data.title}, ${parsed.data.description ?? null},
         ${parsed.data.task_type}, ${parsed.data.metric_name}, ${direction},
         ${datasetId}, ${datasetVersionId}, ${null},
         ${JSON.stringify(parsed.data.scorer_config)}, ${parsed.data.status},
         ${startsAt}, ${endsAt}, ${parsed.data.rules_text ?? null},
         ${parsed.data.submission_limit_per_user ?? null},
         ${parsed.data.submission_limit_per_team ?? null}, ${now}, ${now})
      RETURNING *
    `
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE')) {
      return fail(c, 409, 'benchmark_slug_taken', 'A benchmark with this slug already exists.')
    }
    throw error
  }

  if (!row) return fail(c, 500, 'benchmark_create_failed', 'Failed to create the benchmark.')
  const created = await findBenchmark(sql, row.slug, admin, admin.id)
  return c.json(
    {
      ok: true,
      data: {
        benchmark: created.status === 'ok' ? benchmarkPayload(created.benchmark) : benchmarkPayload(row),
      },
      error: null,
    },
    201
  )
})

benchmarkRoutes.post('/benchmarks/:slug/submissions', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'benchmark_slug_ambiguous',
      'Multiple benchmarks share this slug; specify ?owner=<owner_id>.'
    )
  }
  const benchmark = lookup.benchmark
  if (benchmark.status !== 'active') {
    return fail(c, 409, 'benchmark_closed', 'This benchmark is not accepting submissions.')
  }

  const now = nowIso()
  const nowMs = Date.now()
  if (benchmark.starts_at && Date.parse(benchmark.starts_at) > nowMs) {
    return fail(c, 409, 'benchmark_not_started', 'This benchmark has not started yet.')
  }
  if (benchmark.ends_at && Date.parse(benchmark.ends_at) < nowMs) {
    return fail(c, 409, 'benchmark_ended', 'This benchmark has ended.')
  }

  const body = await c.req.parseBody()
  const file = body.file
  if (!(file instanceof File)) {
    return fail(c, 422, 'benchmark_file_required', 'A submission artifact file is required.')
  }

  const titleValue = typeof body.title === 'string' ? body.title.trim() : ''
  if (!titleValue || titleValue.length > 200) {
    return fail(c, 422, 'benchmark_submission_invalid', 'A submission title is required.')
  }
  const notesValue = typeof body.notes === 'string' ? body.notes.trim() || null : null
  if (notesValue && notesValue.length > 2000) {
    return fail(c, 422, 'benchmark_submission_invalid', 'Submission notes are too long.')
  }

  let teamId: number | null = null
  if (typeof body.team_id === 'string' && body.team_id.trim()) {
    const parsedTeamId = Number(body.team_id.trim())
    if (!Number.isInteger(parsedTeamId) || parsedTeamId <= 0) {
      return fail(c, 422, 'benchmark_submission_invalid', 'Invalid team_id.')
    }
    const [member] = await sql<{ id: number }[]>`
      SELECT id FROM team_members
      WHERE team_id = ${parsedTeamId} AND user_id = ${user.id} AND status = 'accepted'
      LIMIT 1
    `
    if (!member) {
      return fail(c, 403, 'team_forbidden', 'You must be an accepted member of this team to submit.')
    }
    teamId = parsedTeamId
  }

  if (teamId !== null && benchmark.submission_limit_per_team) {
    const [teamCount] = await sql<{ count: number }[]>`
      SELECT COUNT(*) AS count FROM benchmark_submissions
      WHERE benchmark_id = ${benchmark.id} AND team_id = ${teamId} AND status <> 'disqualified'
    `
    if (Number(teamCount?.count ?? 0) >= benchmark.submission_limit_per_team) {
      return fail(
        c,
        409,
        'benchmark_submission_limit_exceeded',
        `Team submission limit (${benchmark.submission_limit_per_team}) reached for this competition.`
      )
    }
  }
  if (benchmark.submission_limit_per_user) {
    const [userCount] = await sql<{ count: number }[]>`
      SELECT COUNT(*) AS count FROM benchmark_submissions
      WHERE benchmark_id = ${benchmark.id} AND user_id = ${user.id} AND status <> 'disqualified'
    `
    if (Number(userCount?.count ?? 0) >= benchmark.submission_limit_per_user) {
      return fail(
        c,
        409,
        'benchmark_submission_limit_exceeded',
        `User submission limit (${benchmark.submission_limit_per_user}) reached for this competition.`
      )
    }
  }

  if (file.size <= 0 || file.size > MAX_SCORING_BYTES) {
    return fail(
      c,
      422,
      'benchmark_file_size_invalid',
      'Submission artifact must be between 1 byte and 25 MB.'
    )
  }
  if (!isScorableArtifact(file.name)) {
    return fail(
      c,
      422,
      'benchmark_file_type_invalid',
      'Submission artifact must be CSV, TSV, JSON, JSONL, or QASM.'
    )
  }

  const storage = getStorage(c)
  if (!storage) {
    return fail(c, 503, 'storage_not_configured', 'Object storage is not configured.')
  }

  const config = safeJsonParse<ScorerConfig>(benchmark.scorer_config_json, {})
  const metric = benchmark.metric_name as ScorerMetric
  let groundTruth: { content: string; fileName: string } | undefined

  if (metric !== 'gate_count') {
    if (!benchmark.dataset_version_id) {
      return fail(
        c,
        422,
        'benchmark_ground_truth_unavailable',
        'Benchmark ground truth is not configured.'
      )
    }
    const version = await getDatasetVersion(sql, benchmark.dataset_version_id)
    if (!version) {
      return fail(
        c,
        422,
        'benchmark_ground_truth_unavailable',
        'Benchmark ground truth version is missing.'
      )
    }
    if (version.size_bytes > MAX_SCORING_BYTES) {
      return fail(
        c,
        422,
        'benchmark_ground_truth_unavailable',
        'Benchmark ground truth artifact is too large to score.'
      )
    }
    if (!isScorableArtifact(version.file_name)) {
      return fail(
        c,
        422,
        'benchmark_ground_truth_unavailable',
        'Benchmark ground truth artifact format is not supported for scoring.'
      )
    }
    const object = await storage.get(version.storage_key)
    if (!object) {
      return fail(
        c,
        422,
        'benchmark_ground_truth_unavailable',
        'Benchmark ground truth artifact is missing from storage.'
      )
    }
    groundTruth = {
      content: await new Response(object.body).text(),
      fileName: version.file_name,
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const sha256 = sha256Hex(bytes)
  const content = decodeText(bytes)

  let result
  try {
    result = scoreSubmission({
      metric,
      config,
      submission: { content, fileName: file.name },
      groundTruth,
    })
  } catch (error) {
    if (error instanceof ScorerError) {
      return fail(c, 422, 'benchmark_submission_invalid', error.message)
    }
    throw error
  }

  const fileName = safeFileName(file.name)
  const contentType = contentTypeForArtifact(file.name, file.type)
  const storageKey = `benchmarks/${benchmark.id}/submissions/${crypto.randomUUID()}-${fileName}`

  await storage.put(storageKey, bytes, contentType)

  let submission: BenchmarkSubmissionRow | undefined
  try {
    ;[submission] = await sql<BenchmarkSubmissionRow[]>`
      INSERT INTO benchmark_submissions
        (benchmark_id, user_id, team_id, title, notes, artifact_key, sha256, status, score,
         metrics_json, error_text, evaluated_at, created_at)
      VALUES
        (${benchmark.id}, ${user.id}, ${teamId}, ${titleValue}, ${notesValue}, ${storageKey}, ${sha256},
         'scored', ${result.score}, ${JSON.stringify(result.metrics)}, NULL, ${now}, ${now})
      RETURNING *
    `
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined)
    throw error
  }

  if (!submission) {
    await storage.delete(storageKey).catch(() => undefined)
    return fail(c, 500, 'benchmark_submission_failed', 'Failed to record the submission.')
  }

  return c.json(
    {
      ok: true,
      data: {
        submission: submissionPayload(submission, user),
        benchmark: {
          id: benchmark.id,
          slug: benchmark.slug,
          metric_name: benchmark.metric_name,
          metric_direction: benchmark.metric_direction,
        },
      },
      error: null,
    },
    201
  )
})
