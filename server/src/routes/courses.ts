import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv, type SqlClient } from '../db/client'
import { currentUser, requireAdmin, requireCookieAuth } from '../lib/auth'
import { fail, nowIso, ok } from '../lib/http'
import { enforceRateLimit } from '../lib/rateLimit'
import { getBenchmarkRef, getDatasetRef, getNotebookRef, type RefViewer } from '../lib/refs'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'
import { normalizeVideo, VideoValidationError } from '../lib/video'

export const courseRoutes = new Hono<AppEnv>()

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string')
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch {
      return []
    }
  }
  return []
}

function parseIndexArray(raw: unknown): number[] {
  let values: unknown[] = []
  if (Array.isArray(raw)) {
    values = raw
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) values = parsed
    } catch {
      values = []
    }
  }
  const unique = new Set<number>()
  for (const item of values) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0) {
      unique.add(item)
    }
  }
  return Array.from(unique).sort((a, b) => a - b)
}

function formatPublicQuizQuestion(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    lesson_id: Number(row.lesson_id),
    sort_order: Number(row.sort_order),
    prompt_md: String(row.prompt_md),
    kind: row.kind === 'multi' ? ('multi' as const) : ('single' as const),
    options: parseStringArray(row.options_json),
  }
}

function formatAdminQuizQuestion(row: Record<string, unknown>) {
  return {
    ...formatPublicQuizQuestion(row),
    correct_indices: parseIndexArray(row.correct_json),
    explanation_md: row.explanation_md != null ? String(row.explanation_md) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function validateQuizAnswersConfig(
  kind: 'single' | 'multi',
  optionsLength: number,
  rawIndices: number[]
): { ok: true; indices: number[] } | { ok: false; message: string } {
  const indices = Array.from(new Set(rawIndices)).sort((a, b) => a - b)
  if (indices.length === 0) {
    return { ok: false, message: 'At least one correct option index is required.' }
  }
  if (indices.some((idx) => !Number.isInteger(idx) || idx < 0 || idx >= optionsLength)) {
    return { ok: false, message: `Correct option indices must be between 0 and ${optionsLength - 1}.` }
  }
  if (kind === 'single' && indices.length !== 1) {
    return { ok: false, message: 'Single-choice questions must have exactly one correct option index.' }
  }
  return { ok: true, indices }
}

function toOptionalId(value: unknown): number | null {
  const num = typeof value === 'number' ? value : value != null ? Number(value) : NaN
  return Number.isInteger(num) && num > 0 ? num : null
}

async function formatLessonWithRefs(
  sql: SqlClient,
  lesson: Record<string, unknown>,
  viewer: RefViewer
): Promise<Record<string, unknown>> {
  const [dataset, benchmark, notebook] = await Promise.all([
    getDatasetRef(sql, toOptionalId(lesson.dataset_id), viewer),
    getBenchmarkRef(sql, toOptionalId(lesson.benchmark_id), viewer),
    getNotebookRef(sql, toOptionalId(lesson.notebook_id), viewer),
  ])
  return {
    ...lesson,
    dataset,
    benchmark,
    notebook,
  }
}

function formatCourse(
  row: Record<string, unknown>,
  progress?: { completed: number; total: number }
): Record<string, unknown> {
  const formatted: Record<string, unknown> = {
    ...row,
    learning_outcomes: parseStringArray(row.learning_outcomes),
    prerequisites: parseStringArray(row.prerequisites),
    estimated_hours:
      typeof row.estimated_hours === 'number'
        ? row.estimated_hours
        : row.estimated_hours != null
          ? Number(row.estimated_hours)
          : null,
  }
  if (progress) {
    formatted.progress = progress
  }
  return formatted
}

function resolveVideoFields(
  videoUrl: string | null | undefined,
  fallback?: { provider: string | null; id: string | null }
): { video_provider: string | null; video_id: string | null } {
  if (videoUrl === undefined) {
    return {
      video_provider: fallback?.provider ?? null,
      video_id: fallback?.id ?? null,
    }
  }
  if (videoUrl === null || videoUrl === '') {
    return { video_provider: null, video_id: null }
  }
  const normalized = normalizeVideo(videoUrl)
  return { video_provider: normalized.provider, video_id: normalized.id }
}

const lessonInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  content_md: z.string().min(1).max(100_000),
  sort_order: z.number().int().positive().default(1),
  dataset_id: z.number().int().positive().optional().nullable(),
  benchmark_id: z.number().int().positive().optional().nullable(),
  notebook_id: z.number().int().positive().optional().nullable(),
  video_url: z.string().trim().max(500).optional().nullable(),
  duration_minutes: z.number().int().min(1).max(600).optional().nullable(),
})

const createCourseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  summary: z.string().trim().max(500).optional().nullable(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  status: z.enum(['published', 'draft']).default('published'),
  learning_outcomes: z.array(z.string().trim().min(1).max(200)).max(12).optional().nullable(),
  prerequisites: z.array(z.string().trim().min(1).max(200)).max(10).optional().nullable(),
  estimated_hours: z.number().min(0.25).max(200).optional().nullable(),
  lessons: z.array(lessonInputSchema).default([]),
})

const updateCourseSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    summary: z.string().trim().max(500).optional().nullable(),
    level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    status: z.enum(['published', 'draft']).optional(),
    learning_outcomes: z.array(z.string().trim().min(1).max(200)).max(12).optional().nullable(),
    prerequisites: z.array(z.string().trim().min(1).max(200)).max(10).optional().nullable(),
    estimated_hours: z.number().min(0.25).max(200).optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  })

const updateLessonSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    content_md: z.string().min(1).max(100_000).optional(),
    sort_order: z.number().int().positive().optional(),
    dataset_id: z.number().int().positive().optional().nullable(),
    benchmark_id: z.number().int().positive().optional().nullable(),
    notebook_id: z.number().int().positive().optional().nullable(),
    video_url: z.string().trim().max(500).optional().nullable(),
    duration_minutes: z.number().int().min(1).max(600).optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  })

const quizSubmitSchema = z.object({
  answers: z.record(z.string(), z.array(z.number().int().min(0).max(5)).max(6)),
})

const createQuizQuestionSchema = z.object({
  prompt_md: z.string().trim().min(1).max(10_000),
  kind: z.enum(['single', 'multi']).default('single'),
  options: z.array(z.string().trim().min(1).max(1000)).min(2).max(6),
  correct_indices: z.array(z.number().int().min(0).max(5)).min(1).max(6),
  explanation_md: z.string().trim().max(10_000).optional().nullable(),
  sort_order: z.number().int().positive().optional(),
})

const updateQuizQuestionSchema = z
  .object({
    prompt_md: z.string().trim().min(1).max(10_000).optional(),
    kind: z.enum(['single', 'multi']).optional(),
    options: z.array(z.string().trim().min(1).max(1000)).min(2).max(6).optional(),
    correct_indices: z.array(z.number().int().min(0).max(5)).min(1).max(6).optional(),
    explanation_md: z.string().trim().max(10_000).optional().nullable(),
    sort_order: z.number().int().positive().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  })

courseRoutes.get('/courses', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const isAdmin = user?.role === 'admin'

  const qRaw = c.req.query('q')?.trim().toLowerCase() ?? ''
  const like = qRaw ? `%${qRaw.replace(/[\\%_]/g, '\\$&')}%` : ''
  const limitRaw = Number(c.req.query('limit'))
  const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 200) : 200

  const items = await sql<Record<string, unknown>[]>`
    SELECT c.*, u.display_name AS owner_name,
      (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count
    FROM courses c INNER JOIN local_users u ON u.id = c.owner_id
    WHERE (${isAdmin ? 1 : 0} = 1 OR c.status = 'published')
      AND (${like} = '' OR LOWER(c.title) LIKE ${like} ESCAPE '\\' OR LOWER(COALESCE(c.summary, '')) LIKE ${like} ESCAPE '\\')
    ORDER BY c.created_at DESC, c.id DESC
    LIMIT ${limit}
  `

  const progressMap = new Map<number, number>()
  if (user) {
    const progressRows = await sql<{ course_id: number; completed: number }[]>`
      SELECT course_id, COUNT(*) AS completed
      FROM course_progress
      WHERE user_id = ${user.id}
      GROUP BY course_id
    `
    for (const row of progressRows) {
      progressMap.set(Number(row.course_id), Number(row.completed))
    }
  }

  const formattedItems = items.map((item) =>
    formatCourse(item, {
      completed: progressMap.get(Number(item.id)) ?? 0,
      total: Number(item.lesson_count ?? 0),
    })
  )

  return ok(c, { items: formattedItems })
})

courseRoutes.get('/courses/:slug', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const slug = c.req.param('slug').trim()

  const [course] = await sql<Record<string, unknown>[]>`
    SELECT c.*, u.display_name AS owner_name
    FROM courses c INNER JOIN local_users u ON u.id = c.owner_id
    WHERE c.slug = ${slug} LIMIT 1
  `
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')
  if (course.status !== 'published' && (!user || (user.role !== 'admin' && user.id !== course.owner_id))) {
    return fail(c, 404, 'course_not_found', 'Course not found.')
  }

  const lessons = await sql<Record<string, unknown>[]>`
    SELECT * FROM course_lessons WHERE course_id = ${course.id} ORDER BY sort_order ASC, id ASC
  `

  const publicQuizRows = await sql<Record<string, unknown>[]>`
    SELECT q.id, q.lesson_id, q.sort_order, q.prompt_md, q.kind, q.options_json
    FROM lesson_quiz_questions q
    INNER JOIN course_lessons l ON l.id = q.lesson_id
    WHERE l.course_id = ${course.id}
    ORDER BY q.sort_order ASC, q.id ASC
  `
  const quizMap = new Map<number, ReturnType<typeof formatPublicQuizQuestion>[]>()
  for (const row of publicQuizRows) {
    const q = formatPublicQuizQuestion(row)
    const list = quizMap.get(q.lesson_id) ?? []
    list.push(q)
    quizMap.set(q.lesson_id, list)
  }

  let completedLessonIds: number[] = []
  if (user) {
    const prog = await sql<{ lesson_id: number }[]>`
      SELECT lesson_id FROM course_progress WHERE user_id = ${user.id} AND course_id = ${course.id}
    `
    completedLessonIds = prog.map((p) => Number(p.lesson_id))
  }

  const completedSet = new Set(completedLessonIds)
  const lessonsWithProgress = await Promise.all(
    lessons.map(async (lesson) => {
      const lessonQuizzes = quizMap.get(Number(lesson.id)) ?? []
      const formatted = await formatLessonWithRefs(sql, lesson, user)
      return {
        ...formatted,
        completed: completedSet.has(Number(lesson.id)),
        quiz_count: lessonQuizzes.length,
        quiz_questions: lessonQuizzes,
      }
    })
  )
  const progress = {
    completed: lessonsWithProgress.filter((lesson) => lesson.completed).length,
    total: lessonsWithProgress.length,
  }

  return ok(c, {
    course: formatCourse(course, progress),
    lessons: lessonsWithProgress,
    completed_lesson_ids: completedLessonIds,
  })
})

courseRoutes.post('/courses', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const body = await c.req.json().catch(() => null)
  const parsed = createCourseSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'course_invalid', 'Invalid course payload.', parsed.error.flatten())

  const resolvedLessons: Array<{
    data: z.infer<typeof lessonInputSchema>
    video_provider: string | null
    video_id: string | null
  }> = []
  try {
    for (const l of parsed.data.lessons) {
      const video = resolveVideoFields(l.video_url)
      resolvedLessons.push({ data: l, ...video })
    }
  } catch (err) {
    if (err instanceof VideoValidationError) {
      return fail(c, 400, err.code, err.message)
    }
    throw err
  }

  const sql = getSql(c)
  let slug = parsed.data.slug
  if (slug) {
    const [dup] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
    if (dup) return fail(c, 409, 'course_slug_taken', 'A course with this slug already exists.')
  } else {
    slug = await allocateSuffixedSlug(slugify(parsed.data.title, 'course'), async (candidate) => {
      const [found] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${candidate} LIMIT 1`
      return Boolean(found)
    })
  }

  const now = nowIso()
  const learningOutcomesJson = parsed.data.learning_outcomes ? JSON.stringify(parsed.data.learning_outcomes) : null
  const prerequisitesJson = parsed.data.prerequisites ? JSON.stringify(parsed.data.prerequisites) : null
  const [course] = await sql<Record<string, unknown>[]>`
    INSERT INTO courses (slug, owner_id, title, summary, level, status, learning_outcomes, prerequisites, estimated_hours, created_at, updated_at)
    VALUES (
      ${slug},
      ${admin.id},
      ${parsed.data.title},
      ${parsed.data.summary ?? null},
      ${parsed.data.level},
      ${parsed.data.status},
      ${learningOutcomesJson},
      ${prerequisitesJson},
      ${parsed.data.estimated_hours ?? null},
      ${now},
      ${now}
    )
    RETURNING *
  `
  if (!course) return fail(c, 500, 'course_create_failed', 'Failed to create course.')

  const lessons = []
  for (let i = 0; i < resolvedLessons.length; i++) {
    const { data: l, video_provider, video_id } = resolvedLessons[i]!
    const lessonSlug = l.slug ?? `${slugify(l.title, 'lesson')}-${i + 1}`
    const [inserted] = await sql<Record<string, unknown>[]>`
      INSERT INTO course_lessons (course_id, slug, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, video_provider, video_id, duration_minutes, created_at, updated_at)
      VALUES (
        ${course.id},
        ${lessonSlug},
        ${l.title},
        ${l.content_md},
        ${l.sort_order},
        ${l.dataset_id ?? null},
        ${l.benchmark_id ?? null},
        ${l.notebook_id ?? null},
        ${video_provider},
        ${video_id},
        ${l.duration_minutes ?? null},
        ${now},
        ${now}
      )
      RETURNING *
    `
    if (inserted) lessons.push(await formatLessonWithRefs(sql, inserted, admin))
  }

  return c.json({ ok: true, data: { course: formatCourse(course), lessons }, error: null }, 201)
})

courseRoutes.patch('/courses/:slug', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const body = await c.req.json().catch(() => null)
  const parsed = updateCourseSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'course_invalid', 'Invalid course payload.', parsed.error.flatten())

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [existing] = await sql<{
    id: number
    title: string
    summary: string | null
    level: string
    status: string
    learning_outcomes: string | null
    prerequisites: string | null
    estimated_hours: number | null
  }[]>`SELECT id, title, summary, level, status, learning_outcomes, prerequisites, estimated_hours FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!existing) return fail(c, 404, 'course_not_found', 'Course not found.')

  const learningOutcomesJson =
    parsed.data.learning_outcomes === undefined
      ? existing.learning_outcomes
      : parsed.data.learning_outcomes === null
        ? null
        : JSON.stringify(parsed.data.learning_outcomes)
  const prerequisitesJson =
    parsed.data.prerequisites === undefined
      ? existing.prerequisites
      : parsed.data.prerequisites === null
        ? null
        : JSON.stringify(parsed.data.prerequisites)

  const now = nowIso()
  const [course] = await sql<Record<string, unknown>[]>`
    UPDATE courses
    SET title = ${parsed.data.title ?? existing.title},
        summary = ${parsed.data.summary !== undefined ? parsed.data.summary : existing.summary},
        level = ${parsed.data.level ?? existing.level},
        status = ${parsed.data.status ?? existing.status},
        learning_outcomes = ${learningOutcomesJson},
        prerequisites = ${prerequisitesJson},
        estimated_hours = ${parsed.data.estimated_hours !== undefined ? parsed.data.estimated_hours : existing.estimated_hours},
        updated_at = ${now}
    WHERE id = ${existing.id}
    RETURNING *
  `
  return ok(c, { course: course ? formatCourse(course) : course })
})

courseRoutes.delete('/courses/:slug', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number; slug: string }[]>`
    SELECT id, slug FROM courses WHERE slug = ${slug} LIMIT 1
  `
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  await sql`
    DELETE FROM lesson_quiz_attempts
    WHERE lesson_id IN (SELECT id FROM course_lessons WHERE course_id = ${course.id})
  `
  await sql`
    DELETE FROM lesson_quiz_questions
    WHERE lesson_id IN (SELECT id FROM course_lessons WHERE course_id = ${course.id})
  `
  await sql`DELETE FROM course_progress WHERE course_id = ${course.id}`
  await sql`DELETE FROM course_lessons WHERE course_id = ${course.id}`
  await sql`DELETE FROM courses WHERE id = ${course.id}`

  return ok(c, { deleted: true, slug: course.slug })
})

courseRoutes.post('/courses/:slug/lessons', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const body = await c.req.json().catch(() => null)
  const parsed = lessonInputSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'lesson_invalid', 'Invalid lesson payload.', parsed.error.flatten())

  let videoFields: { video_provider: string | null; video_id: string | null }
  try {
    videoFields = resolveVideoFields(parsed.data.video_url)
  } catch (err) {
    if (err instanceof VideoValidationError) {
      return fail(c, 400, err.code, err.message)
    }
    throw err
  }

  let lessonSlug = parsed.data.slug
  if (lessonSlug) {
    const [dup] = await sql<{ id: number }[]>`
      SELECT id FROM course_lessons WHERE course_id = ${course.id} AND slug = ${lessonSlug} LIMIT 1
    `
    if (dup) return fail(c, 409, 'lesson_slug_taken', 'A lesson with this slug already exists in this course.')
  } else {
    lessonSlug = await allocateSuffixedSlug(slugify(parsed.data.title, 'lesson'), async (candidate) => {
      const [found] = await sql<{ id: number }[]>`
        SELECT id FROM course_lessons WHERE course_id = ${course.id} AND slug = ${candidate} LIMIT 1
      `
      return Boolean(found)
    })
  }

  const now = nowIso()
  const [lesson] = await sql<Record<string, unknown>[]>`
    INSERT INTO course_lessons (course_id, slug, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, video_provider, video_id, duration_minutes, created_at, updated_at)
    VALUES (
      ${course.id},
      ${lessonSlug},
      ${parsed.data.title},
      ${parsed.data.content_md},
      ${parsed.data.sort_order},
      ${parsed.data.dataset_id ?? null},
      ${parsed.data.benchmark_id ?? null},
      ${parsed.data.notebook_id ?? null},
      ${videoFields.video_provider},
      ${videoFields.video_id},
      ${parsed.data.duration_minutes ?? null},
      ${now},
      ${now}
    )
    RETURNING *
  `
  if (!lesson) return fail(c, 500, 'lesson_create_failed', 'Failed to create lesson.')

  return c.json({ ok: true, data: { lesson: await formatLessonWithRefs(sql, lesson, admin) }, error: null }, 201)
})

courseRoutes.patch('/courses/:slug/lessons/:lessonId', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = updateLessonSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'lesson_invalid', 'Invalid lesson payload.', parsed.error.flatten())

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [existing] = await sql<{
    id: number
    title: string
    content_md: string
    sort_order: number
    dataset_id: number | null
    benchmark_id: number | null
    notebook_id: number | null
    video_provider: string | null
    video_id: string | null
    duration_minutes: number | null
  }[]>`
    SELECT id, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, video_provider, video_id, duration_minutes
    FROM course_lessons
    WHERE id = ${lessonId} AND course_id = ${course.id}
    LIMIT 1
  `
  if (!existing) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  let videoFields: { video_provider: string | null; video_id: string | null }
  try {
    videoFields = resolveVideoFields(parsed.data.video_url, {
      provider: existing.video_provider,
      id: existing.video_id,
    })
  } catch (err) {
    if (err instanceof VideoValidationError) {
      return fail(c, 400, err.code, err.message)
    }
    throw err
  }

  const now = nowIso()
  const [lesson] = await sql<Record<string, unknown>[]>`
    UPDATE course_lessons
    SET title = ${parsed.data.title ?? existing.title},
        content_md = ${parsed.data.content_md ?? existing.content_md},
        sort_order = ${parsed.data.sort_order ?? existing.sort_order},
        dataset_id = ${parsed.data.dataset_id !== undefined ? parsed.data.dataset_id : existing.dataset_id},
        benchmark_id = ${parsed.data.benchmark_id !== undefined ? parsed.data.benchmark_id : existing.benchmark_id},
        notebook_id = ${parsed.data.notebook_id !== undefined ? parsed.data.notebook_id : existing.notebook_id},
        video_provider = ${videoFields.video_provider},
        video_id = ${videoFields.video_id},
        duration_minutes = ${parsed.data.duration_minutes !== undefined ? parsed.data.duration_minutes : existing.duration_minutes},
        updated_at = ${now}
    WHERE id = ${existing.id} AND course_id = ${course.id}
    RETURNING *
  `
  return ok(c, { lesson: lesson ? await formatLessonWithRefs(sql, lesson, admin) : lesson })
})

courseRoutes.delete('/courses/:slug/lessons/:lessonId', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  await sql`DELETE FROM lesson_quiz_attempts WHERE lesson_id = ${lesson.id}`
  await sql`DELETE FROM lesson_quiz_questions WHERE lesson_id = ${lesson.id}`
  await sql`DELETE FROM course_progress WHERE lesson_id = ${lesson.id} AND course_id = ${course.id}`
  await sql`DELETE FROM course_lessons WHERE id = ${lesson.id} AND course_id = ${course.id}`

  return ok(c, { deleted: true, lesson_id: lesson.id })
})

courseRoutes.post('/courses/:slug/lessons/:lessonId/complete', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const limited = await enforceRateLimit(c, `course-complete:${user.id}`, 60, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number; status: string }[]>`
    SELECT id, status FROM courses WHERE slug = ${slug} LIMIT 1
  `
  if (!course || course.status !== 'published') return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const [quizQ] = await sql<{ cnt: number }[]>`
    SELECT COUNT(*) AS cnt FROM lesson_quiz_questions WHERE lesson_id = ${lesson.id}
  `
  if (Number(quizQ?.cnt ?? 0) > 0) {
    const [pass] = await sql<{ one: number }[]>`
      SELECT 1 AS one FROM lesson_quiz_attempts
      WHERE user_id = ${user.id} AND lesson_id = ${lesson.id} AND total > 0 AND score = total
      LIMIT 1
    `
    if (!pass) return fail(c, 400, 'quiz_required', 'Pass the lesson quiz before completing this lesson.')
  }

  const now = nowIso()
  await sql`
    INSERT INTO course_progress (user_id, course_id, lesson_id, completed_at)
    VALUES (${user.id}, ${course.id}, ${lesson.id}, ${now})
    ON CONFLICT(user_id, lesson_id) DO NOTHING
  `
  return ok(c, { course_id: course.id, lesson_id: lesson.id, completed_at: now })
})

courseRoutes.post('/courses/:slug/lessons/:lessonId/quiz', async (c) => {
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user

  const limited = await enforceRateLimit(c, `course-quiz:${user.id}`, 60, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = quizSubmitSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'quiz_invalid', 'Invalid quiz submission payload.', parsed.error.flatten())
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number; status: string; owner_id: string }[]>`
    SELECT id, status, owner_id FROM courses WHERE slug = ${slug} LIMIT 1
  `
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')
  if (course.status !== 'published' && user.role !== 'admin' && user.id !== course.owner_id) {
    return fail(c, 404, 'course_not_found', 'Course not found.')
  }

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const questions = await sql<{
    id: number
    kind: string
    options_json: string
    correct_json: string
    explanation_md: string | null
  }[]>`
    SELECT id, kind, options_json, correct_json, explanation_md
    FROM lesson_quiz_questions
    WHERE lesson_id = ${lesson.id}
    ORDER BY sort_order ASC, id ASC
  `

  let score = 0
  const results = questions.map((q) => {
    const rawSelected = parsed.data.answers[String(q.id)] ?? []
    const selected = Array.from(new Set(rawSelected)).sort((a, b) => a - b)
    const correctIndices = parseIndexArray(q.correct_json)
    const isCorrect =
      q.kind === 'single'
        ? selected.length === 1 && correctIndices.length === 1 && selected[0] === correctIndices[0]
        : selected.length === correctIndices.length && selected.every((val, idx) => val === correctIndices[idx])

    if (isCorrect) score += 1
    return {
      question_id: Number(q.id),
      correct: isCorrect,
      selected,
      correct_indices: correctIndices,
      explanation_md: q.explanation_md ?? null,
    }
  })

  const total = questions.length
  const passed = total > 0 && score === total
  const now = nowIso()

  await sql`
    INSERT INTO lesson_quiz_attempts (user_id, lesson_id, answers_json, score, total, created_at)
    VALUES (${user.id}, ${lesson.id}, ${JSON.stringify(parsed.data.answers)}, ${score}, ${total}, ${now})
  `

  if (passed) {
    await sql`
      INSERT INTO course_progress (user_id, course_id, lesson_id, completed_at)
      VALUES (${user.id}, ${course.id}, ${lesson.id}, ${now})
      ON CONFLICT(user_id, lesson_id) DO NOTHING
    `
  }

  const [lessonCountRow] = await sql<{ cnt: number }[]>`
    SELECT COUNT(*) AS cnt FROM course_lessons WHERE course_id = ${course.id}
  `
  const progressRows = await sql<{ lesson_id: number }[]>`
    SELECT lesson_id FROM course_progress WHERE user_id = ${user.id} AND course_id = ${course.id}
  `
  const completedSet = new Set(progressRows.map((row) => Number(row.lesson_id)))
  const completed = completedSet.has(Number(lesson.id))
  const progress = {
    completed: completedSet.size,
    total: Number(lessonCountRow?.cnt ?? 0),
  }

  return ok(c, { score, total, passed, results, completed, progress })
})

courseRoutes.get('/courses/:slug/lessons/:lessonId/quiz/admin', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const rows = await sql<Record<string, unknown>[]>`
    SELECT * FROM lesson_quiz_questions
    WHERE lesson_id = ${lesson.id}
    ORDER BY sort_order ASC, id ASC
  `
  return ok(c, { questions: rows.map(formatAdminQuizQuestion) })
})

courseRoutes.post('/courses/:slug/lessons/:lessonId/quiz/questions', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createQuizQuestionSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'quiz_question_invalid', 'Invalid quiz question payload.', parsed.error.flatten())
  }

  const validation = validateQuizAnswersConfig(parsed.data.kind, parsed.data.options.length, parsed.data.correct_indices)
  if (!validation.ok) {
    return fail(c, 422, 'quiz_question_invalid', validation.message)
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const [countRow] = await sql<{ cnt: number; max_sort: number | null }[]>`
    SELECT COUNT(*) AS cnt, MAX(sort_order) AS max_sort
    FROM lesson_quiz_questions
    WHERE lesson_id = ${lesson.id}
  `
  if (Number(countRow?.cnt ?? 0) >= 10) {
    return fail(c, 422, 'quiz_question_limit', 'A lesson can have at most 10 quiz questions.')
  }

  const sortOrder = parsed.data.sort_order ?? Number(countRow?.max_sort ?? 0) + 1
  const now = nowIso()
  const [question] = await sql<Record<string, unknown>[]>`
    INSERT INTO lesson_quiz_questions (lesson_id, sort_order, prompt_md, kind, options_json, correct_json, explanation_md, created_at, updated_at)
    VALUES (
      ${lesson.id},
      ${sortOrder},
      ${parsed.data.prompt_md},
      ${parsed.data.kind},
      ${JSON.stringify(parsed.data.options)},
      ${JSON.stringify(validation.indices)},
      ${parsed.data.explanation_md ?? null},
      ${now},
      ${now}
    )
    RETURNING *
  `
  if (!question) return fail(c, 500, 'quiz_question_create_failed', 'Failed to create quiz question.')

  return c.json({ ok: true, data: { question: formatAdminQuizQuestion(question) }, error: null }, 201)
})

courseRoutes.patch('/courses/:slug/lessons/:lessonId/quiz/questions/:questionId', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  const questionId = Number(c.req.param('questionId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }
  if (!Number.isInteger(questionId) || questionId <= 0) {
    return fail(c, 404, 'quiz_question_not_found', 'Quiz question not found.')
  }

  const body = await c.req.json().catch(() => null)
  const parsed = updateQuizQuestionSchema.safeParse(body)
  if (!parsed.success) {
    return fail(c, 422, 'quiz_question_invalid', 'Invalid quiz question payload.', parsed.error.flatten())
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const [existing] = await sql<{
    id: number
    sort_order: number
    prompt_md: string
    kind: string
    options_json: string
    correct_json: string
    explanation_md: string | null
  }[]>`
    SELECT id, sort_order, prompt_md, kind, options_json, correct_json, explanation_md
    FROM lesson_quiz_questions
    WHERE id = ${questionId} AND lesson_id = ${lesson.id}
    LIMIT 1
  `
  if (!existing) return fail(c, 404, 'quiz_question_not_found', 'Quiz question not found.')

  const nextKind = (parsed.data.kind ?? existing.kind) === 'multi' ? ('multi' as const) : ('single' as const)
  const nextOptions = parsed.data.options ?? parseStringArray(existing.options_json)
  const nextIndices = parsed.data.correct_indices ?? parseIndexArray(existing.correct_json)

  const validation = validateQuizAnswersConfig(nextKind, nextOptions.length, nextIndices)
  if (!validation.ok) {
    return fail(c, 422, 'quiz_question_invalid', validation.message)
  }

  const now = nowIso()
  const [question] = await sql<Record<string, unknown>[]>`
    UPDATE lesson_quiz_questions
    SET sort_order = ${parsed.data.sort_order ?? existing.sort_order},
        prompt_md = ${parsed.data.prompt_md ?? existing.prompt_md},
        kind = ${nextKind},
        options_json = ${JSON.stringify(nextOptions)},
        correct_json = ${JSON.stringify(validation.indices)},
        explanation_md = ${parsed.data.explanation_md !== undefined ? parsed.data.explanation_md : existing.explanation_md},
        updated_at = ${now}
    WHERE id = ${existing.id} AND lesson_id = ${lesson.id}
    RETURNING *
  `
  return ok(c, { question: question ? formatAdminQuizQuestion(question) : question })
})

courseRoutes.delete('/courses/:slug/lessons/:lessonId/quiz/questions/:questionId', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const limited = await enforceRateLimit(c, `course-admin-write:${admin.id}`, 30, 60_000)
  if (limited) return limited

  const lessonId = Number(c.req.param('lessonId'))
  const questionId = Number(c.req.param('questionId'))
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    return fail(c, 404, 'lesson_not_found', 'Lesson not found.')
  }
  if (!Number.isInteger(questionId) || questionId <= 0) {
    return fail(c, 404, 'quiz_question_not_found', 'Quiz question not found.')
  }

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const [course] = await sql<{ id: number }[]>`SELECT id FROM courses WHERE slug = ${slug} LIMIT 1`
  if (!course) return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const [existing] = await sql<{ id: number }[]>`
    SELECT id FROM lesson_quiz_questions WHERE id = ${questionId} AND lesson_id = ${lesson.id} LIMIT 1
  `
  if (!existing) return fail(c, 404, 'quiz_question_not_found', 'Quiz question not found.')

  await sql`DELETE FROM lesson_quiz_questions WHERE id = ${existing.id} AND lesson_id = ${lesson.id}`
  return ok(c, { deleted: true, question_id: existing.id })
})
