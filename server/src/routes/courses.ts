import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { currentUser, requireAdmin, requireUser } from '../lib/auth'
import { fail, nowIso, ok } from '../lib/http'
import { allocateSuffixedSlug, slugify, slugSchema } from '../lib/slug'

export const courseRoutes = new Hono<AppEnv>()

const lessonInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  content_md: z.string().min(1).max(100_000),
  sort_order: z.number().int().positive().default(1),
  dataset_id: z.number().int().positive().optional().nullable(),
  benchmark_id: z.number().int().positive().optional().nullable(),
  notebook_id: z.number().int().positive().optional().nullable(),
})

const createCourseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  summary: z.string().trim().max(500).optional().nullable(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  status: z.enum(['published', 'draft']).default('published'),
  lessons: z.array(lessonInputSchema).default([]),
})

courseRoutes.get('/courses', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  const isAdmin = user?.role === 'admin'

  const items = isAdmin
    ? await sql<Record<string, unknown>[]>`
        SELECT c.*, u.display_name AS owner_name,
          (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count
        FROM courses c INNER JOIN local_users u ON u.id = c.owner_id
        ORDER BY c.created_at DESC, c.id DESC
      `
    : await sql<Record<string, unknown>[]>`
        SELECT c.*, u.display_name AS owner_name,
          (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count
        FROM courses c INNER JOIN local_users u ON u.id = c.owner_id
        WHERE c.status = 'published'
        ORDER BY c.created_at DESC, c.id DESC
      `

  return ok(c, { items })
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

  let completedLessonIds: number[] = []
  if (user) {
    const prog = await sql<{ lesson_id: number }[]>`
      SELECT lesson_id FROM course_progress WHERE user_id = ${user.id} AND course_id = ${course.id}
    `
    completedLessonIds = prog.map((p) => p.lesson_id)
  }

  return ok(c, { course, lessons, completed_lesson_ids: completedLessonIds })
})

courseRoutes.post('/courses', async (c) => {
  const admin = await requireAdmin(c)
  if (admin instanceof Response) return admin

  const body = await c.req.json().catch(() => null)
  const parsed = createCourseSchema.safeParse(body)
  if (!parsed.success) return fail(c, 422, 'course_invalid', 'Invalid course payload.', parsed.error.flatten())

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
  const [course] = await sql<{ id: number; slug: string }[]>`
    INSERT INTO courses (slug, owner_id, title, summary, level, status, created_at, updated_at)
    VALUES (${slug}, ${admin.id}, ${parsed.data.title}, ${parsed.data.summary ?? null}, ${parsed.data.level}, ${parsed.data.status}, ${now}, ${now})
    RETURNING *
  `
  if (!course) return fail(c, 500, 'course_create_failed', 'Failed to create course.')

  const lessons = []
  for (let i = 0; i < parsed.data.lessons.length; i++) {
    const l = parsed.data.lessons[i]!
    const lessonSlug = l.slug ?? `${slugify(l.title, 'lesson')}-${i + 1}`
    const [inserted] = await sql<Record<string, unknown>[]>`
      INSERT INTO course_lessons (course_id, slug, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, created_at, updated_at)
      VALUES (${course.id}, ${lessonSlug}, ${l.title}, ${l.content_md}, ${l.sort_order}, ${l.dataset_id ?? null}, ${l.benchmark_id ?? null}, ${l.notebook_id ?? null}, ${now}, ${now})
      RETURNING *
    `
    if (inserted) lessons.push(inserted)
  }

  return c.json({ ok: true, data: { course, lessons }, error: null }, 201)
})

courseRoutes.post('/courses/:slug/lessons/:lessonId/complete', async (c) => {
  const user = await requireUser(c)
  if (user instanceof Response) return user

  const sql = getSql(c)
  const slug = c.req.param('slug').trim()
  const lessonId = Number(c.req.param('lessonId'))
  const [course] = await sql<{ id: number; status: string }[]>`
    SELECT id, status FROM courses WHERE slug = ${slug} LIMIT 1
  `
  if (!course || course.status !== 'published') return fail(c, 404, 'course_not_found', 'Course not found.')

  const [lesson] = await sql<{ id: number }[]>`
    SELECT id FROM course_lessons WHERE id = ${lessonId} AND course_id = ${course.id} LIMIT 1
  `
  if (!lesson) return fail(c, 404, 'lesson_not_found', 'Lesson not found.')

  const now = nowIso()
  await sql`
    INSERT INTO course_progress (user_id, course_id, lesson_id, completed_at)
    VALUES (${user.id}, ${course.id}, ${lesson.id}, ${now})
    ON CONFLICT(user_id, lesson_id) DO NOTHING
  `
  return ok(c, { course_id: course.id, lesson_id: lesson.id, completed_at: now })
})
