import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'

const database = new Database(':memory:')
let storageRoot = ''
let seq = 0

beforeAll(() => {
  storageRoot = mkdtempSync(join(tmpdir(), 'sq-bm-courses-'))
  process.env.STORAGE_LOCAL_PATH = storageRoot
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
  rmSync(storageRoot, { recursive: true, force: true })
  delete process.env.STORAGE_LOCAL_PATH
})

async function registerUser(prefix = 'user', makeAdmin = false) {
  seq += 1
  const email = `${prefix}-${Date.now()}-${seq}@example.com`
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.1.${Math.floor(seq / 250)}.${(seq % 250) + 1}`,
    },
    body: JSON.stringify({ email, password: 'testpass123', display_name: `${prefix}-name` }),
  })
  const body = (await res.json()) as any
  const userId = body.data.user.id as string
  if (makeAdmin) {
    database.query("UPDATE local_users SET role = 'admin' WHERE id = ?").run(userId)
  }
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  return { cookie, userId, email }
}

describe('benchmarks and courses refs & team membership', () => {
  it('includes owner, used_in_courses, lesson entity refs, and enforces team_membership_required', async () => {
    const admin = await registerUser('admin', true)
    const alice = await registerUser('alice', false)
    const bob = await registerUser('bob', false)

    // Create a public dataset & private dataset (owned by alice)
    const pubDsRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({
        title: 'Course Public Dataset',
        domain: 'quantum-circuits',
        license: 'MIT',
        visibility: 'public',
      }),
    })
    const pubDs = ((await pubDsRes.json()) as any).data.dataset

    const privDsRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({
        title: 'Course Private Dataset',
        domain: 'quantum-circuits',
        license: 'MIT',
        visibility: 'private',
      }),
    })
    const privDs = ((await privDsRes.json()) as any).data.dataset

    // Create a public notebook & private notebook (owned by alice)
    const pubNbRes = await app.request('/api/notebooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({
        title: 'Course Public Notebook',
        visibility: 'public',
        cells: [{ cell_type: 'markdown', source: '# hi' }],
      }),
    })
    const pubNb = ((await pubNbRes.json()) as any).data.notebook

    const privNbRes = await app.request('/api/notebooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({
        title: 'Course Private Notebook',
        visibility: 'private',
        cells: [{ cell_type: 'markdown', source: '# secret' }],
      }),
    })
    const privNb = ((await privNbRes.json()) as any).data.notebook

    // Create an active benchmark and a draft benchmark (owned by admin)
    const bmRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Course Active QASM Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        status: 'active',
        scorer_config: { format: 'qasm', gate_metric: 'total' },
      }),
    })
    const bm = ((await bmRes.json()) as any).data.benchmark
    expect(bm.owner_id).toBe(admin.userId)
    expect(bm.owner).toEqual({
      id: admin.userId,
      display_name: expect.any(String),
      avatar: null,
    })

    const draftBmRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Course Draft Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        status: 'draft',
        scorer_config: { format: 'qasm', gate_metric: 'total' },
      }),
    })
    const draftBm = ((await draftBmRes.json()) as any).data.benchmark

    // List benchmarks includes owner_id and owner
    const bmListRes = await app.request('/api/benchmarks')
    expect(bmListRes.status).toBe(200)
    const bmListItems = ((await bmListRes.json()) as any).data.items as any[]
    const listedBm = bmListItems.find((item) => item.id === bm.id)
    expect(listedBm.owner_id).toBe(admin.userId)
    expect(listedBm.owner).toEqual({
      id: admin.userId,
      display_name: expect.any(String),
      avatar: null,
    })

    // Create a published course with 2 lessons referencing the same benchmark (should deduplicate used_in_courses)
    const pubCourseRes = await app.request('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Published Quantum Course',
        status: 'published',
        lessons: [
          {
            title: 'Lesson 1 Public Refs',
            content_md: 'Lesson 1 body',
            sort_order: 1,
            dataset_id: pubDs.id,
            benchmark_id: bm.id,
            notebook_id: pubNb.id,
          },
          {
            title: 'Lesson 2 Mixed Visibility Refs',
            content_md: 'Lesson 2 body',
            sort_order: 2,
            dataset_id: privDs.id,
            benchmark_id: bm.id,
            notebook_id: privNb.id,
          },
        ],
      }),
    })
    expect(pubCourseRes.status).toBe(201)
    const pubCourseData = ((await pubCourseRes.json()) as any).data
    expect(pubCourseData.lessons[0].dataset.slug).toBe(pubDs.slug)
    expect(pubCourseData.lessons[0].benchmark.slug).toBe(bm.slug)
    expect(pubCourseData.lessons[0].notebook.slug).toBe(pubNb.slug)

    // Add a 3rd lesson via POST /courses/:slug/lessons referencing draft benchmark
    const addLessonRes = await app.request(`/api/courses/${pubCourseData.course.slug}/lessons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Lesson 3 Draft Benchmark',
        content_md: 'Lesson 3 body',
        sort_order: 3,
        benchmark_id: draftBm.id,
      }),
    })
    expect(addLessonRes.status).toBe(201)
    const addedLesson = ((await addLessonRes.json()) as any).data.lesson
    expect(addedLesson.benchmark.slug).toBe(draftBm.slug)

    // PATCH lesson returns formatted refs
    const patchLessonRes = await app.request(
      `/api/courses/${pubCourseData.course.slug}/lessons/${addedLesson.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({ dataset_id: pubDs.id }),
      }
    )
    expect(patchLessonRes.status).toBe(200)
    const patchedLesson = ((await patchLessonRes.json()) as any).data.lesson
    expect(patchedLesson.dataset.slug).toBe(pubDs.slug)
    expect(patchedLesson.benchmark.slug).toBe(draftBm.slug)

    // Create a draft course referencing the active benchmark
    const draftCourseRes = await app.request('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Draft Quantum Course',
        status: 'draft',
        lessons: [
          {
            title: 'Draft Lesson',
            content_md: 'Draft body',
            sort_order: 1,
            benchmark_id: bm.id,
          },
        ],
      }),
    })
    expect(draftCourseRes.status).toBe(201)
    const draftCourse = ((await draftCourseRes.json()) as any).data.course

    // GET /benchmarks/:slug as guest: sees only published course (deduplicated)
    const bmDetailGuest = ((await (await app.request(`/api/benchmarks/${bm.slug}`)).json()) as any).data.benchmark
    expect(bmDetailGuest.owner_id).toBe(admin.userId)
    expect(bmDetailGuest.used_in_courses).toHaveLength(1)
    expect(bmDetailGuest.used_in_courses[0].slug).toBe(pubCourseData.course.slug)
    expect(bmDetailGuest.used_in_courses[0].kind).toBe('course')

    // GET /benchmarks/:slug as admin: sees both published and draft courses
    const bmDetailAdmin = (
      (await (await app.request(`/api/benchmarks/${bm.slug}`, { headers: { Cookie: admin.cookie } })).json()) as any
    ).data.benchmark
    expect(bmDetailAdmin.used_in_courses.map((c: any) => c.id)).toEqual([pubCourseData.course.id, draftCourse.id])

    // GET /courses/:slug visibility:
    // Bob (non-owner, non-admin) sees public refs on lesson 1, null for alice's private ds/nb on lesson 2, null for draft bm on lesson 3
    const courseForBob = (
      (await (await app.request(`/api/courses/${pubCourseData.course.slug}`, { headers: { Cookie: bob.cookie } })).json()) as any
    ).data
    expect(courseForBob.lessons[0].dataset.slug).toBe(pubDs.slug)
    expect(courseForBob.lessons[0].benchmark.slug).toBe(bm.slug)
    expect(courseForBob.lessons[0].notebook.slug).toBe(pubNb.slug)
    expect(courseForBob.lessons[1].dataset).toBeNull()
    expect(courseForBob.lessons[1].notebook).toBeNull()
    expect(courseForBob.lessons[2].benchmark).toBeNull()

    // Alice sees her own private dataset & notebook on lesson 2
    const courseForAlice = (
      (await (await app.request(`/api/courses/${pubCourseData.course.slug}`, { headers: { Cookie: alice.cookie } })).json()) as any
    ).data
    expect(courseForAlice.lessons[1].dataset.slug).toBe(privDs.slug)
    expect(courseForAlice.lessons[1].notebook.slug).toBe(privNb.slug)

    // Admin sees everything including draft benchmark on lesson 3
    const courseForAdmin = (
      (await (await app.request(`/api/courses/${pubCourseData.course.slug}`, { headers: { Cookie: admin.cookie } })).json()) as any
    ).data
    expect(courseForAdmin.lessons[1].dataset.slug).toBe(privDs.slug)
    expect(courseForAdmin.lessons[2].benchmark.slug).toBe(draftBm.slug)

    // Team membership enforcement on join and submission
    const teamRes = await app.request('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ name: 'Alice Quantum Team' }),
    })
    expect(teamRes.status).toBe(201)
    const teamId = ((await teamRes.json()) as any).data.team.id

    // Bob is NOT a member of Alice's team -> 403 team_membership_required on join
    const bobJoinRes = await app.request(`/api/benchmarks/${bm.slug}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bob.cookie },
      body: JSON.stringify({ team_id: teamId }),
    })
    expect(bobJoinRes.status).toBe(403)
    expect(((await bobJoinRes.json()) as any).error.code).toBe('team_membership_required')

    // Bob is NOT a member of Alice's team -> 403 team_membership_required on submission
    const form = new FormData()
    form.set('title', 'Unauthorized Team Sub')
    form.set('team_id', String(teamId))
    form.set('file', new File(['OPENQASM 2.0;\nqreg q[1];\nh q[0];\n'], 'circuit.qasm', { type: 'text/plain' }))
    const bobSubRes = await app.request(`/api/benchmarks/${bm.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: form,
    })
    expect(bobSubRes.status).toBe(403)
    expect(((await bobSubRes.json()) as any).error.code).toBe('team_membership_required')
  })
})
