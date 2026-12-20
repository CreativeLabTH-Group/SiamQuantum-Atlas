import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { currentUser, requireScope, requireUser } from '../lib/auth'
import { fail, intParam, nowIso, ok, safeJsonParse } from '../lib/http'
import { getBenchmarkRef, getDatasetRef, getDatasetVersionRef } from '../lib/refs'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'

export const notebookRoutes = new Hono<AppEnv>()

const createNotebookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  summary: z.string().trim().max(500).optional().nullable(),
  language: z.enum(['python', 'qasm', 'typescript']).default('python'),
  code_content: z.string().max(200_000).default(''),
  dataset_id: z.number().int().positive().optional().nullable(),
  dataset_version_id: z.number().int().positive().optional().nullable(),
  benchmark_id: z.number().int().positive().optional().nullable(),
  visibility: z.enum(['public', 'private']).default('public'),
})

const executionStatusSchema = z.enum(['idle', 'queued', 'running', 'completed', 'succeeded', 'failed', 'error'])

const updateNotebookSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().trim().max(500).nullable().optional(),
  language: z.enum(['python', 'qasm', 'typescript']).optional(),
  code_content: z.string().max(200_000).optional(),
  output_json: z
    .union([z.string().max(500_000), z.record(z.string(), z.unknown()), z.array(z.unknown())])
    .nullable()
    .optional(),
  execution_status: executionStatusSchema.optional(),
  visibility: z.enum(['public', 'private']).optional(),
  dataset_id: z.number().int().positive().nullable().optional(),
  benchmark_id: z.number().int().positive().nullable().optional(),
})

const forkNotebookSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
})

type NotebookSql = ReturnType<typeof getSql>

async function findNotebookBySlug(sql: NotebookSql, slug: string, ownerId?: string) {
  const rows = ownerId
    ? await sql<Record<string, unknown>[]>`
        SELECT n.*, u.display_name AS owner_name, u.avatar_url AS owner_avatar
        FROM notebooks n
        INNER JOIN local_users u ON u.id = n.owner_id
        WHERE n.slug = ${slug} AND n.owner_id = ${ownerId}
        LIMIT 1
      `
    : await sql<Record<string, unknown>[]>`
        SELECT n.*, u.display_name AS owner_name, u.avatar_url AS owner_avatar
        FROM notebooks n
        INNER JOIN local_users u ON u.id = n.owner_id
        WHERE n.slug = ${slug}
        ORDER BY n.id ASC
        LIMIT 2
      `

  if (!ownerId && rows.length > 1) {
    return { row: null, ambiguous: true as const }
  }
  return { row: rows[0] ?? null, ambiguous: false as const }
}

async function ownerHasNotebookSlug(sql: NotebookSql, ownerId: string, candidate: string): Promise<boolean> {
  const [found] = await sql<{ id: number }[]>`
    SELECT id FROM notebooks WHERE owner_id = ${ownerId} AND slug = ${candidate} LIMIT 1
  `
  return Boolean(found)
}

notebookRoutes.get('/notebooks', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const q = c.req.query('q')?.trim() ?? ''
  const datasetId = c.req.query('dataset_id') ? Number(c.req.query('dataset_id')) : null
  const benchmarkId = c.req.query('benchmark_id') ? Number(c.req.query('benchmark_id')) : null
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const offset = (page - 1) * limit

  const conditions: string[] = []
  const params: unknown[] = []

  if (user) {
    params.push(user.id)
    conditions.push(`((n.visibility = 'public' AND n.moderation_status = 'approved') OR n.owner_id = $${params.length})`)
  } else {
    conditions.push("n.visibility = 'public' AND n.moderation_status = 'approved'")
  }
  if (user && ['1', 'true'].includes(c.req.query('mine') ?? '')) {
    params.push(user.id)
    conditions.push(`n.owner_id = $${params.length}`)
  }
  if (datasetId && Number.isInteger(datasetId)) {
    params.push(datasetId)
    conditions.push(`n.dataset_id = $${params.length}`)
  }
  if (benchmarkId && Number.isInteger(benchmarkId)) {
    params.push(benchmarkId)
    conditions.push(`n.benchmark_id = $${params.length}`)
  }
  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&')
    params.push(`%${escaped}%`)
    conditions.push(`(n.title LIKE $${params.length} ESCAPE '\\' OR n.summary LIKE $${params.length} ESCAPE '\\')`)
  }

  const where = `WHERE ${conditions.join(' AND ')}`
  const rows = await sql.unsafe<Record<string, unknown>[]>(
    `SELECT n.id, n.slug, n.owner_id, n.title, n.summary, n.language, n.execution_status,
            n.dataset_id, n.dataset_version_id, n.benchmark_id, n.visibility, n.created_at, n.updated_at,
            u.display_name AS owner_name, u.avatar_url AS owner_avatar
     FROM notebooks n
     INNER JOIN local_users u ON u.id = n.owner_id
     ${where}
     ORDER BY n.updated_at DESC, n.id DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  )

  return ok(c, { items: rows, page, limit })
})

notebookRoutes.get('/notebooks/:slug', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()

  const { row, ambiguous } = await findNotebookBySlug(sql, slug, ownerId)
  if (ambiguous) {
    return fail(c, 409, 'notebook_slug_ambiguous', 'Multiple notebooks share this slug; pass ?owner=<user_id>.')
  }
  if (!row) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')

  const isPublic = row.visibility === 'public' && row.moderation_status === 'approved'
  const canView = isPublic || (user && (user.role === 'admin' || user.id === row.owner_id))
  if (!canView) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')

  const datasetId = typeof row.dataset_id === 'number' ? row.dataset_id : null
  const datasetVersionId = typeof row.dataset_version_id === 'number' ? row.dataset_version_id : null
  const benchmarkId = typeof row.benchmark_id === 'number' ? row.benchmark_id : null

  const [dataset, datasetVersion, benchmark] = await Promise.all([
    getDatasetRef(sql, datasetId, user),
    getDatasetVersionRef(sql, datasetVersionId, user),
    getBenchmarkRef(sql, benchmarkId, user),
  ])

  return ok(c, {
    notebook: {
      ...row,
      output: safeJsonParse(typeof row.output_json === 'string' ? row.output_json : null, null),
      dataset,
      dataset_version: datasetVersion,
      benchmark,
    },
  })
})

notebookRoutes.post('/notebooks', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'notebooks:write')
  if (scopeError) return scopeError

  const body = await c.req.json().catch(() => null)
  const parsed = createNotebookSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'notebook_invalid', 'Invalid notebook payload.', parsed.error.flatten())

  const sql = getSql(c)
  const ownerHasSlug = (candidate: string) => ownerHasNotebookSlug(sql, user.id, candidate)

  let slug = parsed.data.slug
  if (slug) {
    if (await ownerHasSlug(slug)) return fail(c, 409, 'notebook_slug_taken', 'A notebook with this slug already exists.')
  } else {
    slug = await allocateSuffixedSlug(slugify(parsed.data.title, 'notebook'), ownerHasSlug)
  }

  const now = nowIso()
  const [created] = await sql<Record<string, unknown>[]>`
    INSERT INTO notebooks
      (slug, owner_id, title, summary, language, code_content, execution_status,
       dataset_id, dataset_version_id, benchmark_id, visibility, moderation_status, created_at, updated_at)
    VALUES
      (${slug}, ${user.id}, ${parsed.data.title}, ${parsed.data.summary ?? null}, ${parsed.data.language},
       ${parsed.data.code_content}, 'idle', ${parsed.data.dataset_id ?? null},
       ${parsed.data.dataset_version_id ?? null}, ${parsed.data.benchmark_id ?? null},
       ${parsed.data.visibility}, 'approved', ${now}, ${now})
    RETURNING *
  `

  return c.json({ ok: true, data: { notebook: created }, error: null }, 201)
})

notebookRoutes.post('/notebooks/:slug/queue', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'notebooks:write')
  if (scopeError) return scopeError

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [existing] = await sql<{ id: number; owner_id: string }[]>`
    SELECT id, owner_id FROM notebooks WHERE slug = ${slug} AND owner_id = ${user.id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')

  // Mark queued for external runner; code is never executed inside Hono request path.
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE notebooks
    SET execution_status = 'queued', updated_at = ${nowIso()}
    WHERE id = ${existing.id}
    RETURNING id, slug, execution_status, updated_at
  `
  return ok(c, { notebook: updated })
})

notebookRoutes.patch('/notebooks/:slug', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'notebooks:write')
  if (scopeError) return scopeError

  const body = await c.req.json().catch(() => null)
  const parsed = updateNotebookSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'notebook_invalid', 'Invalid notebook payload.', parsed.error.flatten())

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()
  const { row: existing, ambiguous } = await findNotebookBySlug(sql, slug, ownerId)
  if (ambiguous) {
    return fail(c, 409, 'notebook_slug_ambiguous', 'Multiple notebooks share this slug; pass ?owner=<user_id>.')
  }
  if (!existing) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')
  if (existing.owner_id !== user.id && user.role !== 'admin') {
    return fail(c, 403, 'notebook_forbidden', 'Only the notebook owner or an admin can update this notebook.')
  }

  let nextOutputJson = (existing.output_json as string | null) ?? null
  if (parsed.data.output_json !== undefined) {
    if (parsed.data.output_json === null) {
      nextOutputJson = null
    } else if (typeof parsed.data.output_json === 'string') {
      nextOutputJson = parsed.data.output_json
    } else {
      nextOutputJson = JSON.stringify(parsed.data.output_json)
    }
  }

  const now = nowIso()
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE notebooks
    SET title = ${parsed.data.title ?? (existing.title as string)},
        summary = ${parsed.data.summary !== undefined ? parsed.data.summary : ((existing.summary as string | null) ?? null)},
        language = ${parsed.data.language ?? (existing.language as string)},
        code_content = ${parsed.data.code_content ?? (existing.code_content as string)},
        output_json = ${nextOutputJson},
        execution_status = ${parsed.data.execution_status ?? (existing.execution_status as string)},
        visibility = ${parsed.data.visibility ?? (existing.visibility as string)},
        dataset_id = ${parsed.data.dataset_id !== undefined ? parsed.data.dataset_id : ((existing.dataset_id as number | null) ?? null)},
        benchmark_id = ${parsed.data.benchmark_id !== undefined ? parsed.data.benchmark_id : ((existing.benchmark_id as number | null) ?? null)},
        updated_at = ${now}
    WHERE id = ${existing.id as number}
    RETURNING *
  `

  return ok(c, { notebook: updated })
})

notebookRoutes.delete('/notebooks/:slug', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'notebooks:write')
  if (scopeError) return scopeError

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()
  const { row: existing, ambiguous } = await findNotebookBySlug(sql, slug, ownerId)
  if (ambiguous) {
    return fail(c, 409, 'notebook_slug_ambiguous', 'Multiple notebooks share this slug; pass ?owner=<user_id>.')
  }
  if (!existing) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')
  if (existing.owner_id !== user.id && user.role !== 'admin') {
    return fail(c, 403, 'notebook_forbidden', 'Only the notebook owner or an admin can delete this notebook.')
  }

  await sql`DELETE FROM notebooks WHERE id = ${existing.id as number}`
  return ok(c, { deleted: true, slug: existing.slug })
})

notebookRoutes.post('/notebooks/:slug/fork', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'notebooks:write')
  if (scopeError) return scopeError

  const rawBody = await c.req.json().catch(() => ({}))
  const parsed = forkNotebookSchema.safeParse(rawBody ?? {})
  if (!parsed.success) return fail(c, 422, 'notebook_invalid', 'Invalid fork payload.', parsed.error.flatten())

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()
  const { row: existing, ambiguous } = await findNotebookBySlug(sql, slug, ownerId)
  if (ambiguous) {
    return fail(c, 409, 'notebook_slug_ambiguous', 'Multiple notebooks share this slug; pass ?owner=<user_id>.')
  }
  if (!existing) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')

  const isPublic = existing.visibility === 'public' && existing.moderation_status === 'approved'
  const canView = isPublic || user.role === 'admin' || user.id === existing.owner_id
  if (!canView) return fail(c, 404, 'notebook_not_found', 'Notebook not found.')

  const baseForkSlug = slugify(`${String(existing.slug)}-fork`, 'notebook-fork')
  const forkSlug = await allocateSuffixedSlug(baseForkSlug, (candidate) =>
    ownerHasNotebookSlug(sql, user.id, candidate)
  )
  const forkTitle = parsed.data.title ?? `${String(existing.title)} (Fork)`
  const now = nowIso()

  const [created] = await sql<Record<string, unknown>[]>`
    INSERT INTO notebooks
      (slug, owner_id, title, summary, language, code_content, output_json, execution_status,
       dataset_id, dataset_version_id, benchmark_id, visibility, moderation_status, created_at, updated_at)
    VALUES
      (${forkSlug}, ${user.id}, ${forkTitle}, ${(existing.summary as string | null) ?? null},
       ${existing.language as string}, ${existing.code_content as string},
       ${(existing.output_json as string | null) ?? null}, ${existing.execution_status as string},
       ${(existing.dataset_id as number | null) ?? null}, ${(existing.dataset_version_id as number | null) ?? null},
       ${(existing.benchmark_id as number | null) ?? null}, 'public', 'approved', ${now}, ${now})
    RETURNING *
  `

  return c.json({ ok: true, data: { notebook: created }, error: null }, 201)
})
