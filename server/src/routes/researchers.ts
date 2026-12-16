import { Hono } from 'hono'
import { getSql, type AppEnv } from '../db/client'
import { fail, ok } from '../lib/http'

export const researcherRoutes = new Hono<AppEnv>()

researcherRoutes.get('/researchers/:id', async (c) => {
  const sql = getSql(c)
  const id = c.req.param('id').trim()

  const [user] = await sql<
    {
      id: string
      display_name: string
      organization: string | null
      focus: string | null
      avatar_url: string | null
      created_at: string
    }[]
  >`
    SELECT id, display_name, organization, focus, avatar_url, created_at
    FROM local_users
    WHERE id = ${id}
    LIMIT 1
  `

  if (!user) {
    return fail(c, 404, 'researcher_not_found', 'Researcher not found.')
  }

  const datasets = await sql<
    {
      id: number
      slug: string
      title: string
      summary: string | null
      domain: string
      license: string
      latest_version: string | null
      download_count: number
      created_at: string
    }[]
  >`
    SELECT id, slug, title, summary, domain, license, latest_version, download_count, created_at
    FROM datasets
    WHERE owner_id = ${id}
      AND visibility = 'public'
      AND moderation_status = 'approved'
    ORDER BY created_at DESC, id DESC
  `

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

  return ok(c, {
    researcher: user,
    datasets,
    leaderboard_placements: placements,
    corpus_submissions: corpusSubmissions,
    medals,
  })
})
