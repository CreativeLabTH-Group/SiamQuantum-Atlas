import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { currentUser, requireScope, requireUser, type LocalUser } from '../lib/auth'
import {
  MAX_ARTIFACT_BYTES,
  contentTypeForArtifact,
  inspectArtifact,
  isAllowedArtifact,
  safeFileName,
  sha256Hex,
} from '../lib/artifacts'
import { fail, intParam, nowIso, ok, safeJsonParse } from '../lib/http'
import { getBenchmarkRef, getCourseRef, type EntityRef } from '../lib/refs'
import { compareSemver, pickLatestSemver, versionTagSchema } from '../lib/semver'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'
import { getStorage } from '../lib/storage'

export const datasetRoutes = new Hono<AppEnv>()

type DatasetRow = {
  id: number
  slug: string
  owner_id: string
  title: string
  summary: string | null
  description: string | null
  domain: string
  license: string
  visibility: string
  moderation_status: string
  featured: number
  latest_version: string | null
  download_count: number
  created_at: string
  updated_at: string
  owner_display_name?: string | null
  owner_organization?: string | null
  owner_avatar_url?: string | null
}

type DatasetVersionRow = {
  id: number
  dataset_id: number
  version_tag: string
  changelog: string | null
  storage_key: string
  file_name: string
  content_type: string
  sha256: string
  size_bytes: number
  row_count: number | null
  schema_json: string | null
  created_by: string
  created_at: string
}

const createDatasetSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  summary: z.string().trim().max(2000).optional().nullable(),
  description: z.string().trim().max(20_000).optional().nullable(),
  domain: z.string().trim().min(1).max(64).default('general'),
  license: z.string().trim().min(1).max(64).default('CC-BY-4.0'),
  visibility: z.enum(['public', 'private']).default('public'),
})

function datasetPayload(row: DatasetRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: row.description,
    domain: row.domain,
    license: row.license,
    visibility: row.visibility,
    moderation_status: row.moderation_status,
    featured: Boolean(row.featured),
    latest_version: row.latest_version,
    download_count: row.download_count,
    created_at: row.created_at,
    updated_at: row.updated_at,
    owner: {
      id: row.owner_id,
      display_name: row.owner_display_name ?? null,
      organization: row.owner_organization ?? null,
      avatar_url: row.owner_avatar_url ?? null,
    },
  }
}

function versionPayload(row: DatasetVersionRow, slug: string) {
  return {
    id: row.id,
    version_tag: row.version_tag,
    changelog: row.changelog,
    file_name: row.file_name,
    content_type: row.content_type,
    sha256: row.sha256,
    size_bytes: row.size_bytes,
    row_count: row.row_count,
    schema: safeJsonParse<Record<string, unknown> | null>(row.schema_json, null),
    created_by: row.created_by,
    created_at: row.created_at,
    download_url: `/api/datasets/${slug}/versions/${encodeURIComponent(row.version_tag)}/download`,
  }
}

function canViewDataset(dataset: DatasetRow, user: LocalUser | null): boolean {
  if (user && (user.id === dataset.owner_id || user.role === 'admin')) return true
  return dataset.visibility === 'public' && dataset.moderation_status === 'approved'
}

type DatasetLookup =
  | { status: 'ok'; dataset: DatasetRow }
  | { status: 'not_found' }
  | { status: 'ambiguous' }

async function findDatasetsBySlug(
  sql: SqlClient,
  slug: string,
  ownerId?: string
): Promise<DatasetRow[]> {
  if (ownerId) {
    return sql<DatasetRow[]>`
      SELECT d.*, u.display_name AS owner_display_name, u.organization AS owner_organization,
             u.avatar_url AS owner_avatar_url
      FROM datasets d
      JOIN local_users u ON u.id = d.owner_id
      WHERE d.slug = ${slug} AND d.owner_id = ${ownerId}
      LIMIT 1
    `
  }

  return sql<DatasetRow[]>`
    SELECT d.*, u.display_name AS owner_display_name, u.organization AS owner_organization,
           u.avatar_url AS owner_avatar_url
    FROM datasets d
    JOIN local_users u ON u.id = d.owner_id
    WHERE d.slug = ${slug}
  `
}

async function findDatasetForRead(
  sql: SqlClient,
  slug: string,
  user: LocalUser | null,
  ownerId?: string
): Promise<DatasetLookup> {
  const rows = await findDatasetsBySlug(sql, slug, ownerId)
  const visible = rows.filter((row) => canViewDataset(row, user))
  const [first] = visible
  if (!first) return { status: 'not_found' }
  if (visible.length > 1) return { status: 'ambiguous' }
  return { status: 'ok', dataset: first }
}

async function findDatasetForWrite(
  sql: SqlClient,
  slug: string,
  user: LocalUser,
  ownerId?: string
): Promise<DatasetLookup> {
  const rows = await findDatasetsBySlug(sql, slug, ownerId)
  const [first] = rows
  if (!first) return { status: 'not_found' }
  const owned = rows.find((row) => row.owner_id === user.id)
  if (owned) return { status: 'ok', dataset: owned }
  if (user.role === 'admin') {
    if (rows.length > 1) return { status: 'ambiguous' }
    return { status: 'ok', dataset: first }
  }
  const visible = rows.filter(
    (row) => row.visibility === 'public' && row.moderation_status === 'approved'
  )
  const [firstVisible] = visible
  if (!firstVisible) return { status: 'not_found' }
  return { status: 'ok', dataset: firstVisible }
}

async function resolveDatasetSlug(
  sql: SqlClient,
  ownerId: string,
  title: string,
  requested?: string
): Promise<{ ok: true; slug: string } | { ok: false }> {
  const ownerHasSlug = async (candidate: string) => {
    const [existing] = await sql<{ id: number }[]>`
      SELECT id FROM datasets WHERE owner_id = ${ownerId} AND slug = ${candidate} LIMIT 1
    `
    return Boolean(existing)
  }

  if (requested !== undefined) {
    if (await ownerHasSlug(requested)) return { ok: false }
    return { ok: true, slug: requested }
  }

  const slug = await allocateSuffixedSlug(slugify(title, 'dataset'), ownerHasSlug)
  return { ok: true, slug }
}

datasetRoutes.get('/datasets', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const q = c.req.query('q')?.trim() ?? ''
  const domain = c.req.query('domain')?.trim() ?? ''
  const license = c.req.query('license')?.trim() ?? ''
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const offset = (page - 1) * limit

  const conditions: string[] = []
  const params: unknown[] = []

  if (user) {
    params.push(user.id)
    conditions.push(
      `((d.visibility = 'public' AND d.moderation_status = 'approved') OR d.owner_id = $${params.length})`
    )
  } else {
    conditions.push("d.visibility = 'public'", "d.moderation_status = 'approved'")
  }

  if (user && c.req.query('mine') === '1') {
    params.push(user.id)
    conditions.push(`d.owner_id = $${params.length}`)
  }

  if (q) {
    const escapedQ = q.replace(/[\\%_]/g, '\\$&')
    params.push(`%${escapedQ}%`)
    conditions.push(
      `(d.title LIKE $${params.length} ESCAPE '\\' OR d.summary LIKE $${params.length} ESCAPE '\\' OR d.description LIKE $${params.length} ESCAPE '\\')`
    )
  }
  if (domain) {
    params.push(domain)
    conditions.push(`d.domain = $${params.length}`)
  }
  if (license) {
    params.push(license)
    conditions.push(`d.license = $${params.length}`)
  }

  const where = conditions.join(' AND ')
  const [countRow] = await sql.unsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM datasets d WHERE ${where}`,
    params
  )
  const rows = await sql.unsafe<DatasetRow[]>(
    `SELECT d.*, u.display_name AS owner_display_name, u.organization AS owner_organization,
            u.avatar_url AS owner_avatar_url
     FROM datasets d
     JOIN local_users u ON u.id = d.owner_id
     WHERE ${where}
     ORDER BY d.featured DESC, d.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  )

  return ok(c, {
    items: rows.map(datasetPayload),
    page,
    limit,
    total: countRow?.total ?? 0,
  })
})

datasetRoutes.get('/datasets/:slug', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findDatasetForRead(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'dataset_not_found', 'Dataset not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'dataset_slug_ambiguous',
      'Multiple datasets share this slug; specify ?owner=<owner_id>.'
    )
  }
  const dataset = lookup.dataset

  const versions = await sql<DatasetVersionRow[]>`
    SELECT * FROM dataset_versions
    WHERE dataset_id = ${dataset.id}
  `
  versions.sort((a, b) => compareSemver(b.version_tag, a.version_tag) || b.id - a.id)

  const [benchmarkRows, notebookCountRow, courseRows] = await Promise.all([
    sql<{ id: number }[]>`
      SELECT DISTINCT id FROM benchmarks
      WHERE dataset_id = ${dataset.id}
      ORDER BY id ASC
    `,
    user?.role === 'admin'
      ? sql<{ count: number }[]>`
          SELECT COUNT(*) AS count FROM notebooks
          WHERE dataset_id = ${dataset.id}
        `
      : user
        ? sql<{ count: number }[]>`
            SELECT COUNT(*) AS count FROM notebooks
            WHERE dataset_id = ${dataset.id}
              AND ((visibility = 'public' AND moderation_status = 'approved') OR owner_id = ${user.id})
          `
        : sql<{ count: number }[]>`
            SELECT COUNT(*) AS count FROM notebooks
            WHERE dataset_id = ${dataset.id}
              AND visibility = 'public'
              AND moderation_status = 'approved'
          `,
    user?.role === 'admin'
      ? sql<{ course_id: number }[]>`
          SELECT DISTINCT cl.course_id
          FROM course_lessons cl
          WHERE cl.dataset_id = ${dataset.id}
          ORDER BY cl.course_id ASC
        `
      : user
        ? sql<{ course_id: number }[]>`
            SELECT DISTINCT cl.course_id
            FROM course_lessons cl
            INNER JOIN courses c ON c.id = cl.course_id
            WHERE cl.dataset_id = ${dataset.id}
              AND (c.status = 'published' OR c.owner_id = ${user.id})
            ORDER BY cl.course_id ASC
          `
        : sql<{ course_id: number }[]>`
            SELECT DISTINCT cl.course_id
            FROM course_lessons cl
            INNER JOIN courses c ON c.id = cl.course_id
            WHERE cl.dataset_id = ${dataset.id}
              AND c.status = 'published'
            ORDER BY cl.course_id ASC
          `,
  ])

  const [benchmarkRefs, courseRefs] = await Promise.all([
    Promise.all(benchmarkRows.map((row) => getBenchmarkRef(sql, row.id, user))),
    Promise.all(courseRows.map((row) => getCourseRef(sql, row.course_id, user))),
  ])

  const benchmarks = benchmarkRefs.filter((ref): ref is EntityRef => ref !== null)
  const courses = courseRefs.filter((ref): ref is EntityRef => ref !== null)

  return ok(c, {
    dataset: datasetPayload(dataset),
    versions: versions.map((version) => versionPayload(version, dataset.slug)),
    used_by: {
      benchmarks,
      notebooks_count: Number(notebookCountRow[0]?.count ?? 0),
      courses,
    },
  })
})

datasetRoutes.post('/datasets', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'datasets:write')
  if (scopeError) return scopeError

  const parsed = createDatasetSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return fail(c, 422, 'dataset_invalid', 'Invalid dataset fields.', parsed.error.flatten())
  }

  const slugResult = await resolveDatasetSlug(sql, user.id, parsed.data.title, parsed.data.slug)
  if (!slugResult.ok) {
    return fail(c, 409, 'dataset_slug_taken', 'A dataset with this slug already exists.')
  }
  const slug = slugResult.slug
  const now = nowIso()
  const moderationDefault =
    (c.env as Record<string, string | undefined> | undefined)?.DATASET_MODERATION_DEFAULT ??
    process.env.DATASET_MODERATION_DEFAULT
  const defaultModerationStatus = moderationDefault === 'pending' ? 'pending' : 'approved'

  let row: DatasetRow | undefined
  try {
    ;[row] = await sql<DatasetRow[]>`
      INSERT INTO datasets
        (slug, owner_id, title, summary, description, domain, license, visibility,
         moderation_status, featured, latest_version, download_count, created_at, updated_at)
      VALUES
        (${slug}, ${user.id}, ${parsed.data.title}, ${parsed.data.summary ?? null},
         ${parsed.data.description ?? null}, ${parsed.data.domain}, ${parsed.data.license},
         ${parsed.data.visibility}, ${defaultModerationStatus}, 0, NULL, 0, ${now}, ${now})
      RETURNING *
    `
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE')) {
      return fail(c, 409, 'dataset_slug_taken', 'A dataset with this slug already exists.')
    }
    throw error
  }

  if (!row) return fail(c, 500, 'dataset_create_failed', 'Failed to create the dataset.')
  return c.json(
    {
      ok: true,
      data: {
        dataset: datasetPayload({
          ...row,
          owner_display_name: user.display_name,
          owner_organization: user.organization,
          owner_avatar_url: user.avatar_url,
        }),
      },
      error: null,
    },
    201
  )
})

datasetRoutes.post('/datasets/:slug/versions', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'datasets:write')
  if (scopeError) return scopeError

  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findDatasetForWrite(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') return fail(c, 404, 'dataset_not_found', 'Dataset not found.')
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'dataset_slug_ambiguous',
      'Multiple datasets share this slug; specify ?owner=<owner_id>.'
    )
  }
  const dataset = lookup.dataset
  if (user.id !== dataset.owner_id && user.role !== 'admin') {
    return fail(c, 403, 'dataset_forbidden', 'Only the dataset owner can publish versions.')
  }

  const body = await c.req.parseBody()
  const file = body.file
  if (!(file instanceof File)) {
    return fail(c, 422, 'dataset_file_required', 'A dataset artifact file is required.')
  }

  const tagValue = typeof body.version_tag === 'string' ? body.version_tag : ''
  const parsedTag = versionTagSchema.safeParse(tagValue)
  if (!parsedTag.success) {
    return fail(c, 422, 'dataset_version_invalid', 'A valid version tag is required.')
  }

  if (file.size <= 0 || file.size > MAX_ARTIFACT_BYTES) {
    return fail(c, 422, 'dataset_file_size_invalid', 'Artifact must be between 1 byte and 50 MB.')
  }
  if (!isAllowedArtifact(file.name, file.type)) {
    return fail(
      c,
      422,
      'dataset_file_type_invalid',
      'Artifact must have a supported extension (.csv, .tsv, .json, .jsonl, .qasm, .parquet, .txt, or .xlsx).'
    )
  }

  const [existing] = await sql<{ id: number }[]>`
    SELECT id FROM dataset_versions
    WHERE dataset_id = ${dataset.id} AND version_tag = ${parsedTag.data}
    LIMIT 1
  `
  if (existing) {
    return fail(c, 409, 'dataset_version_exists', 'This version tag already exists.')
  }

  const storage = getStorage(c)
  if (!storage) {
    return fail(c, 503, 'storage_not_configured', 'Object storage is not configured.')
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const sha256 = sha256Hex(bytes)
  const fileName = safeFileName(file.name)
  const contentType = contentTypeForArtifact(file.name, file.type)
  const metadata = inspectArtifact(file.name, bytes)
  const changelog = typeof body.changelog === 'string' ? body.changelog.trim() || null : null
  const storageKey = `datasets/${dataset.id}/${parsedTag.data}/${crypto.randomUUID()}-${fileName}`
  const now = nowIso()

  await storage.put(storageKey, bytes, contentType)

  let version: DatasetVersionRow | undefined
  try {
    ;[version] = await sql<DatasetVersionRow[]>`
      INSERT INTO dataset_versions
        (dataset_id, version_tag, changelog, storage_key, file_name, content_type, sha256,
         size_bytes, row_count, schema_json, created_by, created_at)
      VALUES
        (${dataset.id}, ${parsedTag.data}, ${changelog}, ${storageKey}, ${fileName}, ${contentType},
         ${sha256}, ${bytes.byteLength}, ${metadata.row_count}, ${metadata.schema_json},
         ${user.id}, ${now})
      RETURNING *
    `
  } catch (error) {
    await storage.delete(storageKey).catch(() => undefined)
    if (error instanceof Error && error.message.includes('UNIQUE')) {
      return fail(c, 409, 'dataset_version_exists', 'This version tag already exists.')
    }
    throw error
  }

  if (!version) {
    await storage.delete(storageKey).catch(() => undefined)
    return fail(c, 500, 'dataset_version_failed', 'Failed to record the dataset version.')
  }

  const allVersionRows = await sql<{ version_tag: string }[]>`
    SELECT version_tag FROM dataset_versions WHERE dataset_id = ${dataset.id}
  `
  const latestVersion =
    pickLatestSemver(allVersionRows.map((row) => row.version_tag)) ?? parsedTag.data

  await sql`
    UPDATE datasets
    SET latest_version = ${latestVersion}, updated_at = ${now}
    WHERE id = ${dataset.id}
  `

  return c.json(
    { ok: true, data: { version: versionPayload(version, dataset.slug) }, error: null },
    201
  )
})

const patchDatasetSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    summary: z.string().trim().max(2000).nullable(),
    description: z.string().trim().max(20_000).nullable(),
    domain: z.string().trim().min(1).max(64),
    license: z.string().trim().min(1).max(64),
    visibility: z.enum(['public', 'private']),
  })
  .partial()
  .strict()

datasetRoutes.patch('/datasets/:slug', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'datasets:write')
  if (scopeError) return scopeError

  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findDatasetForWrite(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') return fail(c, 404, 'dataset_not_found', 'Dataset not found.')
  if (lookup.status === 'ambiguous') {
    return fail(c, 409, 'dataset_slug_ambiguous', 'Multiple datasets share this slug; specify ?owner=<owner_id>.')
  }
  const dataset = lookup.dataset
  if (user.id !== dataset.owner_id && user.role !== 'admin') {
    return fail(c, 403, 'dataset_forbidden', 'Only the dataset owner can edit this dataset.')
  }

  const parsed = patchDatasetSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return fail(c, 422, 'dataset_invalid', 'Invalid dataset fields.', parsed.error.flatten())
  }
  const d = parsed.data
  const next = {
    title: d.title ?? dataset.title,
    summary: d.summary === undefined ? dataset.summary : d.summary,
    description: d.description === undefined ? dataset.description : d.description,
    domain: d.domain ?? dataset.domain,
    license: d.license ?? dataset.license,
    visibility: d.visibility ?? dataset.visibility,
  }
  await sql`
    UPDATE datasets
    SET title = ${next.title}, summary = ${next.summary}, description = ${next.description},
        domain = ${next.domain}, license = ${next.license}, visibility = ${next.visibility},
        updated_at = ${nowIso()}
    WHERE id = ${dataset.id}
  `
  const [row] = await findDatasetsBySlug(sql, dataset.slug, dataset.owner_id)
  return ok(c, { dataset: datasetPayload(row ?? dataset) })
})

datasetRoutes.delete('/datasets/:slug', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'datasets:write')
  if (scopeError) return scopeError

  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findDatasetForWrite(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') return fail(c, 404, 'dataset_not_found', 'Dataset not found.')
  if (lookup.status === 'ambiguous') {
    return fail(c, 409, 'dataset_slug_ambiguous', 'Multiple datasets share this slug; specify ?owner=<owner_id>.')
  }
  const dataset = lookup.dataset
  if (user.id !== dataset.owner_id && user.role !== 'admin') {
    return fail(c, 403, 'dataset_forbidden', 'Only the dataset owner can delete this dataset.')
  }

  const versions = await sql<{ id: number; storage_key: string }[]>`
    SELECT id, storage_key FROM dataset_versions WHERE dataset_id = ${dataset.id}
  `
  // Detach nullable references before deleting (safe even without FK enforcement).
  await sql`UPDATE benchmarks SET dataset_version_id = NULL WHERE dataset_id = ${dataset.id}`
  await sql`UPDATE benchmarks SET dataset_id = NULL WHERE dataset_id = ${dataset.id}`
  await sql`UPDATE notebooks SET dataset_version_id = NULL WHERE dataset_id = ${dataset.id}`
  await sql`UPDATE notebooks SET dataset_id = NULL WHERE dataset_id = ${dataset.id}`
  await sql`UPDATE course_lessons SET dataset_id = NULL WHERE dataset_id = ${dataset.id}`
  await sql`DELETE FROM dataset_versions WHERE dataset_id = ${dataset.id}`
  await sql`DELETE FROM datasets WHERE id = ${dataset.id}`

  const storage = getStorage(c)
  if (storage) {
    for (const version of versions) {
      await storage.delete(version.storage_key).catch(() => undefined)
    }
  }
  return ok(c, { deleted: true, slug: dataset.slug })
})

datasetRoutes.get('/datasets/:slug/versions/:tag/download', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const ownerId = c.req.query('owner')?.trim() || undefined
  const lookup = await findDatasetForRead(sql, c.req.param('slug'), user, ownerId)
  if (lookup.status === 'not_found') {
    return fail(c, 404, 'dataset_not_found', 'Dataset not found.')
  }
  if (lookup.status === 'ambiguous') {
    return fail(
      c,
      409,
      'dataset_slug_ambiguous',
      'Multiple datasets share this slug; specify ?owner=<owner_id>.'
    )
  }
  const dataset = lookup.dataset

  const [version] = await sql<DatasetVersionRow[]>`
    SELECT * FROM dataset_versions
    WHERE dataset_id = ${dataset.id} AND version_tag = ${c.req.param('tag')}
    LIMIT 1
  `
  if (!version) return fail(c, 404, 'dataset_version_not_found', 'Dataset version not found.')

  const etag = `"${version.sha256}"`
  const ifNoneMatch = c.req.header('if-none-match')?.trim()
  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === version.sha256 || ifNoneMatch === '*')) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'X-Checksum-Sha256': version.sha256,
        'Cache-Control': 'private, max-age=0, must-revalidate',
      },
    })
  }

  const storage = getStorage(c)
  if (!storage) {
    return fail(c, 503, 'storage_not_configured', 'Object storage is not configured.')
  }

  const object = await storage.get(version.storage_key)
  if (!object) {
    return fail(c, 404, 'dataset_artifact_not_found', 'Dataset artifact not found in storage.')
  }

  const bytes = new Uint8Array(await new Response(object.body).arrayBuffer())
  if (sha256Hex(bytes) !== version.sha256) {
    return fail(c, 500, 'dataset_artifact_corrupted', 'Dataset artifact checksum verification failed.')
  }

  await sql`
    UPDATE datasets SET download_count = download_count + 1 WHERE id = ${dataset.id}
  `

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': version.content_type,
      'Content-Disposition': `attachment; filename="${version.file_name.replace(/"/g, '')}"`,
      'Content-Length': String(bytes.byteLength),
      ETag: etag,
      'X-Checksum-Sha256': version.sha256,
      'Cache-Control': 'private, max-age=0, must-revalidate',
    },
  })
})
