import { Hono } from 'hono'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { requireAdmin, requireCookieAuth, requireScope, requireUser } from '../lib/auth'
import { fail, intParam, nowIso, ok } from '../lib/http'

export const communityRoutes = new Hono<AppEnv>()

// Documented medal rule:
// - Benchmark rank 1 -> gold
// - Benchmark rank 2-3 -> silver
// - Benchmark rank 4-10 -> bronze
export async function syncMedalsForAll(
  sql: SqlClient
): Promise<{ evaluated: number; newly_awarded: number }> {
  const placements = await sql<
    {
      benchmark_id: number
      benchmark_title: string
      benchmark_slug: string
      user_id: string
      placement: number
    }[]
  >`
    WITH user_best AS (
      SELECT
        s.benchmark_id,
        s.user_id,
        s.score,
        s.created_at,
        s.id AS submission_id,
        b.title AS benchmark_title,
        b.slug AS benchmark_slug,
        b.metric_direction,
        ROW_NUMBER() OVER (
          PARTITION BY s.benchmark_id, s.user_id
          ORDER BY
            CASE WHEN b.metric_direction = 'asc' THEN s.score END ASC,
            CASE WHEN b.metric_direction <> 'asc' THEN s.score END DESC,
            s.created_at ASC,
            s.id ASC
        ) AS user_rn
      FROM benchmark_submissions s
      INNER JOIN benchmarks b ON b.id = s.benchmark_id
      WHERE b.status <> 'draft' AND s.status = 'scored' AND s.score IS NOT NULL
    ),
    ranked AS (
      SELECT
        benchmark_id,
        benchmark_title,
        benchmark_slug,
        user_id,
        ROW_NUMBER() OVER (
          PARTITION BY benchmark_id
          ORDER BY
            CASE WHEN metric_direction = 'asc' THEN score END ASC,
            CASE WHEN metric_direction <> 'asc' THEN score END DESC,
            created_at ASC,
            submission_id ASC
        ) AS placement
      FROM user_best
      WHERE user_rn = 1
    )
    SELECT benchmark_id, benchmark_title, benchmark_slug, user_id, placement
    FROM ranked
    WHERE placement <= 10
  `

  const now = nowIso()
  let awarded = 0
  for (const row of placements) {
    const tier = row.placement === 1 ? 'gold' : row.placement <= 3 ? 'silver' : 'bronze'
    const [existing] = await sql<{ id: number }[]>`
      SELECT id FROM user_medals
      WHERE user_id = ${row.user_id} AND source_type = 'benchmark' AND source_id = ${row.benchmark_id}
      LIMIT 1
    `
    await sql`
      INSERT INTO user_medals (user_id, source_type, source_id, tier, title, awarded_at)
      VALUES (${row.user_id}, 'benchmark', ${row.benchmark_id}, ${tier}, ${`${row.benchmark_title} (#${row.placement})`}, ${now})
      ON CONFLICT(user_id, source_type, source_id)
      DO UPDATE SET tier = ${tier}, title = ${`${row.benchmark_title} (#${row.placement})`}, awarded_at = ${now}
    `
    if (!existing) {
      awarded += 1
      await sql`
        INSERT INTO notifications (user_id, kind, title, body, link, is_read, created_at)
        VALUES (${row.user_id}, 'medal_awarded', ${`Earned ${tier} medal`}, ${`Ranked #${row.placement} in ${row.benchmark_title}`}, ${`/benchmarks/${row.benchmark_slug}`}, 0, ${now})
      `
    }
  }

  return { evaluated: placements.length, newly_awarded: awarded }
}

communityRoutes.post('/admin/medals/sync', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const sql = getSql(c)
  const result = await syncMedalsForAll(sql)
  return ok(c, result)
})

communityRoutes.get('/rankings/users', async (c) => {
  const sql = getSql(c)
  const limit = intParam(c.req.query('limit'), 50, 1, 100)

  const rows = await sql<
    {
      id: string
      display_name: string
      organization: string | null
      avatar_url: string | null
      gold_medals: number
      silver_medals: number
      bronze_medals: number
      dataset_count: number
      points: number
    }[]
  >`
    SELECT
      u.id,
      u.display_name,
      u.organization,
      u.avatar_url,
      COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'gold'), 0) AS gold_medals,
      COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'silver'), 0) AS silver_medals,
      COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'bronze'), 0) AS bronze_medals,
      COALESCE((SELECT COUNT(*) FROM datasets d WHERE d.owner_id = u.id AND d.visibility = 'public' AND d.moderation_status = 'approved'), 0) AS dataset_count,
      (
        COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'gold'), 0) * 100 +
        COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'silver'), 0) * 50 +
        COALESCE((SELECT COUNT(*) FROM user_medals m WHERE m.user_id = u.id AND m.tier = 'bronze'), 0) * 20 +
        COALESCE((SELECT COUNT(*) FROM datasets d WHERE d.owner_id = u.id AND d.visibility = 'public' AND d.moderation_status = 'approved'), 0) * 10
      ) AS points
    FROM local_users u
    ORDER BY points DESC, gold_medals DESC, silver_medals DESC, u.id ASC
    LIMIT ${limit}
  `

  return ok(c, {
    items: rows.map((row, idx) => ({
      rank: idx + 1,
      user: {
        id: row.id,
        display_name: row.display_name,
        organization: row.organization,
        avatar_url: row.avatar_url,
      },
      gold_medals: Number(row.gold_medals),
      silver_medals: Number(row.silver_medals),
      bronze_medals: Number(row.bronze_medals),
      dataset_count: Number(row.dataset_count),
      points: Number(row.points),
    })),
  })
})

communityRoutes.get('/notifications', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'read')
  if (scopeError) return scopeError

  const sql = getSql(c)
  const items = await sql<Record<string, unknown>[]>`
    SELECT * FROM notifications WHERE user_id = ${user.id} ORDER BY created_at DESC, id DESC LIMIT 50
  `
  return ok(c, { items })
})

communityRoutes.patch('/notifications/:id/read', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const id = Number(c.req.param('id'))
  const sql = getSql(c)
  const [updated] = await sql<Record<string, unknown>[]>`
    UPDATE notifications SET is_read = 1 WHERE id = ${id} AND user_id = ${user.id} RETURNING *
  `
  if (!updated) return fail(c, 404, 'notification_not_found', 'Notification not found.')
  return ok(c, { notification: updated })
})

communityRoutes.post('/notifications/read-all', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const sql = getSql(c)
  await sql`UPDATE notifications SET is_read = 1 WHERE user_id = ${user.id} AND is_read = 0`
  return ok(c, { read_all: true })
})
