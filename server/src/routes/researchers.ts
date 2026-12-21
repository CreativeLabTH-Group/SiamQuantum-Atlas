import { Hono } from 'hono'
import { getSql, type AppContext, type AppEnv, type SqlClient } from '../db/client'
import { currentUser, requireCookieAuth } from '../lib/auth'
import { fail, intParam, ok } from '../lib/http'
import { enforceRateLimit } from '../lib/rateLimit'
import { getBenchmarkRef } from '../lib/refs'

export const researcherRoutes = new Hono<AppEnv>()

type Bucket = 'today' | 'this week' | 'this month' | 'a while ago'

function lastSeenBucket(lastSeenAt: string | null, createdAt: string): Bucket {
  const t = Date.parse(lastSeenAt || createdAt)
  if (Number.isNaN(t)) return 'a while ago'
  const days = (Date.now() - t) / 86_400_000
  if (days < 1) return 'today'
  if (days < 7) return 'this week'
  if (days < 30) return 'this month'
  return 'a while ago'
}

async function followersCount(sql: SqlClient, userId: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`SELECT COUNT(*) AS n FROM user_follows WHERE followee_id = ${userId}`
  return Number(row?.n ?? 0)
}

researcherRoutes.get('/researchers', async (c) => {
  const sql = getSql(c)
  const q = c.req.query('q')?.trim() ?? ''
  const limit = intParam(c.req.query('limit'), 20, 1, 100)
  const params: unknown[] = []
  let where = ''
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`)
    where = `WHERE (display_name LIKE $1 ESCAPE '\\' OR handle LIKE $1 ESCAPE '\\' OR organization LIKE $1 ESCAPE '\\')`
  }
  const items = await sql.unsafe<Record<string, unknown>[]>(
    `SELECT id, handle, display_name, organization, focus, avatar_url, created_at
     FROM local_users
     ${where}
     ORDER BY display_name ASC, id ASC
     LIMIT $${params.length + 1}`,
    [...params, limit]
  )
  return ok(c, { items, limit })
})

researcherRoutes.get('/researchers/:id', async (c) => {
  const sql = getSql(c)
  const param = c.req.param('id').trim()
  const viewer = await currentUser(c)

  const [user] = await sql<
    {
      id: string
      handle: string | null
      display_name: string
      banner_variant: string | null
      organization: string | null
      focus: string | null
      avatar_url: string | null
      bio: string | null
      website_url: string | null
      created_at: string
      last_seen_at: string | null
    }[]
  >`
    SELECT id, handle, display_name, banner_variant, organization, focus, avatar_url, bio, website_url, created_at, last_seen_at
    FROM local_users
    WHERE id = ${param} OR LOWER(handle) = LOWER(${param})
    ORDER BY CASE WHEN id = ${param} THEN 0 ELSE 1 END
    LIMIT 1
  `

  if (!user) {
    return fail(c, 404, 'researcher_not_found', 'Researcher not found.')
  }

  const id = user.id
  const canViewAll = Boolean(viewer && (viewer.id === id || viewer.role === 'admin'))

  const datasetRows = canViewAll
    ? await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          description: string | null
          domain: string
          license: string
          visibility: string
          moderation_status: string
          featured: number | boolean
          latest_version: string | null
          download_count: number
          created_at: string
          updated_at: string
          owner_id: string
        }[]
      >`
        SELECT id, slug, title, summary, description, domain, license, visibility, moderation_status, featured,
               latest_version, download_count, created_at, updated_at, owner_id
        FROM datasets
        WHERE owner_id = ${id}
        ORDER BY created_at DESC, id DESC
      `
    : await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          description: string | null
          domain: string
          license: string
          visibility: string
          moderation_status: string
          featured: number | boolean
          latest_version: string | null
          download_count: number
          created_at: string
          updated_at: string
          owner_id: string
        }[]
      >`
        SELECT id, slug, title, summary, description, domain, license, visibility, moderation_status, featured,
               latest_version, download_count, created_at, updated_at, owner_id
        FROM datasets
        WHERE owner_id = ${id}
          AND visibility = 'public'
          AND moderation_status = 'approved'
        ORDER BY created_at DESC, id DESC
      `

  const datasets = datasetRows.map((dataset) => ({
    id: dataset.id,
    slug: dataset.slug,
    title: dataset.title,
    summary: dataset.summary,
    description: dataset.description,
    domain: dataset.domain,
    license: dataset.license,
    visibility: dataset.visibility,
    moderation_status: dataset.moderation_status,
    featured: Boolean(dataset.featured),
    latest_version: dataset.latest_version,
    download_count: Number(dataset.download_count),
    created_at: dataset.created_at,
    updated_at: dataset.updated_at,
    owner_id: dataset.owner_id,
    cover_image_url: null,
  }))

  const placements = await sql<
    {
      benchmark_id: number
      benchmark_slug: string
      benchmark_title: string
      metric_name: string
      metric_direction: string
      score: number
      placement: number
      created_at: string
    }[]
  >`
    WITH user_best AS (
      SELECT
        s.benchmark_id,
        s.user_id,
        s.score,
        s.created_at,
        s.id AS submission_id,
        b.slug AS benchmark_slug,
        b.title AS benchmark_title,
        b.metric_name,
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
      WHERE b.status <> 'draft'
        AND s.status = 'scored'
        AND s.score IS NOT NULL
    ),
    ranked AS (
      SELECT
        benchmark_id,
        benchmark_slug,
        benchmark_title,
        metric_name,
        metric_direction,
        user_id,
        score,
        created_at,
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
    SELECT benchmark_id, benchmark_slug, benchmark_title, metric_name, metric_direction, score, placement, created_at
    FROM ranked
    WHERE user_id = ${id}
    ORDER BY placement ASC, created_at DESC
  `

  const corpusSubmissions = await sql<
    {
      id: number
      title: string
      category: string
      source_url: string | null
      province_code: string | null
      created_at: string
    }[]
  >`
    SELECT id, title, category, source_url, province_code, created_at
    FROM local_submitted_data
    WHERE user_id = ${id} AND status = 'approved'
    ORDER BY created_at DESC, id DESC
    LIMIT 20
  `

  const medals = await sql<
    {
      id: number
      source_type: string
      source_id: number
      tier: string
      title: string
      awarded_at: string
    }[]
  >`
    SELECT id, source_type, source_id, tier, title, awarded_at
    FROM user_medals
    WHERE user_id = ${id}
    ORDER BY awarded_at DESC, id DESC
  `

  const enrichedMedals = await Promise.all(
    medals.map(async (medal) => {
      const benchmarkId =
        medal.source_type === 'benchmark' || medal.source_type === 'competition'
          ? medal.source_id
          : null
      const benchmark = benchmarkId ? await getBenchmarkRef(sql, benchmarkId, viewer) : null
      return {
        ...medal,
        ...(benchmark ? { benchmark } : {}),
      }
    })
  )

  const modelRows = canViewAll
    ? await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          framework: string
          task_type: string
          license: string
          visibility: string
          moderation_status: string
          latest_version: string | null
          download_count: number
          created_at: string
          updated_at: string
        }[]
      >`
        SELECT id, slug, title, summary, framework, task_type, license, visibility, moderation_status,
               latest_version, download_count, created_at, updated_at
        FROM models
        WHERE owner_id = ${id}
        ORDER BY created_at DESC, id DESC
      `
    : await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          framework: string
          task_type: string
          license: string
          visibility: string
          moderation_status: string
          latest_version: string | null
          download_count: number
          created_at: string
          updated_at: string
        }[]
      >`
        SELECT id, slug, title, summary, framework, task_type, license, visibility, moderation_status,
               latest_version, download_count, created_at, updated_at
        FROM models
        WHERE owner_id = ${id}
          AND visibility = 'public'
          AND moderation_status = 'approved'
        ORDER BY created_at DESC, id DESC
      `

  const models = modelRows.map((model) => ({
    id: model.id,
    slug: model.slug,
    title: model.title,
    summary: model.summary,
    framework: model.framework,
    task_type: model.task_type,
    license: model.license,
    visibility: model.visibility,
    moderation_status: model.moderation_status,
    latest_version: model.latest_version,
    download_count: Number(model.download_count),
    created_at: model.created_at,
    updated_at: model.updated_at,
    owner_id: id,
    cover_image_url: null,
  }))

  const notebookRows = canViewAll
    ? await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          language: string
          execution_status: string
          dataset_id: number | null
          benchmark_id: number | null
          visibility: string
          moderation_status: string
          created_at: string
          updated_at: string
        }[]
      >`
        SELECT id, slug, title, summary, language, execution_status, dataset_id, benchmark_id,
               visibility, moderation_status, created_at, updated_at
        FROM notebooks
        WHERE owner_id = ${id}
        ORDER BY created_at DESC, id DESC
      `
    : await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          language: string
          execution_status: string
          dataset_id: number | null
          benchmark_id: number | null
          visibility: string
          moderation_status: string
          created_at: string
          updated_at: string
        }[]
      >`
        SELECT id, slug, title, summary, language, execution_status, dataset_id, benchmark_id,
               visibility, moderation_status, created_at, updated_at
        FROM notebooks
        WHERE owner_id = ${id}
          AND visibility = 'public'
          AND moderation_status = 'approved'
        ORDER BY created_at DESC, id DESC
      `

  const notebooks = notebookRows.map((notebook) => ({
    id: notebook.id,
    slug: notebook.slug,
    title: notebook.title,
    summary: notebook.summary,
    language: notebook.language,
    execution_status: notebook.execution_status,
    dataset_id: notebook.dataset_id,
    benchmark_id: notebook.benchmark_id,
    visibility: notebook.visibility,
    moderation_status: notebook.moderation_status,
    created_at: notebook.created_at,
    updated_at: notebook.updated_at,
    owner_id: id,
    owner_name: user.display_name,
    cover_image_url: null,
  }))

  const courseRows = canViewAll
    ? await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          level: string
          status: string
          created_at: string
          updated_at: string
          lesson_count: number
        }[]
      >`
        SELECT c.id, c.slug, c.title, c.summary, c.level, c.status, c.created_at, c.updated_at,
               (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count
        FROM courses c
        WHERE c.owner_id = ${id}
        ORDER BY c.created_at DESC, c.id DESC
      `
    : await sql<
        {
          id: number
          slug: string
          title: string
          summary: string | null
          level: string
          status: string
          created_at: string
          updated_at: string
          lesson_count: number
        }[]
      >`
        SELECT c.id, c.slug, c.title, c.summary, c.level, c.status, c.created_at, c.updated_at,
               (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count
        FROM courses c
        WHERE c.owner_id = ${id}
          AND c.status = 'published'
        ORDER BY c.created_at DESC, c.id DESC
      `

  const courses = courseRows.map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    level: course.level,
    status: course.status,
    created_at: course.created_at,
    updated_at: course.updated_at,
    lesson_count: Number(course.lesson_count),
    owner_id: id,
    owner_name: user.display_name,
    cover_image_url: null,
  }))

  const teamRows = await sql<
        {
          id: number
          slug: string
          name: string
          owner_id: string
          owner_name: string | null
          role: string
          joined_at: string
          created_at: string
          updated_at: string
          member_count: number
        }[]
      >`
        SELECT t.id, t.slug, t.name, t.owner_id, owner.display_name AS owner_name, tm.role,
               tm.created_at AS joined_at, t.created_at, t.updated_at,
               (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id AND x.status = 'accepted') AS member_count
        FROM team_members tm
        INNER JOIN teams t ON t.id = tm.team_id
        LEFT JOIN local_users owner ON owner.id = t.owner_id
        WHERE tm.user_id = ${id}
          AND tm.status = 'accepted'
        ORDER BY tm.created_at DESC, t.id DESC
      `

  const teams = teamRows.map((team) => ({
    id: team.id,
    slug: team.slug,
    name: team.name,
    owner_id: team.owner_id,
    owner_name: team.owner_name,
    role: team.role,
    joined_at: team.joined_at,
    created_at: team.created_at,
    updated_at: team.updated_at,
    member_count: Number(team.member_count),
    cover_image_url: null,
  }))

  const competitionRows = await sql<
    {
      benchmark_id: number
      team_id: number | null
      joined_at: string
      status: string
      starts_at: string | null
      ends_at: string | null
      task_type: string
      metric_name: string
      metric_direction: string
      description: string | null
      subtitle: string | null
      rules_text: string | null
      owner_id: string
      participant_count: number
      submission_count: number
    }[]
  >`
    SELECT cp.benchmark_id, cp.team_id, cp.joined_at, b.status, b.starts_at, b.ends_at,
           b.task_type, b.metric_name, b.metric_direction, b.description, b.subtitle, b.rules_text, b.owner_id,
           (SELECT COUNT(*) FROM competition_participants cp2 WHERE cp2.benchmark_id = b.id) AS participant_count,
           (SELECT COUNT(*) FROM benchmark_submissions s WHERE s.benchmark_id = b.id) AS submission_count
    FROM competition_participants cp
    INNER JOIN benchmarks b ON b.id = cp.benchmark_id
    WHERE cp.user_id = ${id}
    ORDER BY cp.joined_at DESC, cp.id DESC
  `

  const competitions = (
    await Promise.all(
      competitionRows.map(async (row) => {
        const benchmark = await getBenchmarkRef(sql, row.benchmark_id, viewer)
        if (!benchmark) return null
        return {
          id: benchmark.id,
          slug: benchmark.slug,
          title: benchmark.title,
          kind: benchmark.kind,
          owner: benchmark.owner,
          benchmark,
          team_id: row.team_id,
          joined_at: row.joined_at,
          status: row.status,
          starts_at: row.starts_at,
          ends_at: row.ends_at,
          task_type: row.task_type,
          metric_name: row.metric_name,
          metric_direction: row.metric_direction,
          description: row.description,
          subtitle: row.subtitle,
          rules_text: row.rules_text,
          participant_count: Number(row.participant_count ?? 0),
          submission_count: Number(row.submission_count ?? 0),
          owner_id: row.owner_id,
          joined: true,
          cover_image_url: null,
        }
      })
    )
  ).filter((item): item is NonNullable<typeof item> => item !== null)

  const followers_count = await followersCount(sql, id)
  const [followingRow] = await sql<{ n: number }[]>`SELECT COUNT(*) AS n FROM user_follows WHERE follower_id = ${id}`
  let is_following = false
  if (viewer && viewer.id !== id) {
    const [f] = await sql<{ n: number }[]>`
      SELECT 1 AS n FROM user_follows WHERE follower_id = ${viewer.id} AND followee_id = ${id} LIMIT 1
    `
    is_following = Boolean(f)
  }
  const { last_seen_at, created_at, ...publicUser } = user

  return ok(c, {
    ...publicUser,
    joined_at: created_at,
    last_seen_bucket: lastSeenBucket(last_seen_at, created_at),
    followers_count,
    following_count: Number(followingRow?.n ?? 0),
    is_following,
    is_me: viewer?.id === id,
    researcher: { ...publicUser, created_at },
    datasets,
    models,
    notebooks,
    courses,
    teams,
    competitions,
    leaderboard_placements: placements,
    corpus_submissions: corpusSubmissions,
    medals: enrichedMedals,
    counts: {
      datasets: datasets.length,
      models: models.length,
      notebooks: notebooks.length,
      courses: courses.length,
      competitions: competitions.length,
      teams: teams.length,
    },
  })
})

async function setFollow(c: AppContext, follow: boolean) {
  const viewer = await requireCookieAuth(c)
  if (viewer instanceof Response) return viewer
  const blocked = await enforceRateLimit(c, `follow:${viewer.id}`, 60, 60_000)
  if (blocked) return blocked
  const sql = getSql(c)
  const param = c.req.param('id')!.trim()
  const [target] = await sql<{ id: string }[]>`
    SELECT id FROM local_users WHERE id = ${param} OR LOWER(handle) = LOWER(${param})
    ORDER BY CASE WHEN id = ${param} THEN 0 ELSE 1 END LIMIT 1
  `
  if (!target) return fail(c, 404, 'researcher_not_found', 'Researcher not found.')
  if (target.id === viewer.id) return fail(c, 400, 'cannot_follow_self', 'You cannot follow yourself.')
  if (follow) {
    await sql`
      INSERT OR IGNORE INTO user_follows (follower_id, followee_id, created_at)
      VALUES (${viewer.id}, ${target.id}, ${new Date().toISOString()})
    `
  } else {
    await sql`DELETE FROM user_follows WHERE follower_id = ${viewer.id} AND followee_id = ${target.id}`
  }
  return ok(c, { following: follow, followers_count: await followersCount(sql, target.id) })
}

researcherRoutes.post('/researchers/:id/follow', (c) => setFollow(c, true))
researcherRoutes.delete('/researchers/:id/follow', (c) => setFollow(c, false))
