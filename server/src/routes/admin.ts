import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { requireAdmin, type LocalUser } from '../lib/auth'
import { fail, intParam, nowIso, ok } from '../lib/http'

export const adminRoutes = new Hono<AppEnv>()

export async function logAdminAction(
  sql: SqlClient,
  admin: LocalUser,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
) {
  await sql`
    INSERT INTO admin_audit_log (admin_user_id, admin_email, action, target_type, target_id, details, created_at)
    VALUES (${admin.id}, ${admin.email}, ${action}, ${targetType}, ${targetId}, ${JSON.stringify(details)}, ${nowIso()})
  `
}

const datasetPatchSchema = z.object({
  moderation_status: z.enum(['approved', 'pending', 'rejected', 'hidden']).optional(),
  visibility: z.enum(['public', 'private']).optional(),
  featured: z.boolean().optional(),
})

const benchmarkPatchSchema = z.object({
  status: z.enum(['active', 'closed', 'draft']).optional(),
  ends_at: z.string().trim().datetime({ offset: true }).optional().nullable(),
  rules_text: z.string().trim().max(20_000).optional().nullable(),
  submission_limit_per_user: z.number().int().positive().max(1000).optional().nullable(),
  submission_limit_per_team: z.number().int().positive().max(1000).optional().nullable(),
})

const submissionPatchSchema = z.object({
  status: z.enum(['scored', 'disqualified', 'rejected']),
  error_text: z.string().trim().max(500).optional().nullable(),
})

adminRoutes.get('/admin/datasets', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const sql = getSql(c)
  const limit = intParam(c.req.query('limit'), 50, 1, 200)
  const status = c.req.query('moderation_status')?.trim() || ''

  const rows = status && status !== 'all'
    ? await sql<Record<string, unknown>[]>`
        SELECT d.*, u.display_name AS owner_name
        FROM datasets d
        INNER JOIN local_users u ON u.id = d.owner_id
        WHERE d.moderation_status = ${status}
        ORDER BY d.updated_at DESC, d.id DESC
        LIMIT ${limit}
      `
    : await sql<Record<string, unknown>[]>`
        SELECT d.*, u.display_name AS owner_name
        FROM datasets d
        INNER JOIN local_users u ON u.id = d.owner_id
        ORDER BY d.updated_at DESC, d.id DESC
        LIMIT ${limit}
      `

  return ok(c, { items: rows })
})

adminRoutes.patch('/admin/datasets/:id', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) {
    return fail(c, 422, 'invalid_dataset_id', 'Invalid dataset id.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = datasetPatchSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'dataset_patch_invalid', 'Invalid dataset moderation payload.')
  }

  const sql = getSql(c)
  const [existing] = await sql<{ id: number; moderation_status: string; visibility: string; featured: number }[]>`
    SELECT id, moderation_status, visibility, featured FROM datasets WHERE id = ${id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'dataset_not_found', 'Dataset not found.')

  const nextModStatus = parsed.data.moderation_status ?? existing.moderation_status
  const nextVisibility = parsed.data.visibility ?? existing.visibility
  const nextFeatured = parsed.data.featured === undefined ? existing.featured : parsed.data.featured ? 1 : 0
  const now = nowIso()

  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE datasets
    SET moderation_status = ${nextModStatus},
        visibility = ${nextVisibility},
        featured = ${nextFeatured},
        updated_at = ${now}
    WHERE id = ${id}
    RETURNING *
  `

  await logAdminAction(sql, admin, 'dataset_moderated', 'dataset', String(id), parsed.data)
  return ok(c, { dataset: updated })
})

adminRoutes.get('/admin/benchmarks', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const sql = getSql(c)
  const limit = intParam(c.req.query('limit'), 50, 1, 200)
  const rows = await sql<Record<string, unknown>[]>`
    SELECT b.*,
      (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count
    FROM benchmarks b
    ORDER BY b.updated_at DESC, b.id DESC
    LIMIT ${limit}
  `
  return ok(c, { items: rows })
})

adminRoutes.patch('/admin/benchmarks/:id', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) {
    return fail(c, 422, 'invalid_benchmark_id', 'Invalid benchmark id.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = benchmarkPatchSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'benchmark_patch_invalid', 'Invalid benchmark update payload.')
  }

  const sql = getSql(c)
  const [existing] = await sql<
    {
      id: number
      status: string
      ends_at: string | null
      rules_text: string | null
      submission_limit_per_user: number | null
      submission_limit_per_team: number | null
    }[]
  >`
    SELECT id, status, ends_at, rules_text, submission_limit_per_user, submission_limit_per_team
    FROM benchmarks
    WHERE id = ${id}
    LIMIT 1
  `
  if (!existing) return fail(c, 404, 'benchmark_not_found', 'Benchmark not found.')

  const now = nowIso()
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE benchmarks
    SET status = ${parsed.data.status ?? existing.status},
        ends_at = ${parsed.data.ends_at === undefined ? existing.ends_at : parsed.data.ends_at},
        rules_text = ${parsed.data.rules_text === undefined ? existing.rules_text : parsed.data.rules_text},
        submission_limit_per_user = ${
          parsed.data.submission_limit_per_user === undefined
            ? existing.submission_limit_per_user
            : parsed.data.submission_limit_per_user
        },
        submission_limit_per_team = ${
          parsed.data.submission_limit_per_team === undefined
            ? existing.submission_limit_per_team
            : parsed.data.submission_limit_per_team
        },
        updated_at = ${now}
    WHERE id = ${id}
    RETURNING *
  `

  await logAdminAction(sql, admin, 'benchmark_updated', 'benchmark', String(id), parsed.data)
  return ok(c, { benchmark: updated })
})

adminRoutes.get('/admin/benchmark-submissions', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const sql = getSql(c)
  const limit = intParam(c.req.query('limit'), 50, 1, 200)
  const status = c.req.query('status')?.trim() || ''

  const rows = status && status !== 'all'
    ? await sql<Record<string, unknown>[]>`
        SELECT s.id, s.benchmark_id, s.user_id, s.team_id, s.title, s.sha256, s.status, s.score, s.error_text, s.created_at,
               b.slug AS benchmark_slug, b.title AS benchmark_title,
               u.display_name AS user_name
        FROM benchmark_submissions s
        INNER JOIN benchmarks b ON b.id = s.benchmark_id
        INNER JOIN local_users u ON u.id = s.user_id
        WHERE s.status = ${status}
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT ${limit}
      `
    : await sql<Record<string, unknown>[]>`
        SELECT s.id, s.benchmark_id, s.user_id, s.team_id, s.title, s.sha256, s.status, s.score, s.error_text, s.created_at,
               b.slug AS benchmark_slug, b.title AS benchmark_title,
               u.display_name AS user_name
        FROM benchmark_submissions s
        INNER JOIN benchmarks b ON b.id = s.benchmark_id
        INNER JOIN local_users u ON u.id = s.user_id
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT ${limit}
      `

  return ok(c, { items: rows })
})

adminRoutes.patch('/admin/benchmark-submissions/:id', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) {
    return fail(c, 422, 'invalid_submission_id', 'Invalid submission id.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = submissionPatchSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'submission_patch_invalid', 'Invalid submission moderation payload.')
  }

  const sql = getSql(c)
  const [existing] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_submissions WHERE id = ${id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'submission_not_found', 'Submission not found.')

  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE benchmark_submissions
    SET status = ${parsed.data.status},
        error_text = ${parsed.data.error_text ?? null}
    WHERE id = ${id}
    RETURNING id, benchmark_id, user_id, team_id, title, sha256, status, score, error_text, evaluated_at, created_at
  `

  await logAdminAction(sql, admin, 'benchmark_submission_moderated', 'benchmark_submission', String(id), parsed.data)
  return ok(c, { submission: updated })
})
