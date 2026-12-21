import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { currentUser, requireScope, requireUser, type LocalUser } from '../lib/auth'
import {
  MAX_ARTIFACT_BYTES,
  contentTypeForArtifact,
  isAllowedModelArtifact,
  safeFileName,
  sha256Hex,
} from '../lib/artifacts'
import { fail, intParam, nowIso, ok } from '../lib/http'
import { compareSemver, pickLatestSemver, versionTagSchema } from '../lib/semver'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'
import { getStorage } from '../lib/storage'

export const modelRoutes = new Hono<AppEnv>()

const createModelSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  summary: z.string().trim().max(500).optional().nullable(),
  framework: z.string().trim().min(1).max(64).default('qiskit'),
  task_type: z.string().trim().min(1).max(64).default('circuit-synthesis'),
  license: z.string().trim().min(1).max(64).default('Apache-2.0'),
  visibility: z.enum(['public', 'private']).default('public'),
})

modelRoutes.get('/models', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const q = c.req.query('q')?.trim() ?? ''
  const framework = c.req.query('framework')?.trim() ?? ''
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const offset = (page - 1) * limit

  const conditions: string[] = []
  const params: unknown[] = []

  if (user) {
    params.push(user.id)
    conditions.push(`((m.visibility = 'public' AND m.moderation_status = 'approved') OR m.owner_id = $${params.length})`)
  } else {
    conditions.push("m.visibility = 'public' AND m.moderation_status = 'approved'")
  }
  if (user && c.req.query('mine') === '1') {
    params.push(user.id)
    conditions.push(`m.owner_id = $${params.length}`)
  }
  if (framework) {
    params.push(framework)
    conditions.push(`m.framework = $${params.length}`)
  }
  if (q) {
    const escaped = q.replace(/[\\%_]/g, '\\$&')
    params.push(`%${escaped}%`)
    conditions.push(`(m.title LIKE $${params.length} ESCAPE '\\' OR m.summary LIKE $${params.length} ESCAPE '\\')`)
  }

  const where = `WHERE ${conditions.join(' AND ')}`
  const rows = await sql.unsafe<Record<string, unknown>[]>(
    `SELECT m.*, u.display_name AS owner_name, u.avatar_url AS owner_avatar
     FROM models m
     INNER JOIN local_users u ON u.id = m.owner_id
     ${where}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  )
  return ok(c, { items: rows, page, limit })
})

modelRoutes.get('/models/:slug', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()

  const rows = ownerId
    ? await sql<Record<string, unknown>[]>`
        SELECT m.*, u.display_name AS owner_name FROM models m
        INNER JOIN local_users u ON u.id = m.owner_id
        WHERE m.slug = ${slug} AND m.owner_id = ${ownerId} LIMIT 1
      `
    : await sql<Record<string, unknown>[]>`
        SELECT m.*, u.display_name AS owner_name FROM models m
        INNER JOIN local_users u ON u.id = m.owner_id
        WHERE m.slug = ${slug} ORDER BY m.id ASC LIMIT 2
      `

  if (!ownerId && rows.length > 1) {
    return fail(c, 409, 'model_slug_ambiguous', 'Multiple models share this slug; pass ?owner=<user_id>.')
  }
  const model = rows[0]
  if (!model) return fail(c, 404, 'model_not_found', 'Model not found.')

  const isPublic = model.visibility === 'public' && model.moderation_status === 'approved'
  if (!isPublic && (!user || (user.role !== 'admin' && user.id !== model.owner_id))) {
    return fail(c, 404, 'model_not_found', 'Model not found.')
  }

  const versions = await sql<Record<string, unknown>[]>`
    SELECT id, model_id, version_tag, changelog, file_name, content_type, sha256, size_bytes, created_at
    FROM model_versions WHERE model_id = ${model.id}
  `
  versions.sort((a, b) => compareSemver(String(b.version_tag), String(a.version_tag)))
  return ok(c, { model, versions })
})

modelRoutes.post('/models', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'models:write')
  if (scopeError) return scopeError

  const body = await c.req.json().catch(() => null)
  const parsed = createModelSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'model_invalid', 'Invalid model payload.', parsed.error.flatten())

  const sql = getSql(c)
  const ownerHasSlug = async (candidate: string) => {
    const [found] = await sql<{ id: number }[]>`SELECT id FROM models WHERE owner_id = ${user.id} AND slug = ${candidate} LIMIT 1`
    return Boolean(found)
  }

  let slug = parsed.data.slug
  if (slug) {
    if (await ownerHasSlug(slug)) return fail(c, 409, 'model_slug_taken', 'A model with this slug already exists.')
  } else {
    slug = await allocateSuffixedSlug(slugify(parsed.data.title, 'model'), ownerHasSlug)
  }

  const now = nowIso()
  const [created] = await sql<Record<string, unknown>[]>`
    INSERT INTO models (slug, owner_id, title, summary, framework, task_type, license, visibility, moderation_status, created_at, updated_at)
    VALUES (${slug}, ${user.id}, ${parsed.data.title}, ${parsed.data.summary ?? null}, ${parsed.data.framework},
            ${parsed.data.task_type}, ${parsed.data.license}, ${parsed.data.visibility}, 'approved', ${now}, ${now})
    RETURNING *
  `
  return c.json({ ok: true, data: { model: created }, error: null }, 201)
})

modelRoutes.post('/models/:slug/versions', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'models:write')
  if (scopeError) return scopeError

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const ownerId = c.req.query('owner')?.trim()
  const rows = ownerId
    ? await sql<ModelWriteRow[]>`
        SELECT * FROM models WHERE slug = ${slug} AND owner_id = ${ownerId} LIMIT 1
      `
    : await sql<ModelWriteRow[]>`SELECT * FROM models WHERE slug = ${slug} ORDER BY id ASC`

  let model = rows.find((row) => row.owner_id === user.id)
  if (!model) {
    if (user.role === 'admin') {
      if (rows.length > 1) {
        return fail(c, 409, 'model_slug_ambiguous', 'Multiple models share this slug; pass ?owner=<user_id>.')
      }
      model = rows[0]
    } else {
      const visible = rows.filter(
        (row) => row.visibility === 'public' && row.moderation_status === 'approved'
      )
      if (visible.length === 0) return fail(c, 404, 'model_not_found', 'Model not found.')
      if (visible.length > 1) {
        return fail(c, 409, 'model_slug_ambiguous', 'Multiple models share this slug; pass ?owner=<user_id>.')
      }
      return fail(c, 403, 'model_forbidden', 'Only the owner can publish versions.')
    }
  }
  if (!model) return fail(c, 404, 'model_not_found', 'Model not found.')

  const body = await c.req.parseBody()
  const parsedTag = versionTagSchema.safeParse(typeof body.version_tag === 'string' ? body.version_tag : '')
  if (!parsedTag.success) return fail(c, 422, 'model_version_invalid', 'Version tag must follow vMAJOR.MINOR.PATCH.')

  const file = body.file
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_ARTIFACT_BYTES) {
    return fail(c, 422, 'model_file_invalid', 'A non-empty model artifact file (<= 50MB) is required.')
  }
  if (!isAllowedModelArtifact(file.name)) {
    return fail(
      c,
      400,
      'model_file_type_invalid',
      'Artifact must have a supported model file extension.'
    )
  }

  const [dup] = await sql<{ id: number }[]>`
    SELECT id FROM model_versions WHERE model_id = ${model.id} AND version_tag = ${parsedTag.data} LIMIT 1
  `
  if (dup) return fail(c, 409, 'model_version_exists', 'This model version already exists.')

  const storage = getStorage(c)
  if (!storage) return fail(c, 503, 'storage_not_configured', 'Object storage is not configured.')

  const bytes = new Uint8Array(await file.arrayBuffer())
  const sha256 = sha256Hex(bytes)
  const fileName = safeFileName(file.name)
  const contentType = contentTypeForArtifact(file.name, file.type)
  const storageKey = `models/${model.id}/${parsedTag.data}/${crypto.randomUUID()}-${fileName}`
  await storage.put(storageKey, bytes, contentType)

  const now = nowIso()
  const changelog = typeof body.changelog === 'string' ? body.changelog.trim() || null : null
  const [version] = await sql<Record<string, unknown>[]>`
    INSERT INTO model_versions
      (model_id, version_tag, changelog, storage_key, file_name, content_type, sha256, size_bytes, created_by, created_at)
    VALUES
      (${model.id}, ${parsedTag.data}, ${changelog}, ${storageKey}, ${fileName}, ${contentType}, ${sha256}, ${bytes.byteLength}, ${user.id}, ${now})
    RETURNING id, model_id, version_tag, changelog, file_name, content_type, sha256, size_bytes, created_at
  `

  const allTags = await sql<{ version_tag: string }[]>`SELECT version_tag FROM model_versions WHERE model_id = ${model.id}`
  const latest = pickLatestSemver(allTags.map((t) => t.version_tag))
  await sql`UPDATE models SET latest_version = ${latest}, updated_at = ${now} WHERE id = ${model.id}`

  return c.json({ ok: true, data: { version }, error: null }, 201)
})

const patchModelSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    summary: z.string().trim().max(500).nullable(),
    framework: z.string().trim().min(1).max(64),
    task_type: z.string().trim().min(1).max(64),
    license: z.string().trim().min(1).max(64),
    visibility: z.enum(['public', 'private']),
  })
  .partial()
  .strict()

type ModelWriteRow = {
  id: number
  slug: string
  owner_id: string
  title: string
  summary: string | null
  framework: string
  task_type: string
  license: string
  visibility: string
  moderation_status: string
}

async function loadModelForWrite(c: Context<AppEnv>, user: LocalUser) {
  const sql = getSql(c)
  const slug = c.req.param('slug')!.trim()
  const ownerId = c.req.query('owner')?.trim()
  const rows = ownerId
    ? await sql<ModelWriteRow[]>`SELECT * FROM models WHERE slug = ${slug} AND owner_id = ${ownerId} LIMIT 1`
    : await sql<ModelWriteRow[]>`SELECT * FROM models WHERE slug = ${slug} ORDER BY id ASC`

  const owned = rows.find((row) => row.owner_id === user.id)
  if (owned) return { model: owned }

  if (user.role === 'admin') {
    if (rows.length > 1) {
      return { error: fail(c, 409, 'model_slug_ambiguous', 'Multiple models share this slug; pass ?owner=<user_id>.') }
    }
    const model = rows[0]
    if (!model) return { error: fail(c, 404, 'model_not_found', 'Model not found.') }
    return { model }
  }

  const visible = rows.filter(
    (row) => row.visibility === 'public' && row.moderation_status === 'approved'
  )
  if (visible.length === 0) {
    return { error: fail(c, 404, 'model_not_found', 'Model not found.') }
  }
  if (visible.length > 1) {
    return { error: fail(c, 409, 'model_slug_ambiguous', 'Multiple models share this slug; pass ?owner=<user_id>.') }
  }
  return { error: fail(c, 403, 'model_forbidden', 'Only the owner can modify this model.') }
}

modelRoutes.patch('/models/:slug', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'models:write')
  if (scopeError) return scopeError

  const loaded = await loadModelForWrite(c, user)
  if ('error' in loaded) return loaded.error
  const model = loaded.model

  const parsed = patchModelSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return fail(c, 422, 'model_invalid', 'Invalid model payload.', parsed.error.flatten())
  const d = parsed.data
  const sql = getSql(c)
  await sql`
    UPDATE models
    SET title = ${d.title ?? model.title},
        summary = ${d.summary === undefined ? model.summary : d.summary},
        framework = ${d.framework ?? model.framework},
        task_type = ${d.task_type ?? model.task_type},
        license = ${d.license ?? model.license},
        visibility = ${d.visibility ?? model.visibility},
        updated_at = ${nowIso()}
    WHERE id = ${model.id}
  `
  const [updated] = await sql<Record<string, unknown>[]>`SELECT * FROM models WHERE id = ${model.id}`
  return ok(c, { model: updated })
})

modelRoutes.delete('/models/:slug', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'models:write')
  if (scopeError) return scopeError

  const loaded = await loadModelForWrite(c, user)
  if ('error' in loaded) return loaded.error
  const model = loaded.model

  const sql = getSql(c)
  const versions = await sql<{ storage_key: string }[]>`SELECT storage_key FROM model_versions WHERE model_id = ${model.id}`
  await sql`DELETE FROM model_versions WHERE model_id = ${model.id}`
  await sql`DELETE FROM models WHERE id = ${model.id}`
  const storage = getStorage(c)
  if (storage) {
    for (const v of versions) await storage.delete(v.storage_key).catch(() => undefined)
  }
  return ok(c, { deleted: true, slug: model.slug })
})

modelRoutes.get('/models/:slug/versions/:tag/download', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const slug = c.req.param('slug').trim()
  const tag = c.req.param('tag').trim()

  const [model] = await sql<{ id: number; owner_id: string; visibility: string; moderation_status: string }[]>`
    SELECT id, owner_id, visibility, moderation_status FROM models WHERE slug = ${slug} LIMIT 1
  `
  if (!model) return fail(c, 404, 'model_not_found', 'Model not found.')

  const isPublic = model.visibility === 'public' && model.moderation_status === 'approved'
  if (!isPublic && (!user || (user.role !== 'admin' && user.id !== model.owner_id))) {
    return fail(c, 404, 'model_not_found', 'Model not found.')
  }

  const [version] = await sql<{ id: number; storage_key: string; file_name: string; content_type: string; sha256: string }[]>`
    SELECT id, storage_key, file_name, content_type, sha256
    FROM model_versions WHERE model_id = ${model.id} AND version_tag = ${tag} LIMIT 1
  `
  if (!version) return fail(c, 404, 'model_version_not_found', 'Model version not found.')

  const storage = getStorage(c)
  if (!storage) return fail(c, 503, 'storage_not_configured', 'Object storage is not configured.')

  const stored = await storage.get(version.storage_key)
  if (!stored) return fail(c, 404, 'model_artifact_not_found', 'Model artifact missing from storage.')

  const bytes = new Uint8Array(await new Response(stored.body).arrayBuffer())
  if (sha256Hex(bytes) !== version.sha256) {
    return fail(c, 500, 'model_artifact_corrupted', 'Model artifact failed SHA-256 checksum verification.')
  }

  await sql`UPDATE models SET download_count = download_count + 1 WHERE id = ${model.id}`
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': version.content_type,
      'Content-Disposition': `attachment; filename="${version.file_name}"`,
      'X-Checksum-Sha256': version.sha256,
    },
  })
})
