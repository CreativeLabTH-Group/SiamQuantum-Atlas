import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { currentUser, requireCookieAuth, requireScope, requireUser } from '../lib/auth'
import { fail, intParam, nowIso, ok } from '../lib/http'
import { getBenchmarkRef, type EntityRef } from '../lib/refs'
import { allocateSuffixedSlug, slugify } from '../lib/slug'

export const teamRoutes = new Hono<AppEnv>()

const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(120),
})

const inviteSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    user_id: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    display_name: z.string().trim().min(1).optional(),
  })
  .refine(
    (data) => Boolean(data.identifier || data.user_id || data.email || data.display_name),
    { message: 'Provide identifier, user_id, email, or display_name.' }
  )

const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(120),
})

const respondSchema = z.object({
  action: z.enum(['accept', 'decline']),
})

teamRoutes.get('/teams', async (c) => {
  const sql = getSql(c)
  const q = c.req.query('q')?.trim() ?? ''
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const params: unknown[] = []
  let where = ''
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`)
    where = `WHERE (t.name LIKE $1 ESCAPE '\\' OR t.slug LIKE $1 ESCAPE '\\')`
  }
  const items = await sql.unsafe<Record<string, unknown>[]>(
    `SELECT t.id, t.slug, t.name, t.owner_id, t.created_at,
            (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.status = 'accepted') AS member_count
     FROM teams t
     ${where}
     ORDER BY t.name ASC, t.id ASC
     LIMIT $${params.length + 1}`,
    [...params, limit]
  )
  return ok(c, { items, limit })
})

teamRoutes.get('/teams/mine', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'read')
  if (scopeError) return scopeError

  const sql = getSql(c)
  const items = await sql<Record<string, unknown>[]>`
    SELECT t.id, t.slug, t.name, t.owner_id, tm.role, tm.status, t.created_at
    FROM team_members tm
    INNER JOIN teams t ON t.id = tm.team_id
    WHERE tm.user_id = ${user.id} AND tm.status IN ('accepted', 'invited')
    ORDER BY t.created_at DESC
  `
  if (items.length === 0) return ok(c, { items: [] })

  const memberRows = await sql<{ team_id: number; id: string; display_name: string | null; role: string }[]>`
    SELECT tm.team_id, u.id, u.display_name, tm.role
    FROM team_members tm
    INNER JOIN local_users u ON u.id = tm.user_id
    INNER JOIN team_members self_tm ON self_tm.team_id = tm.team_id
    WHERE self_tm.user_id = ${user.id}
      AND self_tm.status IN ('accepted', 'invited')
      AND tm.status = 'accepted'
    ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.created_at ASC
  `

  const membersByTeam = new Map<number, Array<{ id: string; display_name: string | null; role: string }>>()
  for (const row of memberRows) {
    const list = membersByTeam.get(row.team_id) ?? []
    list.push({ id: row.id, display_name: row.display_name, role: row.role })
    membersByTeam.set(row.team_id, list)
  }

  return ok(c, {
    items: items.map((item) => ({
      ...item,
      members: membersByTeam.get(Number(item.id)) ?? [],
    })),
  })
})

teamRoutes.get('/teams/:id', async (c) => {
  const sql = getSql(c)
  const viewer = await currentUser(c)
  const rawId = c.req.param('id').trim()
  const numericId = Number(rawId)

  const [team] =
    Number.isInteger(numericId) && numericId > 0
      ? await sql<
          {
            id: number
            slug: string
            name: string
            description?: string | null
            owner_id: string
            created_at: string
          }[]
        >`
          SELECT * FROM teams WHERE id = ${numericId} LIMIT 1
        `
      : rawId
        ? await sql<
            {
              id: number
              slug: string
              name: string
              description?: string | null
              owner_id: string
              created_at: string
            }[]
          >`
            SELECT * FROM teams WHERE slug = ${rawId} LIMIT 1
          `
        : []

  if (!team) {
    return fail(c, 404, 'team_not_found', 'Team not found.')
  }

  const members = await sql<
    {
      user_id: string
      display_name: string | null
      avatar: string | null
      role: string
      joined_at: string
    }[]
  >`
    SELECT tm.user_id, u.display_name, u.avatar_url AS avatar, tm.role, tm.created_at AS joined_at
    FROM team_members tm
    INNER JOIN local_users u ON u.id = tm.user_id
    WHERE tm.team_id = ${team.id}
      AND tm.status = 'accepted'
    ORDER BY CASE WHEN tm.role = 'owner' THEN 0 ELSE 1 END, tm.created_at ASC
  `

  const participatedRows = await sql<{ benchmark_id: number }[]>`
    SELECT DISTINCT benchmark_id
    FROM (
      SELECT benchmark_id FROM competition_participants WHERE team_id = ${team.id}
      UNION
      SELECT benchmark_id FROM benchmark_submissions WHERE team_id = ${team.id}
    )
    ORDER BY benchmark_id ASC
  `

  const participatedRefs = (
    await Promise.all(
      participatedRows.map((row) => getBenchmarkRef(sql, row.benchmark_id, viewer))
    )
  ).filter((ref): ref is EntityRef => ref !== null)

  const submissionRows = await sql<
    {
      id: number
      benchmark_id: number
      user_id: string
      score: number | null
      status: string
      created_at: string
      submitter_display_name: string | null
      submitter_avatar: string | null
    }[]
  >`
    SELECT s.id, s.benchmark_id, s.user_id, s.score, s.status, s.created_at,
           u.display_name AS submitter_display_name, u.avatar_url AS submitter_avatar
    FROM benchmark_submissions s
    LEFT JOIN local_users u ON u.id = s.user_id
    WHERE s.team_id = ${team.id}
    ORDER BY s.created_at DESC, s.id DESC
  `

  const submissions = (
    await Promise.all(
      submissionRows.map(async (row) => {
        const benchmark = await getBenchmarkRef(sql, row.benchmark_id, viewer)
        if (!benchmark) return null
        return {
          id: row.id,
          score: row.score,
          status: row.status,
          created_at: row.created_at,
          submitter: {
            id: row.user_id,
            display_name: row.submitter_display_name ?? row.user_id,
            avatar: row.submitter_avatar ?? null,
          },
          benchmark,
        }
      })
    )
  ).filter((item): item is NonNullable<typeof item> => item !== null)

  return ok(c, {
    id: team.id,
    slug: team.slug,
    name: team.name,
    ...(typeof team.description === 'string' ? { description: team.description } : {}),
    created_at: team.created_at,
    members,
    competitions: participatedRefs,
    benchmarks: participatedRefs,
    submissions,
  })
})

teamRoutes.post('/teams', async (c) => {
  const user = await requireCookieAuth(c)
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
  const user = await requireCookieAuth(c)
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

  let targetUser: { id: string } | undefined
  if (parsed.data.email) {
    ;[targetUser] = await sql<{ id: string }[]>`
      SELECT id FROM local_users WHERE LOWER(email) = LOWER(${parsed.data.email}) LIMIT 1
    `
  } else if (parsed.data.display_name) {
    ;[targetUser] = await sql<{ id: string }[]>`
      SELECT id FROM local_users WHERE LOWER(display_name) = LOWER(${parsed.data.display_name}) LIMIT 1
    `
  } else {
    const lookup = (parsed.data.identifier ?? parsed.data.user_id)!
    ;[targetUser] = await sql<{ id: string }[]>`
      SELECT id FROM local_users
      WHERE id = ${lookup} OR LOWER(email) = LOWER(${lookup}) OR LOWER(display_name) = LOWER(${lookup})
      LIMIT 1
    `
  }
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
  const user = await requireCookieAuth(c)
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
  const user = await requireCookieAuth(c)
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

teamRoutes.patch('/teams/:id', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const teamId = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => null)
  const parsed = updateTeamSchema.safeParse(body)
  if (!Number.isInteger(teamId) || teamId <= 0 || !parsed.success) {
    return fail(c, 422, 'team_invalid', 'Team name must be 2-120 characters.')
  }

  const sql = getSql(c)
  const [team] = await sql<{ id: number }[]>`SELECT id FROM teams WHERE id = ${teamId} LIMIT 1`
  if (!team) return fail(c, 404, 'team_not_found', 'Team not found.')

  const [membership] = await sql<{ id: number; role: string }[]>`
    SELECT id, role FROM team_members WHERE team_id = ${teamId} AND user_id = ${user.id} LIMIT 1
  `
  if (!membership || membership.role !== 'owner') {
    return fail(c, 403, 'team_forbidden', 'Only the team owner can update this team.')
  }

  const now = nowIso()
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE teams
    SET name = ${parsed.data.name}, updated_at = ${now}
    WHERE id = ${teamId}
    RETURNING *
  `
  return ok(c, { team: updated })
})

teamRoutes.delete('/teams/:id', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const teamId = Number(c.req.param('id'))
  if (!Number.isInteger(teamId) || teamId <= 0) {
    return fail(c, 422, 'team_invalid', 'Invalid team ID.')
  }

  const sql = getSql(c)
  const [team] = await sql<{ id: number }[]>`SELECT id FROM teams WHERE id = ${teamId} LIMIT 1`
  if (!team) return fail(c, 404, 'team_not_found', 'Team not found.')

  const [membership] = await sql<{ id: number; role: string }[]>`
    SELECT id, role FROM team_members WHERE team_id = ${teamId} AND user_id = ${user.id} LIMIT 1
  `
  if (!membership || membership.role !== 'owner') {
    return fail(c, 403, 'team_forbidden', 'Only the team owner can delete this team.')
  }

  await sql`DELETE FROM team_members WHERE team_id = ${teamId}`
  await sql`DELETE FROM teams WHERE id = ${teamId}`
  return ok(c, { deleted: true, id: teamId })
})
