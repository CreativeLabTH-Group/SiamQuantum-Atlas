import { Hono } from 'hono'
import type { AppEnv, SqlClient } from '../db/client'
import { currentUser } from '../lib/auth'
import { canViewBenchmarkRecord } from '../lib/benchmarkAccess'

type SessionUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>

export const leaderboardRoutes = new Hono<AppEnv>()

interface BenchmarkMetaRow {
  id: number
  slug: string
  owner_id: string
  title: string
  metric_name: string
  metric_direction: 'asc' | 'desc'
  status: string
  visibility: string | null
}

interface SuiteTaskRow {
  id: number
  slug: string
  title: string
  description: string | null
  task_type: string
  metric_name: string
  metric_direction: string
  sort_order: number
}

interface SuiteScoreRow {
  task_id: number
  model_id: number
  score: number
  notes: string | null
  created_at: string
  submitted_by: string | null
  model_slug: string
  model_title: string
  model_framework: string
  model_owner_id: string
  owner_display_name: string | null
  owner_avatar_url: string | null
}

interface LeaderboardEntryRow {
  submission_id: number
  title: string
  score: number
  metrics_json: string | null
  sha256: string
  created_at: string
  evaluated_at: string | null
  user_id: string
  display_name: string
  organization: string | null
  avatar_url: string | null
  team_id: number | null
  team_slug: string | null
  team_name: string | null
}

interface ResearcherRankRow {
  user_id: string
  display_name: string
  organization: string | null
  avatar_url: string | null
  dataset_count: number
  total_downloads: number
  benchmark_count: number
  first_place_count: number
  top_3_count: number
  points: number
}

function intParam(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

function parseJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

async function resolveBenchmarkForLeaderboard(
  sql: SqlClient,
  slug: string,
  ownerId: string | undefined,
  user: SessionUser | null
): Promise<
  | { ok: true; benchmark: BenchmarkMetaRow }
  | { ok: false; status: 404 | 409; code: string; message: string }
> {
  const rows = ownerId
    ? await sql<BenchmarkMetaRow[]>`
        SELECT id, slug, owner_id, title, metric_name, metric_direction, status, visibility
        FROM benchmarks
        WHERE slug = ${slug} AND owner_id = ${ownerId}
        LIMIT 1
      `
    : await sql<BenchmarkMetaRow[]>`
        SELECT id, slug, owner_id, title, metric_name, metric_direction, status, visibility
        FROM benchmarks
        WHERE slug = ${slug}
        ORDER BY id ASC
        LIMIT 2
      `

  if (!ownerId && rows.length > 1) {
    return {
      ok: false,
      status: 409,
      code: 'benchmark_slug_ambiguous',
      message: 'Multiple benchmarks share this slug; pass ?owner=<user_id>.',
    }
  }

  const benchmark = rows[0]
  if (!benchmark || !(await canViewBenchmarkRecord(sql, benchmark, user))) {
    return {
      ok: false,
      status: 404,
      code: 'benchmark_not_found',
      message: 'Benchmark not found.',
    }
  }

  return { ok: true, benchmark }
}

leaderboardRoutes.get('/benchmarks/:slug/leaderboard', async (c) => {
  const sql = getSqlSafe(c)
  const user = await currentUser(c)
  const slug = c.req.param('slug').trim()
  const ownerParam = c.req.query('owner')?.trim() || undefined
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 50, 1, 100)
  const offset = (page - 1) * limit

  const resolved = await resolveBenchmarkForLeaderboard(sql, slug, ownerParam, user)
  if (!resolved.ok) {
    return c.json(
      { ok: false, data: null, error: { code: resolved.code, message: resolved.message } },
      resolved.status
    )
  }

  const benchmark = resolved.benchmark
  const directionSql = benchmark.metric_direction === 'asc' ? 'ASC' : 'DESC'

  const [countRow] = await sql.unsafe<{ total: number }[]>(
    `SELECT COUNT(DISTINCT COALESCE('team:' || team_id, 'user:' || user_id)) AS total
     FROM benchmark_submissions
     WHERE benchmark_id = $1 AND status = 'scored' AND score IS NOT NULL`,
    [benchmark.id]
  )

  const rows = await sql.unsafe<LeaderboardEntryRow[]>(
    `WITH ranked_user_submissions AS (
       SELECT
         s.id AS submission_id,
         s.user_id,
         s.team_id,
         s.title,
         s.score,
         s.metrics_json,
         s.sha256,
         s.created_at,
         s.evaluated_at,
         ROW_NUMBER() OVER (
           PARTITION BY COALESCE('team:' || s.team_id, 'user:' || s.user_id)
           ORDER BY s.score ${directionSql}, s.created_at ASC, s.id ASC
         ) AS user_rn
       FROM benchmark_submissions s
       WHERE s.benchmark_id = $1
         AND s.status = 'scored'
         AND s.score IS NOT NULL
     )
     SELECT
       r.submission_id,
       r.title,
       r.score,
       r.metrics_json,
       r.sha256,
       r.created_at,
       r.evaluated_at,
       u.id AS user_id,
       u.display_name,
       u.organization,
       u.avatar_url,
       t.id AS team_id,
       t.slug AS team_slug,
       t.name AS team_name
     FROM ranked_user_submissions r
     INNER JOIN local_users u ON u.id = r.user_id
     LEFT JOIN teams t ON t.id = r.team_id
     WHERE r.user_rn = 1
     ORDER BY r.score ${directionSql}, r.created_at ASC, r.submission_id ASC
     LIMIT $2 OFFSET $3`,
    [benchmark.id, limit, offset]
  )

  const items = rows.map((row, index) => ({
    rank: offset + index + 1,
    submission_id: row.submission_id,
    title: row.title,
    score: row.score,
    metrics: parseJsonObject(row.metrics_json),
    sha256: row.sha256,
    created_at: row.created_at,
    evaluated_at: row.evaluated_at,
    user: {
      id: row.user_id,
      display_name: row.display_name,
      organization: row.organization,
      avatar_url: row.avatar_url,
    },
    team: row.team_id
      ? {
          id: row.team_id,
          slug: row.team_slug,
          name: row.team_name,
        }
      : null,
  }))

  const suiteTaskRows = await sql<SuiteTaskRow[]>`
    SELECT t.id, t.slug, t.title, t.description, t.task_type, t.metric_name,
           t.metric_direction, l.sort_order
    FROM benchmark_task_links l
    INNER JOIN benchmark_tasks t ON t.id = l.task_id
    WHERE l.benchmark_id = ${benchmark.id}
    ORDER BY l.sort_order ASC, l.id ASC
  `
  const suiteTasks = suiteTaskRows.map((task) => ({
    id: task.id,
    slug: task.slug,
    title: task.title,
    description: task.description ?? '',
    task_type: task.task_type,
    metric_name: task.metric_name,
    metric_direction: task.metric_direction,
    sort_order: Number(task.sort_order),
  }))

  const scoreRows = await sql<SuiteScoreRow[]>`
    SELECT s.task_id, s.model_id, s.score, s.notes, s.created_at, s.submitted_by,
           m.slug AS model_slug, m.title AS model_title, m.framework AS model_framework,
           m.owner_id AS model_owner_id,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar_url
    FROM benchmark_model_scores s
    INNER JOIN models m ON m.id = s.model_id
    LEFT JOIN local_users u ON u.id = m.owner_id
    WHERE s.benchmark_id = ${benchmark.id}
      AND EXISTS (
        SELECT 1 FROM benchmark_task_links l
        WHERE l.benchmark_id = s.benchmark_id AND l.task_id = s.task_id
      )
  `

  type SuiteModelEntry = {
    id: number
    slug: string
    title: string
    framework: string
    owner_id: string
    owner_display_name: string | null
    owner_avatar_url: string | null
    scores: Record<
      string,
      { score: number; notes: string; created_at: string; submitted_by: string | null }
    >
  }
  const modelEntries = new Map<number, SuiteModelEntry>()
  for (const row of scoreRows) {
    let entry = modelEntries.get(row.model_id)
    if (!entry) {
      entry = {
        id: row.model_id,
        slug: row.model_slug,
        title: row.model_title,
        framework: row.model_framework,
        owner_id: row.model_owner_id,
        owner_display_name: row.owner_display_name,
        owner_avatar_url: row.owner_avatar_url,
        scores: {},
      }
      modelEntries.set(row.model_id, entry)
    }
    entry.scores[String(row.task_id)] = {
      score: Number(row.score),
      notes: row.notes ?? '',
      created_at: row.created_at,
      submitted_by: row.submitted_by ?? null,
    }
  }

  const taskRanks = new Map<number, Map<number, number>>()
  for (const task of suiteTasks) {
    const entries: Array<{ modelId: number; score: number }> = []
    for (const [modelId, entry] of modelEntries) {
      const scoreEntry = entry.scores[String(task.id)]
      if (scoreEntry) entries.push({ modelId, score: scoreEntry.score })
    }
    const ascending = task.metric_direction === 'asc'
    const rankMap = new Map<number, number>()
    for (const item of entries) {
      let betterCount = 0
      for (const other of entries) {
        if (other.score === item.score) continue
        if (ascending ? other.score < item.score : other.score > item.score) {
          betterCount += 1
        }
      }
      rankMap.set(item.modelId, betterCount + 1)
    }
    taskRanks.set(task.id, rankMap)
  }

  const suiteModels = [...modelEntries.values()].map((entry) => {
    let scoredTasks = 0
    let rankSum = 0
    let wins = 0
    for (const task of suiteTasks) {
      const rank = taskRanks.get(task.id)?.get(entry.id)
      if (rank === undefined) continue
      scoredTasks += 1
      rankSum += rank
      if (rank === 1) wins += 1
    }
    const avgRank =
      scoredTasks > 0 ? Math.round((rankSum / scoredTasks) * 100) / 100 : null
    return {
      model: {
        id: entry.id,
        slug: entry.slug,
        title: entry.title,
        framework: entry.framework,
        owner: entry.owner_id
          ? {
              id: entry.owner_id,
              display_name: entry.owner_display_name ?? entry.owner_id,
              avatar_url: entry.owner_avatar_url ?? null,
            }
          : null,
      },
      scores: entry.scores,
      scored_tasks: scoredTasks,
      avg_rank: avgRank,
      wins,
    }
  })
  suiteModels.sort((a, b) => {
    if (a.scored_tasks !== b.scored_tasks) return b.scored_tasks - a.scored_tasks
    if (a.avg_rank === null && b.avg_rank !== null) return 1
    if (a.avg_rank !== null && b.avg_rank === null) return -1
    if (a.avg_rank !== null && b.avg_rank !== null && a.avg_rank !== b.avg_rank) {
      return a.avg_rank - b.avg_rank
    }
    if (a.wins !== b.wins) return b.wins - a.wins
    return a.model.title.localeCompare(b.model.title)
  })
  const rankedSuiteModels = suiteModels.map((entry, index) => ({
    rank: index + 1,
    ...entry,
  }))

  return c.json({
    ok: true,
    data: {
      benchmark: {
        id: benchmark.id,
        slug: benchmark.slug,
        title: benchmark.title,
        metric_name: benchmark.metric_name,
        metric_direction: benchmark.metric_direction,
        status: benchmark.status,
      },
      items,
      page,
      limit,
      total: Number(countRow?.total ?? 0),
      suite: {
        tasks: suiteTasks,
        models: rankedSuiteModels,
        total_models: rankedSuiteModels.length,
      },
    },
    error: null,
  })
})

leaderboardRoutes.get('/leaderboards/researchers', async (c) => {
  const sql = getSqlSafe(c)
  const page = intParam(c.req.query('page'), 1, 1, 100_000)
  const limit = intParam(c.req.query('limit'), 50, 1, 100)
  const offset = (page - 1) * limit

  const [countRow] = await sql.unsafe<{ total: number }[]>(
    `WITH dataset_stats AS (
       SELECT owner_id AS user_id, COUNT(*) AS dataset_count
       FROM datasets
       WHERE visibility = 'public' AND moderation_status = 'approved'
       GROUP BY owner_id
     ),
     bench_users AS (
       SELECT DISTINCT s.user_id
       FROM benchmark_submissions s
       INNER JOIN benchmarks b ON b.id = s.benchmark_id
       WHERE b.status <> 'draft' AND s.status = 'scored' AND s.score IS NOT NULL
     )
     SELECT COUNT(*) AS total
     FROM (
       SELECT user_id FROM dataset_stats
       UNION
       SELECT user_id FROM bench_users
     )`
  )

  const rows = await sql.unsafe<ResearcherRankRow[]>(
    `WITH user_best AS (
       SELECT
         s.benchmark_id,
         s.user_id,
         s.score,
         s.created_at,
         s.id AS submission_id,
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
     benchmark_placements AS (
       SELECT
         benchmark_id,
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
     ),
     bench_stats AS (
       SELECT
         user_id,
         COUNT(*) AS benchmark_count,
         SUM(CASE WHEN placement = 1 THEN 1 ELSE 0 END) AS first_place_count,
         SUM(CASE WHEN placement <= 3 THEN 1 ELSE 0 END) AS top_3_count,
         SUM(
           CASE
             WHEN placement = 1 THEN 100
             WHEN placement = 2 THEN 60
             WHEN placement = 3 THEN 35
             ELSE MAX(5, 25 - (placement - 1) * 2)
           END
         ) AS benchmark_points
       FROM benchmark_placements
       GROUP BY user_id
     ),
     dataset_stats AS (
       SELECT
         owner_id AS user_id,
         COUNT(*) AS dataset_count,
         COALESCE(SUM(download_count), 0) AS total_downloads
       FROM datasets
       WHERE visibility = 'public' AND moderation_status = 'approved'
       GROUP BY owner_id
     ),
     active_users AS (
       SELECT user_id FROM dataset_stats
       UNION
       SELECT user_id FROM bench_stats
     )
     SELECT
       u.id AS user_id,
       u.display_name,
       u.organization,
       u.avatar_url,
       COALESCE(ds.dataset_count, 0) AS dataset_count,
       COALESCE(ds.total_downloads, 0) AS total_downloads,
       COALESCE(bs.benchmark_count, 0) AS benchmark_count,
       COALESCE(bs.first_place_count, 0) AS first_place_count,
       COALESCE(bs.top_3_count, 0) AS top_3_count,
       (COALESCE(bs.benchmark_points, 0) + COALESCE(ds.dataset_count, 0) * 10) AS points
     FROM active_users a
     INNER JOIN local_users u ON u.id = a.user_id
     LEFT JOIN dataset_stats ds ON ds.user_id = u.id
     LEFT JOIN bench_stats bs ON bs.user_id = u.id
     ORDER BY
       points DESC,
       first_place_count DESC,
       top_3_count DESC,
       dataset_count DESC,
       total_downloads DESC,
       u.id ASC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  )

  const items = rows.map((row, index) => ({
    rank: offset + index + 1,
    user: {
      id: row.user_id,
      display_name: row.display_name,
      organization: row.organization,
      avatar_url: row.avatar_url,
    },
    dataset_count: Number(row.dataset_count),
    total_downloads: Number(row.total_downloads),
    benchmark_count: Number(row.benchmark_count),
    first_place_count: Number(row.first_place_count),
    top_3_count: Number(row.top_3_count),
    points: Number(row.points),
  }))

  return c.json({
    ok: true,
    data: {
      items,
      page,
      limit,
      total: Number(countRow?.total ?? 0),
    },
    error: null,
  })
})

import { getSql } from '../db/client'

function getSqlSafe(c: Parameters<typeof getSql>[0]): SqlClient {
  return getSql(c)
}
