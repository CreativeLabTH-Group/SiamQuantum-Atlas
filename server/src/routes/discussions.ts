import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { requireAdmin, requireUser } from '../lib/auth'
import { fail, nowIso, ok } from '../lib/http'
import { logAdminAction } from './admin'

export const discussionRoutes = new Hono<AppEnv>()

const createThreadSchema = z.object({
  target_type: z.enum(['dataset', 'benchmark']),
  target_id: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10_000),
})

const replySchema = z.object({
  body: z.string().trim().min(1).max(10_000),
})

const editSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(10_000),
})

const moderateSchema = z.object({
  status: z.enum(['active', 'hidden']),
})

discussionRoutes.get('/discussions', async (c) => {
  const sql = getSql(c)
  const targetType = c.req.query('target_type')?.trim()
  const targetId = Number(c.req.query('target_id'))
  if (!targetType || !['dataset', 'benchmark'].includes(targetType) || !Number.isInteger(targetId)) {
    return fail(c, 422, 'discussion_query_invalid', 'target_type (dataset|benchmark) and integer target_id are required.')
  }

  const threads = await sql<Record<string, unknown>[]>`
    SELECT d.id, d.target_type, d.target_id, d.author_id, d.title, d.body, d.status, d.edited_at, d.created_at, d.updated_at,
           u.display_name AS author_name, u.avatar_url AS author_avatar
    FROM discussions d
    INNER JOIN local_users u ON u.id = d.author_id
    WHERE d.target_type = ${targetType} AND d.target_id = ${targetId} AND d.status = 'active'
    ORDER BY d.created_at DESC, d.id DESC
  `

  const replies = await sql<Record<string, unknown>[]>`
    SELECT r.id, r.discussion_id, r.author_id, r.body, r.status, r.edited_at, r.created_at, r.updated_at,
           u.display_name AS author_name, u.avatar_url AS author_avatar
    FROM discussion_replies r
    INNER JOIN local_users u ON u.id = r.author_id
    INNER JOIN discussions d ON d.id = r.discussion_id
    WHERE d.target_type = ${targetType} AND d.target_id = ${targetId} AND d.status = 'active' AND r.status = 'active'
    ORDER BY r.created_at ASC, r.id ASC
  `

  return ok(c, { threads, replies })
})

discussionRoutes.post('/discussions', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const body = await c.req.json().catch(() => null)
  const parsed = createThreadSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'discussion_invalid', 'Invalid discussion thread.', parsed.error.flatten())

  const sql = getSql(c)
  const now = nowIso()
  const [thread] = await sql<Record<string, unknown>[]>`
    INSERT INTO discussions (target_type, target_id, author_id, title, body, status, created_at, updated_at)
    VALUES (${parsed.data.target_type}, ${parsed.data.target_id}, ${user.id}, ${parsed.data.title}, ${parsed.data.body}, 'active', ${now}, ${now})
    RETURNING *
  `
  return c.json({ ok: true, data: { thread }, error: null }, 201)
})

discussionRoutes.post('/discussions/:id/replies', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const discussionId = Number(c.req.param('id'))
  if (!Number.isInteger(discussionId) || discussionId <= 0) {
    return fail(c, 422, 'discussion_invalid', 'Invalid discussion id.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = replySchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'discussion_reply_invalid', 'Reply body is required.')

  const sql = getSql(c)
  const [thread] = await sql<{ id: number; author_id: string; title: string; status: string }[]>`
    SELECT id, author_id, title, status FROM discussions WHERE id = ${discussionId} LIMIT 1
  `
  if (!thread || thread.status !== 'active') {
    return fail(c, 404, 'discussion_not_found', 'Discussion thread not found.')
  }

  const now = nowIso()
  const [reply] = await sql<Record<string, unknown>[]>`
    INSERT INTO discussion_replies (discussion_id, author_id, body, status, created_at, updated_at)
    VALUES (${discussionId}, ${user.id}, ${parsed.data.body}, 'active', ${now}, ${now})
    RETURNING *
  `

  if (thread.author_id !== user.id) {
    await sql`
      INSERT INTO notifications (user_id, kind, title, body, link, is_read, created_at)
      VALUES (${thread.author_id}, 'discussion_reply', ${`New reply on "${thread.title}"`}, ${parsed.data.body.slice(0, 140)}, ${`/discussions/${discussionId}`}, 0, ${now})
    `
  }

  return c.json({ ok: true, data: { reply }, error: null }, 201)
})

discussionRoutes.patch('/discussions/:id', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = editSchema.safeParse(body)
  if (!Number.isInteger(id) || !parsed.success) return fail(c, 422, 'discussion_invalid', 'Invalid edit payload.')

  const sql = getSql(c)
  const [existing] = await sql<{ id: number; author_id: string; title: string }[]>`
    SELECT id, author_id, title FROM discussions WHERE id = ${id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'discussion_not_found', 'Discussion not found.')
  if (existing.author_id !== user.id) return fail(c, 403, 'discussion_forbidden', 'Only the author can edit this thread.')

  const now = nowIso()
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE discussions
    SET title = ${parsed.data.title ?? existing.title}, body = ${parsed.data.body}, edited_at = ${now}, updated_at = ${now}
    WHERE id = ${id}
    RETURNING *
  `
  return ok(c, { thread: updated })
})

discussionRoutes.patch('/discussions/replies/:id', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = replySchema.safeParse(body)
  if (!Number.isInteger(id) || !parsed.success) return fail(c, 422, 'discussion_reply_invalid', 'Invalid edit payload.')

  const sql = getSql(c)
  const [existing] = await sql<{ id: number; author_id: string }[]>`
    SELECT id, author_id FROM discussion_replies WHERE id = ${id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'reply_not_found', 'Reply not found.')
  if (existing.author_id !== user.id) return fail(c, 403, 'discussion_forbidden', 'Only the author can edit this reply.')

  const now = nowIso()
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE discussion_replies SET body = ${parsed.data.body}, edited_at = ${now}, updated_at = ${now} WHERE id = ${id} RETURNING *
  `
  return ok(c, { reply: updated })
})

discussionRoutes.patch('/admin/discussions/:id/moderate', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = moderateSchema.safeParse(body)
  if (!Number.isInteger(id) || !parsed.success) return fail(c, 422, 'discussion_invalid', 'Invalid moderation payload.')

  const sql = getSql(c)
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE discussions SET status = ${parsed.data.status}, updated_at = ${nowIso()} WHERE id = ${id} RETURNING *
  `
  if (!updated) return fail(c, 404, 'discussion_not_found', 'Discussion not found.')

  await logAdminAction(sql, admin, 'discussion_moderated', 'discussion', String(id), parsed.data)
  return ok(c, { thread: updated })
})

discussionRoutes.patch('/admin/discussion-replies/:id/moderate', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = moderateSchema.safeParse(body)
  if (!Number.isInteger(id) || !parsed.success) return fail(c, 422, 'discussion_invalid', 'Invalid moderation payload.')

  const sql = getSql(c)
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE discussion_replies SET status = ${parsed.data.status}, updated_at = ${nowIso()} WHERE id = ${id} RETURNING *
  `
  if (!updated) return fail(c, 404, 'reply_not_found', 'Reply not found.')

  await logAdminAction(sql, admin, 'discussion_reply_moderated', 'discussion_reply', String(id), parsed.data)
  return ok(c, { reply: updated })
})
