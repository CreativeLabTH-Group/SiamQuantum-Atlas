import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { requireUser } from '../lib/auth'
import { fail, nowIso, ok } from '../lib/http'
import { allocateSuffixedSlug, slugify } from '../lib/slug'

export const teamRoutes = new Hono<AppEnv>()

const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(120),
})

const inviteSchema = z.object({
  user_id: z.string().trim().min(1),
})

const respondSchema = z.object({
  action: z.enum(['accept', 'decline']),
})

teamRoutes.get('/teams/mine', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const sql = getSql(c)
  const items = await sql<Record<string, unknown>[]>`
    SELECT t.id, t.slug, t.name, t.owner_id, tm.role, tm.status, t.created_at
    FROM team_members tm
    INNER JOIN teams t ON t.id = tm.team_id
    WHERE tm.user_id = ${user.id} AND tm.status IN ('accepted', 'invited')
    ORDER BY t.created_at DESC
  `
  return ok(c, { items })
})

teamRoutes.post('/teams', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const body = await c.req.json().catch(() => null)
  const parsed = createTeamSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'team_invalid', 'Team name must be 2-120 characters.')

  const sql = getSql(c)
  const slug = await allocateSuffixedSlug(slugify(parsed.data.name, 'team'), async (candidate) => {
    const [existing] = await sql<{ id: number }[]>`SELECT id FROM teams WHERE slug = ${candidate} LIMIT 1`
    return Boolean(existing)
  })

  const now = nowIso()
  const [team] = await sql<{ id: number; slug: string; name: string; owner_id: string }[]>`
    INSERT INTO teams (slug, name, owner_id, created_at, updated_at)
    VALUES (${slug}, ${parsed.data.name}, ${user.id}, ${now}, ${now})
    RETURNING *
  `
  if (!team) return fail(c, 500, 'team_create_failed', 'Failed to create team.')

  await sql`
    INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
    VALUES (${team.id}, ${user.id}, 'owner', 'accepted', ${user.id}, ${now}, ${now})
  `

  return c.json({ ok: true, data: { team }, error: null }, 201)
})

teamRoutes.post('/teams/:id/invite', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const teamId = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = inviteSchema.safeParse(body)
  if (!Number.isInteger(teamId) || !parsed.success) return fail(c, 422, 'team_invite_invalid', 'Invalid team invite payload.')

  const sql = getSql(c)
  const [team] = await sql<{ id: number; name: string; owner_id: string }[]>`
    SELECT id, name, owner_id FROM teams WHERE id = ${teamId} LIMIT 1
  `
  if (!team) return fail(c, 404, 'team_not_found', 'Team not found.')
  if (team.owner_id !== user.id) return fail(c, 403, 'team_forbidden', 'Only the team owner can invite members.')

  const [targetUser] = await sql<{ id: string }[]>`SELECT id FROM local_users WHERE id = ${parsed.data.user_id} LIMIT 1`
  if (!targetUser) return fail(c, 404, 'user_not_found', 'Invited user not found.')

  const now = nowIso()
  await sql`
    INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
    VALUES (${teamId}, ${targetUser.id}, 'member', 'invited', ${user.id}, ${now}, ${now})
    ON CONFLICT(team_id, user_id) DO UPDATE SET status = 'invited', invited_by = ${user.id}, updated_at = ${now}
  `

  await sql`
    INSERT INTO notifications (user_id, kind, title, body, link, is_read, created_at)
    VALUES (${targetUser.id}, 'team_invite', ${`Team invite: ${team.name}`}, ${`${user.display_name} invited you to join ${team.name}.`}, ${`/teams/${teamId}`}, 0, ${now})
  `

  return c.json({ ok: true, data: { invited_user_id: targetUser.id, status: 'invited' }, error: null }, 201)
})

teamRoutes.post('/teams/:id/respond', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const teamId = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = respondSchema.safeParse(body)
  if (!Number.isInteger(teamId) || !parsed.success) return fail(c, 422, 'team_respond_invalid', 'Invalid response.')

  const sql = getSql(c)
  const [invite] = await sql<{ id: number; status: string }[]>`
    SELECT id, status FROM team_members WHERE team_id = ${teamId} AND user_id = ${user.id} LIMIT 1
  `
  if (!invite) return fail(c, 404, 'team_invite_not_found', 'Team invite not found.')

  const nextStatus = parsed.data.action === 'accept' ? 'accepted' : 'declined'
  await sql`
    UPDATE team_members SET status = ${nextStatus}, updated_at = ${nowIso()} WHERE id = ${invite.id}
  `
  return ok(c, { team_id: teamId, status: nextStatus })
})

teamRoutes.post('/teams/:id/leave', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const teamId = Number(c.req.param('id'))
  const sql = getSql(c)
  const [membership] = await sql<{ id: number; role: string }[]>`
    SELECT id, role FROM team_members WHERE team_id = ${teamId} AND user_id = ${user.id} LIMIT 1
  `
  if (!membership) return fail(c, 404, 'team_membership_not_found', 'Membership not found.')
  if (membership.role === 'owner') return fail(c, 409, 'team_owner_cannot_leave', 'Team owner cannot leave the team.')

  await sql`DELETE FROM team_members WHERE id = ${membership.id}`
  return ok(c, { team_id: teamId, left: true })
})
