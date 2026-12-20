import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { currentUser, requireAdmin, requireCookieAuth, requireScope, requireUser, type LocalUser } from '../lib/auth'
import {
  MAX_SCORING_BYTES,
  contentTypeForArtifact,
  decodeText,
  isScorableArtifact,
  safeFileName,
  sha256Hex,
} from '../lib/artifacts'
import { fail, intParam, nowIso, ok, safeJsonParse } from '../lib/http'
import { getCourseRef, getDatasetRef, getModelRef, type EntityRef } from '../lib/refs'
import {
  benchmarkVisibility,
  canManageBenchmark,
  canViewBenchmarkRecord,
} from '../lib/benchmarkAccess'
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
import { syncMedalsForAll } from './community'

export const benchmarkRoutes = new Hono<AppEnv>()

type BenchmarkRow = {
  id: number
  slug: string
  owner_id: string
  title: string
  subtitle: string | null
  description: string | null
  visibility: string | null
  version: number | null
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
  description_sections_json: string | null
  citation_text: string | null
  provenance_sources_json: string | null
  provenance_citations_json: string | null
  created_at: string
  updated_at: string
  dataset_slug?: string | null
  dataset_title?: string | null
  dataset_latest_version?: string | null
  dataset_version_tag?: string | null
  dataset_version_file?: string | null
  dataset_version_sha256?: string | null
  owner_display_name?: string | null
  owner_avatar?: string | null
  owner_handle?: string | null
  submission_count?: number
  participant_count?: number
  joined?: number | boolean
}

type BenchmarkCollaboratorRow = {
  id: number
  benchmark_id: number
  user_id: string
  role: string
  created_at: string
  display_name?: string | null
  handle?: string | null
  avatar_url?: string | null
}

type BenchmarkTaskRow = {
  id: number
  slug: string
  owner_id: string
  title: string
  description: string
  task_type: string
  metric_name: string
  metric_direction: string
  dataset_id: number | null
  visibility: string
  created_at: string
  updated_at: string
  sort_order?: number | null
  owner_display_name?: string | null
  owner_handle?: string | null
  owner_avatar_url?: string | null
  dataset_slug?: string | null
  dataset_title?: string | null
}

type BenchmarkTaskLinkRow = {
  id: number
  benchmark_id: number
  task_id: number
  sort_order: number
  created_at: string
}

type BenchmarkModelScoreRow = {
  id: number
  benchmark_id: number
  task_id: number
  model_id: number
  score: number
  submitted_by: string | null
  notes: string | null
  created_at: string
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
    task_type: z.enum(['classification', 'regression', 'qasm', 'suite']),
    metric_name: z.enum(['accuracy', 'f1', 'rmse', 'fidelity', 'gate_count', 'score']),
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
    if (value.metric_name === 'score' && value.task_type !== 'suite') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'score requires a suite task.' })
    }
    if (value.task_type === 'suite' && value.metric_name !== 'score') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'suite tasks require the score metric.' })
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

const createSuiteBenchmarkSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(500).optional(),
  slug: slugSchema.optional(),
  visibility: z.enum(['private', 'public']).optional(),
  description: z.string().trim().max(20_000).optional().nullable(),
  task_type: z.literal('suite').optional(),
  metric_name: z.literal('score').optional(),
  metric_direction: z.enum(['asc', 'desc']).optional(),
})

const descriptionSectionSchema = z.object({
  id: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20_000),
})

const provenanceLinkSchema = z.object({
  label: z.string().trim().min(1).max(200),
  url: z.string().trim().min(1).max(2000),
})

const patchBenchmarkSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    subtitle: z.string().trim().max(500).optional(),
    description: z.string().trim().max(20_000).optional().nullable(),
    description_sections: z.array(descriptionSectionSchema).optional(),
    visibility: z.enum(['private', 'public']).optional(),
    citation_text: z.string().trim().max(20_000).optional(),
    provenance_sources: z.array(provenanceLinkSchema).max(30).optional(),
    provenance_citations: z.array(provenanceLinkSchema).max(30).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one benchmark field is required.',
  })

const addCollaboratorSchema = z.object({
  identifier: z.string().trim().max(200).optional(),
  handle: z.string().trim().max(100).optional(),
  email: z.string().trim().max(200).optional(),
  role: z.enum(['editor', 'viewer']).default('editor'),
})

const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).default(''),
  task_type: z.enum(['classification', 'regression', 'qasm', 'other', 'suite']).default('classification'),
  metric_name: z.string().trim().min(1).max(64).default('accuracy'),
  metric_direction: z.enum(['asc', 'desc']).default('desc'),
  dataset_id: z.number().int().positive().nullable().optional(),
  visibility: z.enum(['private', 'public']).default('private'),
})

const attachTaskSchema = z.object({
  task_id: z.number().int().positive(),
  sort_order: z.number().int().min(0).optional(),
})

const createAndAttachTaskSchema = createTaskSchema.extend({
  sort_order: z.number().int().min(0).optional(),
})

const createModelScoreSchema = z.object({
  task_id: z.number().int().positive(),
  model_id: z.number().int().positive(),
  score: z.number().finite(),
  notes: z.string().trim().max(2000).default(''),
})

type DescriptionSection = { id: string; title: string; body: string }
type ProvenanceLink = { label: string; url: string }

type CreateTaskInput = {
  title: string
  description: string
  task_type: string
  metric_name: string
  metric_direction: string
  dataset_id: number | null
  visibility: string
}

function parseDescriptionSections(raw: unknown): DescriptionSection[] {
  const parsed = typeof raw === 'string' ? safeJsonParse<unknown>(raw, []) : raw
  if (!Array.isArray(parsed)) return []
  const sections: DescriptionSection[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const title = typeof record.title === 'string' ? record.title : ''
    const body = typeof record.body === 'string' ? record.body : ''
    if (!title && !body) continue
    sections.push({
      id: typeof record.id === 'string' ? record.id : '',
      title,
      body,
    })
  }
  return sections
}

function parseProvenanceLinks(raw: unknown): ProvenanceLink[] {
  const parsed = typeof raw === 'string' ? safeJsonParse<unknown>(raw, []) : raw
  if (!Array.isArray(parsed)) return []
  const links: ProvenanceLink[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const label = typeof record.label === 'string' ? record.label : ''
    const url = typeof record.url === 'string' ? record.url : ''
    if (!label && !url) continue
    links.push({ label, url })
  }
  return links
}

function isLegacyBenchmarkCreationPayload(body: Record<string, unknown>): boolean {
  const legacyTaskType = 'task_type' in body && body.task_type !== 'suite'
  const legacyMetric = 'metric_name' in body && body.metric_name !== 'score'
  const hasDatasetOrScorer = ['dataset_id', 'dataset_version_id', 'scorer_config', 'ground_truth_key'].some(
    (key) => key in body
  )
  const hasCompetitionFields = [
    'starts_at',
    'ends_at',
    'rules_text',
    'submission_limit_per_user',
    'submission_limit_per_team',
  ].some((key) => key in body)
  return legacyTaskType || legacyMetric || hasDatasetOrScorer || hasCompetitionFields
}

function benchmarkPayload(row: BenchmarkRow, usedInCourses?: EntityRef[]) {
  const payload = {
    id: row.id,
    slug: row.slug,
    owner_id: row.owner_id,
    owner: row.owner_id
      ? {
          id: row.owner_id,
          display_name: row.owner_display_name ?? row.owner_id,
          avatar: row.owner_avatar ?? null,
        }
      : null,
    owner_handle: row.owner_handle ?? null,
    title: row.title,
    subtitle: row.subtitle ?? '',
    description: row.description,
    visibility: benchmarkVisibility(row.visibility),
    version: Number(row.version ?? 1),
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
    description_sections: parseDescriptionSections(row.description_sections_json),
    citation_text: row.citation_text ?? '',
    provenance_sources: parseProvenanceLinks(row.provenance_sources_json),
    provenance_citations: parseProvenanceLinks(row.provenance_citations_json),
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
  return usedInCourses !== undefined ? { ...payload, used_in_courses: usedInCourses } : payload
}

function collaboratorPayload(row: BenchmarkCollaboratorRow) {
  return {
    id: row.id,
    user_id: row.user_id,
    role: row.role,
    created_at: row.created_at,
    user: {
      id: row.user_id,
      display_name: row.display_name ?? row.user_id,
      handle: row.handle ?? null,
      avatar_url: row.avatar_url ?? null,
    },
  }
}

function taskPayload(row: BenchmarkTaskRow) {
  const payload: Record<string, unknown> = {
    id: row.id,
    slug: row.slug,
    owner_id: row.owner_id,
    title: row.title,
    description: row.description ?? '',
    task_type: row.task_type,
    metric_name: row.metric_name,
    metric_direction: row.metric_direction,
    dataset_id: row.dataset_id ?? null,
    visibility: row.visibility === 'public' ? 'public' : 'private',
    created_at: row.created_at,
    updated_at: row.updated_at,
    owner: row.owner_id
      ? {
          id: row.owner_id,
          display_name: row.owner_display_name ?? row.owner_id,
          handle: row.owner_handle ?? null,
          avatar_url: row.owner_avatar_url ?? null,
        }
      : null,
    dataset: row.dataset_id
      ? {
          id: row.dataset_id,
          slug: row.dataset_slug ?? null,
          title: row.dataset_title ?? null,
        }
      : null,
  }
  if (row.sort_order !== undefined && row.sort_order !== null) {
    payload.sort_order = Number(row.sort_order)
  }
  return payload
}

function taskLinkPayload(row: BenchmarkTaskLinkRow) {
  return {
    id: row.id,
    benchmark_id: row.benchmark_id,
    task_id: row.task_id,
    sort_order: Number(row.sort_order),
    created_at: row.created_at,
  }
}

async function listBenchmarkCollaborators(sql: SqlClient, benchmarkId: number) {
  const rows = await sql<BenchmarkCollaboratorRow[]>`
    SELECT bc.id, bc.benchmark_id, bc.user_id, bc.role, bc.created_at,
           u.display_name, u.handle, u.avatar_url
    FROM benchmark_collaborators bc
    LEFT JOIN local_users u ON u.id = bc.user_id
    WHERE bc.benchmark_id = ${benchmarkId}
    ORDER BY CASE WHEN bc.role = 'owner' THEN 0 ELSE 1 END, bc.created_at ASC, bc.id ASC
  `
  return rows.map(collaboratorPayload)
}

async function listBenchmarkTasks(sql: SqlClient, benchmarkId: number) {
  const rows = await sql<BenchmarkTaskRow[]>`
    SELECT t.id, t.slug, t.owner_id, t.title, t.description, t.task_type,
           t.metric_name, t.metric_direction, t.dataset_id, t.visibility,
           t.created_at, t.updated_at, l.sort_order,
           u.display_name AS owner_display_name, u.handle AS owner_handle,
           u.avatar_url AS owner_avatar_url,
           d.slug AS dataset_slug, d.title AS dataset_title
    FROM benchmark_task_links l
    INNER JOIN benchmark_tasks t ON t.id = l.task_id
    LEFT JOIN local_users u ON u.id = t.owner_id
    LEFT JOIN datasets d ON d.id = t.dataset_id
    WHERE l.benchmark_id = ${benchmarkId}
    ORDER BY l.sort_order ASC, l.id ASC
  `
  return rows.map(taskPayload)
}

async function benchmarkDetailPayload(
  sql: SqlClient,
  row: BenchmarkRow,
  usedInCourses?: EntityRef[]
) {
  const base = benchmarkPayload(row, usedInCourses)
  const collaborators = await listBenchmarkCollaborators(sql, row.id)
  const tasks = await listBenchmarkTasks(sql, row.id)
  return { ...base, collaborators, tasks }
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

function failBenchmarkLookup(
  c: Parameters<typeof fail>[0],
  lookup: Exclude<BenchmarkLookup, { status: 'ok' }>
) {
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'benchmark_slug_ambiguous',
      'Multiple benchmarks share this slug; specify ?owner=<owner_id>.'
    )
  }
  return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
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
               u.display_name AS owner_display_name, u.avatar_url AS owner_avatar,
               u.handle AS owner_handle,
               (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
               (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
               CASE WHEN ${userId} IS NOT NULL AND EXISTS (
                 SELECT 1 FROM competition_participants cp WHERE cp.benchmark_id = b.id AND cp.user_id = ${userId}
               ) THEN 1 ELSE 0 END AS joined
        FROM benchmarks b
        LEFT JOIN local_users u ON u.id = b.owner_id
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
               u.display_name AS owner_display_name, u.avatar_url AS owner_avatar,
               u.handle AS owner_handle,
               (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
               (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
               CASE WHEN ${userId} IS NOT NULL AND EXISTS (
                 SELECT 1 FROM competition_participants cp WHERE cp.benchmark_id = b.id AND cp.user_id = ${userId}
               ) THEN 1 ELSE 0 END AS joined
        FROM benchmarks b
        LEFT JOIN local_users u ON u.id = b.owner_id
        LEFT JOIN datasets d ON d.id = b.dataset_id
        LEFT JOIN dataset_versions v ON v.id = b.dataset_version_id
        WHERE b.slug = ${slug}
      `

  const visible: BenchmarkRow[] = []
  for (const row of rows) {
    if (await canViewBenchmarkRecord(sql, row, user)) visible.push(row)
  }
  const [first] = visible
  if (!first) return { status: 'not_found' }
  if (visible.length > 1) return { status: 'ambiguous' }
  return { status: 'ok', benchmark: first }
}

async function findTaskRow(sql: SqlClient, taskId: number): Promise<BenchmarkTaskRow | null> {
  const [row] = await sql<BenchmarkTaskRow[]>`
    SELECT t.*, u.display_name AS owner_display_name, u.handle AS owner_handle,
           u.avatar_url AS owner_avatar_url,
           d.slug AS dataset_slug, d.title AS dataset_title
    FROM benchmark_tasks t
    LEFT JOIN local_users u ON u.id = t.owner_id
    LEFT JOIN datasets d ON d.id = t.dataset_id
    WHERE t.id = ${taskId}
    LIMIT 1
  `
  return row ?? null
}

async function insertTaskForUser(
  sql: SqlClient,
  user: LocalUser,
  input: CreateTaskInput
): Promise<BenchmarkTaskRow> {
  const ownerHasSlug = async (candidate: string) => {
    const [found] = await sql<{ id: number }[]>`
      SELECT id FROM benchmark_tasks
      WHERE owner_id = ${user.id} AND slug = ${candidate}
      LIMIT 1
    `
    return Boolean(found)
  }
  const slug = await allocateSuffixedSlug(slugify(input.title, 'task'), ownerHasSlug)
  const now = nowIso()
  const [inserted] = await sql<{ id: number }[]>`
    INSERT INTO benchmark_tasks
      (slug, owner_id, title, description, task_type, metric_name, metric_direction,
       dataset_id, visibility, created_at, updated_at)
    VALUES
      (${slug}, ${user.id}, ${input.title}, ${input.description}, ${input.task_type},
       ${input.metric_name}, ${input.metric_direction}, ${input.dataset_id},
       ${input.visibility}, ${now}, ${now})
    RETURNING id
  `
  if (!inserted) throw new Error('Failed to create benchmark task.')
  const task = await findTaskRow(sql, inserted.id)
  if (!task) throw new Error('Failed to load benchmark task.')
  return task
}

async function nextTaskSortOrder(sql: SqlClient, benchmarkId: number): Promise<number> {
  const [row] = await sql<{ max_order: number | null }[]>`
    SELECT MAX(sort_order) AS max_order
    FROM benchmark_task_links
    WHERE benchmark_id = ${benchmarkId}
  `
  const maxOrder = row?.max_order
  return (typeof maxOrder === 'number' && Number.isFinite(maxOrder) ? maxOrder : 0) + 1
}

async function insertTaskLink(
  sql: SqlClient,
  benchmarkId: number,
  taskId: number,
  sortOrder: number
): Promise<BenchmarkTaskLinkRow> {
  const [link] = await sql<BenchmarkTaskLinkRow[]>`
    INSERT INTO benchmark_task_links (benchmark_id, task_id, sort_order, created_at)
    VALUES (${benchmarkId}, ${taskId}, ${sortOrder}, ${nowIso()})
    RETURNING id, benchmark_id, task_id, sort_order, created_at
  `
  if (!link) throw new Error('Failed to attach benchmark task.')
  return link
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
  if (!user) {
    conditions.push("b.status <> 'draft' AND b.visibility <> 'private'")
  } else if (user.role !== 'admin') {
    params.push(user.id)
    conditions.push(
      `((b.status <> 'draft' AND b.visibility <> 'private') OR b.owner_id = $${params.length} OR EXISTS (
        SELECT 1 FROM benchmark_collaborators bc
        WHERE bc.benchmark_id = b.id AND bc.user_id = $${params.length}
      ))`
    )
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
            u.display_name AS owner_display_name, u.avatar_url AS owner_avatar,
            u.handle AS owner_handle,
            (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count,
            (SELECT COUNT(*) FROM competition_participants cp WHERE cp.benchmark_id = b.id) AS participant_count,
            ${userJoinExpr}
     FROM benchmarks b
     LEFT JOIN local_users u ON u.id = b.owner_id
     LEFT JOIN datasets d ON d.id = b.dataset_id
     LEFT JOIN dataset_versions v ON v.id = b.dataset_version_id
     ${where}
     ORDER BY CASE WHEN b.status = 'active' THEN 0 ELSE 1 END, b.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  )

  return ok(c, {
    items: rows.map((row) => benchmarkPayload(row)),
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
  const courseRows = await sql<{ course_id: number }[]>`
    SELECT DISTINCT course_id FROM course_lessons
    WHERE benchmark_id = ${lookup.benchmark.id}
    ORDER BY course_id ASC
  `
  const courseRefs = await Promise.all(
    courseRows.map((row) => getCourseRef(sql, Number(row.course_id), user))
  )
  const usedInCourses = courseRefs.filter((course): course is EntityRef => course !== null)
  const benchmark = await benchmarkDetailPayload(sql, lookup.benchmark, usedInCourses)
  return ok(c, { benchmark })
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
  const user = await requireCookieAuth(c)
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
      return fail(c, 403, 'team_membership_required', 'You must be an accepted member of this team to join with it.')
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
  const rawBody = await c.req.json().catch(() => null)
  const plainBody =
    rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : {}
  const legacy = isLegacyBenchmarkCreationPayload(plainBody)

  let actor: LocalUser
  if (legacy) {
    const admin = await requireAdmin(c)
    if (admin instanceof Response) return admin
    actor = admin
  } else {
    const user = await requireUser(c)
    if (user instanceof Response) return user
    actor = user
  }

  if (!legacy) {
    const parsed = createSuiteBenchmarkSchema.safeParse(rawBody)
    if (!parsed.success) {
      return fail(c, 422, 'benchmark_invalid', 'Invalid benchmark fields.', parsed.error.flatten())
    }
    const slugResult = await resolveBenchmarkSlug(sql, actor.id, parsed.data.title, parsed.data.slug)
    if (!slugResult.ok) {
      return fail(c, 409, 'benchmark_slug_taken', 'A benchmark with this slug already exists.')
    }
    const now = nowIso()
    let row: BenchmarkRow | undefined
    try {
      ;[row] = await sql<BenchmarkRow[]>`
        INSERT INTO benchmarks
          (slug, owner_id, title, subtitle, description, task_type, metric_name, metric_direction,
           dataset_id, dataset_version_id, ground_truth_key, scorer_config_json, status,
           starts_at, ends_at, rules_text, submission_limit_per_user, submission_limit_per_team,
           visibility, version, description_sections_json, citation_text,
           provenance_sources_json, provenance_citations_json, created_at, updated_at)
        VALUES
          (${slugResult.slug}, ${actor.id}, ${parsed.data.title}, ${parsed.data.subtitle ?? ''},
           ${parsed.data.description ?? null}, 'suite', 'score', ${parsed.data.metric_direction ?? 'desc'},
           NULL, NULL, NULL, '{}', 'active',
           NULL, NULL, NULL, NULL, NULL,
           ${parsed.data.visibility ?? 'private'}, 1, '[]', '',
           '[]', '[]', ${now}, ${now})
        RETURNING *
      `
    } catch (error) {
      if (error instanceof Error && error.message.includes('UNIQUE')) {
        return fail(c, 409, 'benchmark_slug_taken', 'A benchmark with this slug already exists.')
      }
      throw error
    }
    if (!row) return fail(c, 500, 'benchmark_create_failed', 'Failed to create the benchmark.')
    await sql`
      INSERT INTO benchmark_collaborators (benchmark_id, user_id, role, created_at)
      VALUES (${row.id}, ${actor.id}, 'owner', ${now})
    `
    const created = await findBenchmark(sql, row.slug, actor, actor.id)
    const benchmark =
      created.status === 'ok'
        ? await benchmarkDetailPayload(sql, created.benchmark)
        : await benchmarkDetailPayload(sql, row)
    return c.json({ ok: true, data: { benchmark }, error: null }, 201)
  }

  const parsed = createBenchmarkSchema.safeParse(rawBody)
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

  if (
    parsed.data.metric_name !== 'gate_count' &&
    parsed.data.metric_name !== 'score' &&
    (datasetId === null || datasetVersionId === null)
  ) {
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

  const slugResult = await resolveBenchmarkSlug(sql, actor.id, parsed.data.title, parsed.data.slug)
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
        (${slug}, ${actor.id}, ${parsed.data.title}, ${parsed.data.description ?? null},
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
  await sql`
    INSERT INTO benchmark_collaborators (benchmark_id, user_id, role, created_at)
    VALUES (${row.id}, ${actor.id}, 'owner', ${now})
  `
  const created = await findBenchmark(sql, row.slug, actor, actor.id)
  const benchmark =
    created.status === 'ok'
      ? await benchmarkDetailPayload(sql, created.benchmark)
      : await benchmarkDetailPayload(sql, row)
  return c.json({ ok: true, data: { benchmark }, error: null }, 201)
})

benchmarkRoutes.patch('/benchmarks/:slug', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (!(await canManageBenchmark(sql, benchmark, user))) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner, a collaborator, or an admin can edit this benchmark.'
    )
  }

  const parsed = patchBenchmarkSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_invalid', 'Invalid benchmark fields.', parsed.error.flatten())
  }
  const data = parsed.data
  const currentVisibility = benchmarkVisibility(benchmark.visibility)
  if (data.visibility === 'public' && currentVisibility === 'private') {
    const [countRow] = await sql<{ count: number }[]>`
      SELECT COUNT(*) AS count FROM benchmark_task_links WHERE benchmark_id = ${benchmark.id}
    `
    const hasLegacyDataset = benchmark.dataset_id !== null || benchmark.dataset_version_id !== null
    if (Number(countRow?.count ?? 0) === 0 && !hasLegacyDataset) {
      return fail(c, 400, 'benchmark_not_ready', 'Attach at least one task before publishing this benchmark.')
    }
  }

  const nextTitle = data.title ?? benchmark.title
  const nextSubtitle = data.subtitle !== undefined ? data.subtitle : (benchmark.subtitle ?? '')
  const nextDescription = data.description !== undefined ? data.description : benchmark.description
  const nextSections: DescriptionSection[] = data.description_sections
    ? data.description_sections.map((section) => ({
        id: section.id ?? crypto.randomUUID(),
        title: section.title,
        body: section.body,
      }))
    : parseDescriptionSections(benchmark.description_sections_json)
  const nextVisibility = data.visibility ?? currentVisibility
  const nextCitation =
    data.citation_text !== undefined ? data.citation_text : (benchmark.citation_text ?? '')
  const nextSources: ProvenanceLink[] =
    data.provenance_sources !== undefined
      ? data.provenance_sources
      : parseProvenanceLinks(benchmark.provenance_sources_json)
  const nextCitations: ProvenanceLink[] =
    data.provenance_citations !== undefined
      ? data.provenance_citations
      : parseProvenanceLinks(benchmark.provenance_citations_json)

  await sql`
    UPDATE benchmarks
    SET title = ${nextTitle},
        subtitle = ${nextSubtitle},
        description = ${nextDescription},
        description_sections_json = ${JSON.stringify(nextSections)},
        visibility = ${nextVisibility},
        citation_text = ${nextCitation},
        provenance_sources_json = ${JSON.stringify(nextSources)},
        provenance_citations_json = ${JSON.stringify(nextCitations)},
        updated_at = ${nowIso()}
    WHERE id = ${benchmark.id}
  `

  const refreshed = await findBenchmark(sql, benchmark.slug, user, benchmark.owner_id)
  if (refreshed.status !== 'ok') return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')
  const detail = await benchmarkDetailPayload(sql, refreshed.benchmark)
  return ok(c, { benchmark: detail })
})

benchmarkRoutes.delete('/benchmarks/:slug', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (user.role !== 'admin' && user.id !== benchmark.owner_id) {
    return fail(
      c,
      403,
      'benchmark_delete_forbidden',
      'Only the benchmark owner or an admin can delete this benchmark.'
    )
  }
  await sql`DELETE FROM benchmarks WHERE id = ${benchmark.id}`
  return ok(c, { deleted: true })
})

benchmarkRoutes.post('/benchmarks/:slug/collaborators', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (user.role !== 'admin' && user.id !== benchmark.owner_id) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner or an admin can manage collaborators.'
    )
  }

  const parsed = addCollaboratorSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_collaborator_invalid', 'Invalid collaborator payload.', parsed.error.flatten())
  }
  const rawIdentifier =
    parsed.data.identifier || parsed.data.handle || parsed.data.email || ''
  const normalized = rawIdentifier.trim().replace(/^@+/, '').toLowerCase()
  if (!normalized) {
    return fail(c, 422, 'benchmark_collaborator_invalid', 'Provide a user handle or email.')
  }
  const [target] = await sql<{
    id: string
    display_name: string | null
    handle: string | null
    avatar_url: string | null
  }[]>`
    SELECT id, display_name, handle, avatar_url
    FROM local_users
    WHERE lower(email) = ${normalized} OR lower(handle) = ${normalized}
    LIMIT 1
  `
  if (!target) return fail(c, 404, 'user_not_found', 'User not found.')
  if (target.id === benchmark.owner_id) {
    return fail(
      c,
      409,
      'benchmark_owner_cannot_be_collaborator',
      'The benchmark owner cannot be added as a collaborator.'
    )
  }
  const [existing] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_collaborators
    WHERE benchmark_id = ${benchmark.id} AND user_id = ${target.id}
    LIMIT 1
  `
  if (existing) {
    return fail(c, 409, 'benchmark_collaborator_exists', 'This user is already a collaborator on the benchmark.')
  }
  const now = nowIso()
  const [created] = await sql<BenchmarkCollaboratorRow[]>`
    INSERT INTO benchmark_collaborators (benchmark_id, user_id, role, created_at)
    VALUES (${benchmark.id}, ${target.id}, ${parsed.data.role}, ${now})
    RETURNING id, benchmark_id, user_id, role, created_at
  `
  if (!created) {
    return fail(c, 500, 'benchmark_collaborator_failed', 'Failed to add the collaborator.')
  }
  return c.json(
    {
      ok: true,
      data: {
        collaborator: {
          id: created.id,
          user_id: created.user_id,
          role: created.role,
          created_at: created.created_at,
          user: {
            id: target.id,
            display_name: target.display_name ?? target.id,
            handle: target.handle ?? null,
            avatar_url: target.avatar_url ?? null,
          },
        },
      },
      error: null,
    },
    201
  )
})

benchmarkRoutes.delete('/benchmarks/:slug/collaborators/:userId', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (user.role !== 'admin' && user.id !== benchmark.owner_id) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner or an admin can manage collaborators.'
    )
  }
  const targetUserId = c.req.param('userId').trim()
  if (targetUserId === benchmark.owner_id) {
    return fail(c, 422, 'benchmark_owner_required', 'The benchmark owner cannot be removed.')
  }
  const [existing] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_collaborators
    WHERE benchmark_id = ${benchmark.id} AND user_id = ${targetUserId}
    LIMIT 1
  `
  if (!existing) {
    return fail(c, 404, 'benchmark_collaborator_not_found', 'Collaborator not found.')
  }
  await sql`DELETE FROM benchmark_collaborators WHERE id = ${existing.id}`
  return ok(c, { removed: true })
})

benchmarkRoutes.get('/benchmark-tasks', async (c) => {
  const sql = getSql(c)
  const scope = c.req.query('scope')?.trim() || 'mine'
  if (scope !== 'mine' && scope !== 'community') {
    return fail(c, 422, 'benchmark_task_scope_invalid', 'scope must be mine or community.')
  }
  let userId: string | null = null
  if (scope === 'mine') {
    const user = await requireUser(c)
    if (user instanceof Response) return user
    userId = user.id
  }
  const q = c.req.query('q')?.trim() ?? ''
  const conditions: string[] = []
  const params: unknown[] = []
  if (scope === 'mine') {
    params.push(userId)
    conditions.push(`t.owner_id = $${params.length}`)
  } else {
    conditions.push("t.visibility = 'public'")
  }
  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&')
    params.push(`%${escaped}%`)
    conditions.push(
      `(t.title LIKE $${params.length} ESCAPE '\\' OR t.description LIKE $${params.length} ESCAPE '\\')`
    )
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const [countRow] = await sql.unsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM benchmark_tasks t ${where}`,
    params
  )
  const rows = await sql.unsafe<BenchmarkTaskRow[]>(
    `SELECT t.id, t.slug, t.owner_id, t.title, t.description, t.task_type,
            t.metric_name, t.metric_direction, t.dataset_id, t.visibility,
            t.created_at, t.updated_at,
            u.display_name AS owner_display_name, u.handle AS owner_handle,
            u.avatar_url AS owner_avatar_url,
            d.slug AS dataset_slug, d.title AS dataset_title
     FROM benchmark_tasks t
     LEFT JOIN local_users u ON u.id = t.owner_id
     LEFT JOIN datasets d ON d.id = t.dataset_id
     ${where}
     ORDER BY t.created_at DESC, t.id DESC`,
    params
  )
  return ok(c, { items: rows.map(taskPayload), total: Number(countRow?.total ?? 0) })
})

benchmarkRoutes.post('/benchmark-tasks', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const parsed = createTaskSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_task_invalid', 'Invalid task payload.', parsed.error.flatten())
  }
  const datasetId = parsed.data.dataset_id ?? null
  if (datasetId !== null) {
    const ref = await getDatasetRef(sql, datasetId, user)
    if (!ref) return fail(c, 422, 'task_dataset_invalid', 'Dataset not found or not accessible.')
  }
  const task = await insertTaskForUser(sql, user, {
    title: parsed.data.title,
    description: parsed.data.description,
    task_type: parsed.data.task_type,
    metric_name: parsed.data.metric_name,
    metric_direction: parsed.data.metric_direction,
    dataset_id: datasetId,
    visibility: parsed.data.visibility,
  })
  return c.json({ ok: true, data: { task: taskPayload(task) }, error: null }, 201)
})

benchmarkRoutes.post('/benchmarks/:slug/tasks', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (!(await canManageBenchmark(sql, benchmark, user))) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner, a collaborator, or an admin can manage tasks.'
    )
  }

  const rawBody = await c.req.json().catch(() => null)
  const plainBody =
    rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : null
  if (plainBody && 'task_id' in plainBody && plainBody.task_id !== undefined && plainBody.task_id !== null) {
    const parsed = attachTaskSchema.safeParse(plainBody)
    if (!parsed.success) {
      return fail(c, 422, 'benchmark_task_invalid', 'Invalid task attach payload.', parsed.error.flatten())
    }
    const task = await findTaskRow(sql, parsed.data.task_id)
    if (!task) return fail(c, 404, 'benchmark_task_not_found', 'Benchmark task not found.')
    const accessible =
      user.role === 'admin' ||
      task.owner_id === user.id ||
      task.visibility === 'public' ||
      task.owner_id === benchmark.owner_id
    if (!accessible) return fail(c, 403, 'task_not_accessible', 'You cannot attach this task.')
    const [existingLink] = await sql<BenchmarkTaskLinkRow[]>`
      SELECT id, benchmark_id, task_id, sort_order, created_at
      FROM benchmark_task_links
      WHERE benchmark_id = ${benchmark.id} AND task_id = ${task.id}
      LIMIT 1
    `
    if (existingLink) {
      return c.json({
        ok: true,
        data: { task: taskPayload(task), link: taskLinkPayload(existingLink), already_attached: true },
        error: null,
      })
    }
    const sortOrder = parsed.data.sort_order ?? (await nextTaskSortOrder(sql, benchmark.id))
    const link = await insertTaskLink(sql, benchmark.id, task.id, sortOrder)
    await sql`UPDATE benchmarks SET updated_at = ${nowIso()} WHERE id = ${benchmark.id}`
    return c.json(
      { ok: true, data: { task: taskPayload(task), link: taskLinkPayload(link) }, error: null },
      201
    )
  }

  const parsed = createAndAttachTaskSchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_task_invalid', 'Invalid task payload.', parsed.error.flatten())
  }
  const datasetId = parsed.data.dataset_id ?? null
  if (datasetId !== null) {
    const ref = await getDatasetRef(sql, datasetId, user)
    if (!ref) return fail(c, 422, 'task_dataset_invalid', 'Dataset not found or not accessible.')
  }
  const task = await insertTaskForUser(sql, user, {
    title: parsed.data.title,
    description: parsed.data.description,
    task_type: parsed.data.task_type,
    metric_name: parsed.data.metric_name,
    metric_direction: parsed.data.metric_direction,
    dataset_id: datasetId,
    visibility: parsed.data.visibility,
  })
  const sortOrder = parsed.data.sort_order ?? (await nextTaskSortOrder(sql, benchmark.id))
  const link = await insertTaskLink(sql, benchmark.id, task.id, sortOrder)
  await sql`UPDATE benchmarks SET updated_at = ${nowIso()} WHERE id = ${benchmark.id}`
  return c.json(
    { ok: true, data: { task: taskPayload(task), link: taskLinkPayload(link) }, error: null },
    201
  )
})

benchmarkRoutes.delete('/benchmarks/:slug/tasks/:taskId', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (!(await canManageBenchmark(sql, benchmark, user))) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner, a collaborator, or an admin can manage tasks.'
    )
  }
  const taskId = Number(c.req.param('taskId'))
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return fail(c, 404, 'benchmark_task_not_found', 'Benchmark task not found.')
  }
  const [link] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_task_links
    WHERE benchmark_id = ${benchmark.id} AND task_id = ${taskId}
    LIMIT 1
  `
  if (!link) return fail(c, 404, 'benchmark_task_not_found', 'Benchmark task not found.')
  await sql`
    DELETE FROM benchmark_model_scores
    WHERE benchmark_id = ${benchmark.id} AND task_id = ${taskId}
  `
  await sql`
    DELETE FROM benchmark_task_links
    WHERE benchmark_id = ${benchmark.id} AND task_id = ${taskId}
  `
  await sql`UPDATE benchmarks SET updated_at = ${nowIso()} WHERE id = ${benchmark.id}`
  return ok(c, { detached: true })
})

benchmarkRoutes.post('/benchmarks/:slug/model-scores', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findBenchmark(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status !== 'ok') return failBenchmarkLookup(c, lookup)
  const benchmark = lookup.benchmark
  if (!(await canManageBenchmark(sql, benchmark, user))) {
    return fail(
      c,
      403,
      'benchmark_edit_forbidden',
      'Only the benchmark owner, a collaborator, or an admin can submit scores.'
    )
  }

  const parsed = createModelScoreSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_score_invalid', 'Invalid model score payload.', parsed.error.flatten())
  }
  const [link] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_task_links
    WHERE benchmark_id = ${benchmark.id} AND task_id = ${parsed.data.task_id}
    LIMIT 1
  `
  if (!link) {
    return fail(c, 422, 'benchmark_task_not_linked', 'Attach this task to the benchmark before scoring it.')
  }
  const modelRef = await getModelRef(sql, parsed.data.model_id, user)
  if (!modelRef) return fail(c, 422, 'model_invalid', 'Model not found or not accessible.')
  const [model] = await sql<{ id: number; slug: string; title: string; framework: string }[]>`
    SELECT id, slug, title, framework FROM models WHERE id = ${parsed.data.model_id} LIMIT 1
  `
  if (!model) return fail(c, 422, 'model_invalid', 'Model not found or not accessible.')
  const [task] = await sql<{
    id: number
    title: string
    metric_name: string
    metric_direction: string
  }[]>`
    SELECT id, title, metric_name, metric_direction
    FROM benchmark_tasks
    WHERE id = ${parsed.data.task_id}
    LIMIT 1
  `
  if (!task) {
    return fail(c, 422, 'benchmark_task_not_linked', 'Attach this task to the benchmark before scoring it.')
  }
  const now = nowIso()
  const [scoreRow] = await sql<BenchmarkModelScoreRow[]>`
    INSERT INTO benchmark_model_scores
      (benchmark_id, task_id, model_id, score, submitted_by, notes, created_at)
    VALUES
      (${benchmark.id}, ${parsed.data.task_id}, ${parsed.data.model_id}, ${parsed.data.score},
       ${user.id}, ${parsed.data.notes}, ${now})
    ON CONFLICT (benchmark_id, task_id, model_id)
    DO UPDATE SET score = excluded.score,
                  notes = excluded.notes,
                  submitted_by = excluded.submitted_by,
                  created_at = excluded.created_at
    RETURNING id, benchmark_id, task_id, model_id, score, submitted_by, notes, created_at
  `
  if (!scoreRow) {
    return fail(c, 500, 'benchmark_score_failed', 'Failed to record the model score.')
  }
  await sql`UPDATE benchmarks SET updated_at = ${now} WHERE id = ${benchmark.id}`
  return ok(c, {
    score: {
      id: scoreRow.id,
      benchmark_id: scoreRow.benchmark_id,
      task_id: scoreRow.task_id,
      model_id: scoreRow.model_id,
      score: Number(scoreRow.score),
      notes: scoreRow.notes ?? '',
      submitted_by: scoreRow.submitted_by ?? null,
      created_at: scoreRow.created_at,
      model: {
        id: model.id,
        slug: model.slug,
        title: model.title,
        framework: model.framework,
      },
      task: {
        id: task.id,
        title: task.title,
        metric_name: task.metric_name,
        metric_direction: task.metric_direction,
      },
    },
  })
})

benchmarkRoutes.post('/benchmarks/:slug/submissions', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'submissions:write')
  if (scopeError) return scopeError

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

  if (benchmark.starts_at || benchmark.ends_at) {
    const [joined] = await sql<{ one: number }[]>`
      SELECT 1 AS one FROM competition_participants
      WHERE benchmark_id = ${benchmark.id} AND user_id = ${user.id}
      LIMIT 1
    `
    if (!joined) {
      return fail(c, 403, 'join_required', 'Join this competition before submitting.')
    }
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
      return fail(c, 403, 'team_membership_required', 'You must be an accepted member of this team to submit.')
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

  await sql`
    INSERT INTO notifications (user_id, kind, title, body, link, is_read, created_at)
    VALUES (
      ${user.id},
      'benchmark_result',
      ${`Submission scored on ${benchmark.title}`},
      ${`${titleValue} scored ${result.score} (${benchmark.metric_name})`},
      ${`/benchmarks/${benchmark.slug}`},
      0,
      ${now}
    )
  `
  await syncMedalsForAll(sql)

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
