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
  storageRoot = mkdtempSync(join(tmpdir(), 'sq-bm-suite-'))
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

async function registerUser(prefix: string, makeAdmin = false) {
  seq += 1
  const email = `${prefix}-${Date.now()}-${seq}@example.com`
  const displayName = `${prefix}-name`
  const response = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.7.${Math.floor(seq / 250)}.${(seq % 250) + 1}`,
    },
    body: JSON.stringify({ email, password: 'testpass123', display_name: displayName }),
  })
  const body = (await response.json()) as any
  const userId = body.data.user.id as string
  if (makeAdmin) {
    database.query("UPDATE local_users SET role = 'admin' WHERE id = ?").run(userId)
  }
  const nameRow = database.query('SELECT display_name FROM local_users WHERE id = ?').get(userId) as
    | { display_name: string | null }
    | null
  const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  return { cookie, userId, email, displayName: nameRow?.display_name ?? displayName }
}

function getHandle(userId: string): string {
  const row = database.query('SELECT handle FROM local_users WHERE id = ?').get(userId) as
    | { handle: string | null }
    | null
  return row?.handle ?? ''
}

function jsonInit(method: string, body: unknown, cookie?: string): RequestInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (cookie) headers.Cookie = cookie
  return { method, headers, body: JSON.stringify(body) }
}

async function requestJson(path: string, options?: RequestInit) {
  const response = await app.request(path, options)
  const body = (await response.json()) as any
  return { response, body }
}

function authHeaders(cookie: string): { Cookie: string } {
  return { Cookie: cookie }
}

async function createSuite(cookie: string, payload: Record<string, unknown>) {
  return requestJson('/api/benchmarks', jsonInit('POST', payload, cookie))
}

async function createTask(cookie: string, payload: Record<string, unknown>) {
  return requestJson('/api/benchmark-tasks', jsonInit('POST', payload, cookie))
}

async function createModel(cookie: string, title: string, framework = 'qiskit') {
  const result = await requestJson(
    '/api/models',
    jsonInit('POST', { title, framework }, cookie)
  )
  expect(result.response.status).toBe(201)
  return result.body.data.model as { id: number; slug: string; title: string; framework: string }
}

async function attachTask(cookie: string, slug: string, payload: Record<string, unknown>) {
  return requestJson(`/api/benchmarks/${slug}/tasks`, jsonInit('POST', payload, cookie))
}

async function scoreModel(cookie: string, slug: string, payload: Record<string, unknown>) {
  return requestJson(`/api/benchmarks/${slug}/model-scores`, jsonInit('POST', payload, cookie))
}

describe('benchmark suite API', () => {
  it('creates lightweight suites with private defaults and enforces visibility, legacy admin path, and discussion privacy', async () => {
    const owner = await registerUser('suite-owner')
    const other = await registerUser('suite-other')
    const admin = await registerUser('suite-admin', true)
    const ownerHandle = getHandle(owner.userId)

    const created = await createSuite(owner.cookie, { title: 'Private Suite Alpha' })
    expect(created.response.status).toBe(201)
    const benchmark = created.body.data.benchmark
    expect(benchmark.slug).toBe('private-suite-alpha')
    expect(benchmark.subtitle).toBe('')
    expect(benchmark.description).toBeNull()
    expect(benchmark.visibility).toBe('private')
    expect(benchmark.version).toBe(1)
    expect(benchmark.task_type).toBe('suite')
    expect(benchmark.metric_name).toBe('score')
    expect(benchmark.metric_direction).toBe('desc')
    expect(benchmark.status).toBe('active')
    expect(benchmark.scorer_config).toEqual({})
    expect(benchmark.description_sections).toEqual([])
    expect(benchmark.citation_text).toBe('')
    expect(benchmark.provenance_sources).toEqual([])
    expect(benchmark.provenance_citations).toEqual([])
    expect(benchmark.owner).toEqual({
      id: owner.userId,
      display_name: owner.displayName,
      avatar: null,
    })
    expect(benchmark.owner_handle).toBe(ownerHandle)
    expect(ownerHandle.length).toBeGreaterThan(0)
    expect(benchmark.collaborators).toHaveLength(1)
    expect(benchmark.collaborators[0]).toMatchObject({
      user_id: owner.userId,
      role: 'owner',
      user: {
        id: owner.userId,
        display_name: owner.displayName,
        handle: ownerHandle,
        avatar_url: null,
      },
    })
    expect(benchmark.tasks).toEqual([])

    const ownerList = await requestJson('/api/benchmarks?limit=100', {
      headers: authHeaders(owner.cookie),
    })
    expect(ownerList.response.status).toBe(200)
    const listed = ownerList.body.data.items.find((item: any) => item.id === benchmark.id)
    expect(listed).toBeTruthy()
    expect(listed.slug).toBe(benchmark.slug)
    expect(listed.visibility).toBe('private')
    expect(listed.subtitle).toBe('')
    expect(listed.version).toBe(1)
    expect(listed.owner_handle).toBe(ownerHandle)

    const ownerDetail = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(owner.cookie),
    })
    expect(ownerDetail.response.status).toBe(200)
    expect(ownerDetail.body.data.benchmark.id).toBe(benchmark.id)
    expect(ownerDetail.body.data.benchmark.collaborators[0].role).toBe('owner')
    expect(ownerDetail.body.data.benchmark.tasks).toEqual([])

    const otherDetail = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(other.cookie),
    })
    expect(otherDetail.response.status).toBe(404)
    expect(otherDetail.body.error.code).toBe('benchmark_not_found')

    const otherList = await requestJson('/api/benchmarks?limit=100', {
      headers: authHeaders(other.cookie),
    })
    expect(otherList.body.data.items.some((item: any) => item.id === benchmark.id)).toBe(false)

    const otherLeaderboard = await requestJson(`/api/benchmarks/${benchmark.slug}/leaderboard`, {
      headers: authHeaders(other.cookie),
    })
    expect(otherLeaderboard.response.status).toBe(404)
    expect(otherLeaderboard.body.error.code).toBe('benchmark_not_found')

    const ownerLeaderboard = await requestJson(`/api/benchmarks/${benchmark.slug}/leaderboard`, {
      headers: authHeaders(owner.cookie),
    })
    expect(ownerLeaderboard.response.status).toBe(200)
    expect(ownerLeaderboard.body.data.suite).toEqual({ tasks: [], models: [], total_models: 0 })

    const adminList = await requestJson('/api/benchmarks?limit=100', {
      headers: authHeaders(admin.cookie),
    })
    expect(adminList.body.data.items.some((item: any) => item.id === benchmark.id)).toBe(true)
    const adminDetail = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(admin.cookie),
    })
    expect(adminDetail.response.status).toBe(200)

    const otherThread = await requestJson(
      '/api/discussions',
      jsonInit(
        'POST',
        {
          target_type: 'benchmark',
          target_id: benchmark.id,
          title: 'Should not leak',
          body: 'Hidden benchmark target',
        },
        other.cookie
      )
    )
    expect(otherThread.response.status).toBe(404)
    expect(otherThread.body.error.code).toBe('benchmark_not_found')

    const ownerThread = await requestJson(
      '/api/discussions',
      jsonInit(
        'POST',
        {
          target_type: 'benchmark',
          target_id: benchmark.id,
          title: 'Suite discussion',
          body: 'Owner can discuss',
        },
        owner.cookie
      )
    )
    expect(ownerThread.response.status).toBe(201)

    const otherDiscussionList = await requestJson(
      `/api/discussions?target_type=benchmark&target_id=${benchmark.id}`,
      { headers: authHeaders(other.cookie) }
    )
    expect(otherDiscussionList.response.status).toBe(404)
    const ownerDiscussionList = await requestJson(
      `/api/discussions?target_type=benchmark&target_id=${benchmark.id}`,
      { headers: authHeaders(owner.cookie) }
    )
    expect(ownerDiscussionList.response.status).toBe(200)

    const explicitSuite = await createSuite(owner.cookie, {
      title: 'Explicit Suite Beta',
      subtitle: 'Explicit suite subtitle',
      visibility: 'public',
      task_type: 'suite',
      metric_name: 'score',
    })
    expect(explicitSuite.response.status).toBe(201)
    expect(explicitSuite.body.data.benchmark.task_type).toBe('suite')
    expect(explicitSuite.body.data.benchmark.metric_name).toBe('score')
    expect(explicitSuite.body.data.benchmark.visibility).toBe('public')
    expect(explicitSuite.body.data.benchmark.subtitle).toBe('Explicit suite subtitle')

    const legacyForbidden = await requestJson(
      '/api/benchmarks',
      jsonInit(
        'POST',
        { title: 'Legacy Not Allowed', task_type: 'classification', metric_name: 'accuracy' },
        owner.cookie
      )
    )
    expect(legacyForbidden.response.status).toBe(403)
    expect(legacyForbidden.body.error.code).toBe('admin_required')

    const legacyAdmin = await requestJson(
      '/api/benchmarks',
      jsonInit(
        'POST',
        {
          title: 'Admin Legacy QASM',
          task_type: 'qasm',
          metric_name: 'gate_count',
          scorer_config: { format: 'qasm', gate_metric: 'total' },
        },
        admin.cookie
      )
    )
    expect(legacyAdmin.response.status).toBe(201)
    const adminBenchmark = legacyAdmin.body.data.benchmark
    expect(adminBenchmark.task_type).toBe('qasm')
    expect(adminBenchmark.metric_name).toBe('gate_count')
    expect(adminBenchmark.metric_direction).toBe('asc')
    expect(adminBenchmark.visibility).toBe('public')
    expect(adminBenchmark.version).toBe(1)
    expect(adminBenchmark.subtitle).toBe('')
    expect(adminBenchmark.owner_handle).toBe(getHandle(admin.userId))
    expect(adminBenchmark.collaborators).toHaveLength(1)
    expect(adminBenchmark.collaborators[0].role).toBe('owner')
  })

  it('patches inline fields as owner and collaborator and gates private to public publishing', async () => {
    const owner = await registerUser('patch-owner')
    const collaborator = await registerUser('patch-collab')
    const outsider = await registerUser('patch-outsider')

    const created = await createSuite(owner.cookie, { title: 'Inline Fields Suite' })
    expect(created.response.status).toBe(201)
    const benchmark = created.body.data.benchmark

    const patched = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit(
        'PATCH',
        {
          title: 'Inline Fields Suite Edited',
          subtitle: 'Updated subtitle',
          description: 'Updated description',
          description_sections: [
            { title: 'Overview', body: 'Overview section body' },
            { id: 'custom-section', title: 'Method', body: 'Method section body' },
          ],
          citation_text: 'Please cite this suite.',
          provenance_sources: [{ label: 'Primary paper', url: 'https://example.com/paper' }],
          provenance_citations: [{ label: 'Reference list', url: 'https://example.com/refs' }],
        },
        owner.cookie
      )
    )
    expect(patched.response.status).toBe(200)
    const inline = patched.body.data.benchmark
    expect(inline.title).toBe('Inline Fields Suite Edited')
    expect(inline.subtitle).toBe('Updated subtitle')
    expect(inline.description).toBe('Updated description')
    expect(inline.version).toBe(1)
    expect(inline.visibility).toBe('private')
    expect(inline.description_sections).toHaveLength(2)
    expect(typeof inline.description_sections[0].id).toBe('string')
    expect(inline.description_sections[0].id.length).toBeGreaterThan(0)
    expect(inline.description_sections[0]).toMatchObject({
      title: 'Overview',
      body: 'Overview section body',
    })
    expect(inline.description_sections[1]).toEqual({
      id: 'custom-section',
      title: 'Method',
      body: 'Method section body',
    })
    expect(inline.citation_text).toBe('Please cite this suite.')
    expect(inline.provenance_sources).toEqual([
      { label: 'Primary paper', url: 'https://example.com/paper' },
    ])
    expect(inline.provenance_citations).toEqual([
      { label: 'Reference list', url: 'https://example.com/refs' },
    ])
    expect(inline.collaborators).toHaveLength(1)
    expect(inline.tasks).toEqual([])

    const emptyPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', {}, owner.cookie)
    )
    expect(emptyPatch.response.status).toBe(422)
    expect(emptyPatch.body.error.code).toBe('benchmark_invalid')

    const addCollab = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: collaborator.email }, owner.cookie)
    )
    expect(addCollab.response.status).toBe(201)

    const collabPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { subtitle: 'Collaborator subtitle' }, collaborator.cookie)
    )
    expect(collabPatch.response.status).toBe(200)
    expect(collabPatch.body.data.benchmark.subtitle).toBe('Collaborator subtitle')
    expect(collabPatch.body.data.benchmark.description_sections).toHaveLength(2)
    expect(collabPatch.body.data.benchmark.collaborators).toHaveLength(2)

    const hiddenPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { title: 'Outsider edit' }, outsider.cookie)
    )
    expect(hiddenPatch.response.status).toBe(404)
    expect(hiddenPatch.body.error.code).toBe('benchmark_not_found')

    const publishTooSoon = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { visibility: 'public' }, owner.cookie)
    )
    expect(publishTooSoon.response.status).toBe(400)
    expect(publishTooSoon.body.error.code).toBe('benchmark_not_ready')
    expect(publishTooSoon.body.error.message).toBe(
      'Attach at least one task before publishing this benchmark.'
    )

    const task = await createTask(owner.cookie, { title: 'Inline Suite Task' })
    expect(task.response.status).toBe(201)
    const attached = await attachTask(owner.cookie, benchmark.slug, {
      task_id: task.body.data.task.id,
    })
    expect(attached.response.status).toBe(201)

    const published = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { visibility: 'public' }, owner.cookie)
    )
    expect(published.response.status).toBe(200)
    expect(published.body.data.benchmark.visibility).toBe('public')
    expect(published.body.data.benchmark.tasks).toHaveLength(1)

    const outsiderDetail = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(outsider.cookie),
    })
    expect(outsiderDetail.response.status).toBe(200)
    expect(outsiderDetail.body.data.benchmark.visibility).toBe('public')

    const outsiderList = await requestJson('/api/benchmarks?limit=100', {
      headers: authHeaders(outsider.cookie),
    })
    expect(outsiderList.body.data.items.some((item: any) => item.id === benchmark.id)).toBe(true)

    const outsiderPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { title: 'Forbidden edit' }, outsider.cookie)
    )
    expect(outsiderPatch.response.status).toBe(403)
    expect(outsiderPatch.body.error.code).toBe('benchmark_edit_forbidden')
  })

  it('manages collaborators with handle/email lookup, permission limits, and removal rules', async () => {
    const owner = await registerUser('collab-owner')
    const collab1 = await registerUser('collab-one')
    const collab2 = await registerUser('collab-two')
    const outsider = await registerUser('collab-outsider')
    const admin = await registerUser('collab-admin', true)

    const created = await createSuite(owner.cookie, { title: 'Collaboration Suite' })
    expect(created.response.status).toBe(201)
    const benchmark = created.body.data.benchmark

    const handle = getHandle(collab1.userId)
    const addByHandle = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { handle: `@${handle.toUpperCase()}` }, owner.cookie)
    )
    expect(addByHandle.response.status).toBe(201)
    expect(addByHandle.body.data.collaborator).toMatchObject({
      user_id: collab1.userId,
      role: 'editor',
      user: {
        id: collab1.userId,
        display_name: collab1.displayName,
        handle,
        avatar_url: null,
      },
    })

    const addByEmail = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: collab2.email, role: 'viewer' }, owner.cookie)
    )
    expect(addByEmail.response.status).toBe(201)
    expect(addByEmail.body.data.collaborator.role).toBe('viewer')

    const unknown = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { identifier: 'no-such-user-xyz' }, owner.cookie)
    )
    expect(unknown.response.status).toBe(404)
    expect(unknown.body.error.code).toBe('user_not_found')

    const duplicate = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: collab1.email }, owner.cookie)
    )
    expect(duplicate.response.status).toBe(409)
    expect(duplicate.body.error.code).toBe('benchmark_collaborator_exists')

    const ownerTarget = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: owner.email }, owner.cookie)
    )
    expect(ownerTarget.response.status).toBe(409)
    expect(ownerTarget.body.error.code).toBe('benchmark_owner_cannot_be_collaborator')

    const collabPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { title: 'Collaboration Suite Edited' }, collab1.cookie)
    )
    expect(collabPatch.response.status).toBe(200)
    expect(collabPatch.body.data.benchmark.title).toBe('Collaboration Suite Edited')

    const model = await createModel(owner.cookie, 'Collab Model')
    const createdAndAttached = await attachTask(owner.cookie, benchmark.slug, {
      title: 'Collab Created Task',
      description: 'Created by a collaborator',
      task_type: 'classification',
      metric_name: 'accuracy',
    })
    expect(createdAndAttached.response.status).toBe(201)
    const attachedTask = createdAndAttached.body.data.task
    expect(attachedTask.owner_id).toBe(owner.userId)
    expect(createdAndAttached.body.data.link).toMatchObject({
      benchmark_id: benchmark.id,
      task_id: attachedTask.id,
      sort_order: 1,
    })

    const collabTask = await attachTask(collab1.cookie, benchmark.slug, {
      title: 'Collaborator Inline Task',
      description: 'Created by collaborator',
      task_type: 'classification',
      metric_name: 'accuracy',
    })
    expect(collabTask.response.status).toBe(201)
    expect(collabTask.body.data.task.owner_id).toBe(collab1.userId)
    expect(collabTask.body.data.link.sort_order).toBe(2)

    const collabScore = await scoreModel(collab1.cookie, benchmark.slug, {
      task_id: collabTask.body.data.task.id,
      model_id: model.id,
      score: 0.77,
    })
    expect(collabScore.response.status).toBe(200)
    expect(collabScore.body.data.score).toMatchObject({
      benchmark_id: benchmark.id,
      task_id: collabTask.body.data.task.id,
      model_id: model.id,
      score: 0.77,
      submitted_by: collab1.userId,
      notes: '',
    })

    const collabAdd = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: outsider.email }, collab1.cookie)
    )
    expect(collabAdd.response.status).toBe(403)

    const collabRemove = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators/${collab2.userId}`,
      { method: 'DELETE', headers: authHeaders(collab1.cookie) }
    )
    expect(collabRemove.response.status).toBe(403)

    const collabDelete = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      method: 'DELETE',
      headers: authHeaders(collab1.cookie),
    })
    expect(collabDelete.response.status).toBe(403)

    const removed = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators/${collab2.userId}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(removed.response.status).toBe(200)
    expect(removed.body.data).toEqual({ removed: true })

    const removedAgain = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators/${collab2.userId}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(removedAgain.response.status).toBe(404)
    expect(removedAgain.body.error.code).toBe('benchmark_collaborator_not_found')

    const removeOwner = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators/${owner.userId}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(removeOwner.response.status).toBe(422)
    expect(removeOwner.body.error.code).toBe('benchmark_owner_required')

    const adminAdd = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: outsider.email, role: 'viewer' }, admin.cookie)
    )
    expect(adminAdd.response.status).toBe(201)

    const adminPatch = await requestJson(
      `/api/benchmarks/${benchmark.slug}`,
      jsonInit('PATCH', { subtitle: 'Admin updated' }, admin.cookie)
    )
    expect(adminPatch.response.status).toBe(200)
    expect(adminPatch.body.data.benchmark.subtitle).toBe('Admin updated')
  })

  it('creates and lists tasks with visibility and search filters, attaches idempotently, and detaches links with scores', async () => {
    const owner = await registerUser('task-owner')
    const other = await registerUser('task-other')

    const dataset = await requestJson(
      '/api/datasets',
      jsonInit(
        'POST',
        { title: 'Task Valid Dataset', domain: 'quantum-ml', license: 'MIT', visibility: 'public' },
        owner.cookie
      )
    )
    expect(dataset.response.status).toBe(201)
    const datasetId = dataset.body.data.dataset.id

    const privateTask = await createTask(owner.cookie, {
      title: 'Owner Private Task',
      description: 'secret needle alpha',
    })
    expect(privateTask.response.status).toBe(201)
    expect(privateTask.body.data.task).toMatchObject({
      slug: 'owner-private-task',
      owner_id: owner.userId,
      title: 'Owner Private Task',
      description: 'secret needle alpha',
      task_type: 'classification',
      metric_name: 'accuracy',
      metric_direction: 'desc',
      dataset_id: null,
      dataset: null,
      visibility: 'private',
      owner: {
        id: owner.userId,
        display_name: owner.displayName,
        handle: getHandle(owner.userId),
        avatar_url: null,
      },
    })

    const duplicateTitleTask = await createTask(owner.cookie, { title: 'Owner Private Task' })
    expect(duplicateTitleTask.response.status).toBe(201)
    expect(duplicateTitleTask.body.data.task.slug).toBe('owner-private-task-2')

    const publicTask = await createTask(owner.cookie, {
      title: 'Owner Public Task',
      description: 'public needle beta',
      task_type: 'qasm',
      metric_name: 'gate_count',
      metric_direction: 'asc',
      dataset_id: datasetId,
      visibility: 'public',
    })
    expect(publicTask.response.status).toBe(201)
    expect(publicTask.body.data.task.dataset).toEqual({
      id: datasetId,
      slug: dataset.body.data.dataset.slug,
      title: 'Task Valid Dataset',
    })
    expect(publicTask.body.data.task.visibility).toBe('public')

    const otherPrivate = await createTask(other.cookie, {
      title: 'Other Private Task',
      description: 'needle gamma',
    })
    expect(otherPrivate.response.status).toBe(201)
    expect(otherPrivate.body.data.task.visibility).toBe('private')

    const otherPublic = await createTask(other.cookie, {
      title: 'Other Public Task',
      description: 'public gamma',
      visibility: 'public',
    })
    expect(otherPublic.response.status).toBe(201)

    const invalidDataset = await createTask(owner.cookie, {
      title: 'Bad Dataset Task',
      dataset_id: 999999,
    })
    expect(invalidDataset.response.status).toBe(422)
    expect(invalidDataset.body.error.code).toBe('task_dataset_invalid')

    const otherPrivateDataset = await requestJson(
      '/api/datasets',
      jsonInit(
        'POST',
        {
          title: 'Other Private Dataset',
          domain: 'quantum-ml',
          license: 'MIT',
          visibility: 'private',
        },
        other.cookie
      )
    )
    expect(otherPrivateDataset.response.status).toBe(201)
    const inaccessibleDataset = await createTask(owner.cookie, {
      title: 'Inaccessible Dataset Task',
      dataset_id: otherPrivateDataset.body.data.dataset.id,
    })
    expect(inaccessibleDataset.response.status).toBe(422)
    expect(inaccessibleDataset.body.error.code).toBe('task_dataset_invalid')

    const unauthMine = await requestJson('/api/benchmark-tasks')
    expect(unauthMine.response.status).toBe(401)

    const mine = await requestJson('/api/benchmark-tasks?scope=mine', {
      headers: authHeaders(owner.cookie),
    })
    expect(mine.response.status).toBe(200)
    expect(mine.body.data.total).toBe(mine.body.data.items.length)
    expect(mine.body.data.items.every((item: any) => item.owner_id === owner.userId)).toBe(true)
    expect(mine.body.data.items.some((item: any) => item.id === privateTask.body.data.task.id)).toBe(true)
    expect(mine.body.data.items.some((item: any) => item.id === publicTask.body.data.task.id)).toBe(true)
    expect(mine.body.data.items.some((item: any) => item.id === otherPrivate.body.data.task.id)).toBe(false)
    expect(mine.body.data.items[0].id).toBe(publicTask.body.data.task.id)

    const community = await requestJson('/api/benchmark-tasks?scope=community')
    expect(community.response.status).toBe(200)
    expect(community.body.data.items.every((item: any) => item.visibility === 'public')).toBe(true)
    expect(community.body.data.items.some((item: any) => item.id === publicTask.body.data.task.id)).toBe(true)
    expect(community.body.data.items.some((item: any) => item.id === otherPublic.body.data.task.id)).toBe(true)
    expect(community.body.data.items.some((item: any) => item.id === privateTask.body.data.task.id)).toBe(false)
    expect(community.body.data.items.some((item: any) => item.id === otherPrivate.body.data.task.id)).toBe(false)

    const communitySearch = await requestJson('/api/benchmark-tasks?scope=community&q=needle')
    expect(communitySearch.response.status).toBe(200)
    expect(communitySearch.body.data.items.some((item: any) => item.id === publicTask.body.data.task.id)).toBe(true)
    expect(communitySearch.body.data.items.some((item: any) => item.id === privateTask.body.data.task.id)).toBe(false)
    expect(communitySearch.body.data.items.some((item: any) => item.id === otherPublic.body.data.task.id)).toBe(false)

    const invalidScope = await requestJson('/api/benchmark-tasks?scope=everything')
    expect(invalidScope.response.status).toBe(422)

    const suite = await createSuite(owner.cookie, { title: 'Task Attach Suite' })
    expect(suite.response.status).toBe(201)
    const benchmark = suite.body.data.benchmark

    const firstAttach = await attachTask(owner.cookie, benchmark.slug, {
      task_id: publicTask.body.data.task.id,
    })
    expect(firstAttach.response.status).toBe(201)
    expect(firstAttach.body.data.link).toMatchObject({
      benchmark_id: benchmark.id,
      task_id: publicTask.body.data.task.id,
      sort_order: 1,
    })
    expect(typeof firstAttach.body.data.link.id).toBe('number')
    expect(typeof firstAttach.body.data.link.created_at).toBe('string')

    const duplicateAttach = await attachTask(owner.cookie, benchmark.slug, {
      task_id: publicTask.body.data.task.id,
    })
    expect(duplicateAttach.response.status).toBe(200)
    expect(duplicateAttach.body.data.already_attached).toBe(true)
    expect(duplicateAttach.body.data.link.id).toBe(firstAttach.body.data.link.id)

    const inaccessibleAttach = await attachTask(owner.cookie, benchmark.slug, {
      task_id: otherPrivate.body.data.task.id,
    })
    expect(inaccessibleAttach.response.status).toBe(403)
    expect(inaccessibleAttach.body.error.code).toBe('task_not_accessible')

    const otherPublicAttach = await attachTask(owner.cookie, benchmark.slug, {
      task_id: otherPublic.body.data.task.id,
    })
    expect(otherPublicAttach.response.status).toBe(201)
    expect(otherPublicAttach.body.data.link.sort_order).toBe(2)

    const ownPrivateAttach = await attachTask(owner.cookie, benchmark.slug, {
      task_id: privateTask.body.data.task.id,
    })
    expect(ownPrivateAttach.response.status).toBe(201)
    expect(ownPrivateAttach.body.data.link.sort_order).toBe(3)

    const inlineAttach = await attachTask(owner.cookie, benchmark.slug, {
      title: 'Inline Attached Task',
      description: 'Created inline',
      visibility: 'public',
      sort_order: 0,
    })
    expect(inlineAttach.response.status).toBe(201)
    expect(inlineAttach.body.data.task.owner_id).toBe(owner.userId)
    expect(inlineAttach.body.data.task.visibility).toBe('public')
    expect(inlineAttach.body.data.link.sort_order).toBe(0)

    const detail = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(owner.cookie),
    })
    expect(detail.response.status).toBe(200)
    const detailTasks = detail.body.data.benchmark.tasks
    expect(detailTasks.map((task: any) => task.sort_order)).toEqual([0, 1, 2, 3])
    expect(detailTasks.map((task: any) => task.id)).toEqual([
      inlineAttach.body.data.task.id,
      publicTask.body.data.task.id,
      otherPublic.body.data.task.id,
      privateTask.body.data.task.id,
    ])
    expect(detailTasks[1].dataset).toEqual({
      id: datasetId,
      slug: dataset.body.data.dataset.slug,
      title: 'Task Valid Dataset',
    })
    expect(detailTasks[1].owner).toEqual({
      id: owner.userId,
      display_name: owner.displayName,
      handle: getHandle(owner.userId),
      avatar_url: null,
    })

    const model = await createModel(owner.cookie, 'Detach Model')
    const scored = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: publicTask.body.data.task.id,
      model_id: model.id,
      score: 0.5,
    })
    expect(scored.response.status).toBe(200)
    const beforeDetach = database
      .query('SELECT COUNT(*) AS count FROM benchmark_model_scores WHERE benchmark_id = ? AND task_id = ?')
      .get(benchmark.id, publicTask.body.data.task.id) as { count: number }
    expect(beforeDetach.count).toBe(1)

    const detached = await requestJson(
      `/api/benchmarks/${benchmark.slug}/tasks/${publicTask.body.data.task.id}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(detached.response.status).toBe(200)
    expect(detached.body.data).toEqual({ detached: true })

    const afterDetach = database
      .query('SELECT COUNT(*) AS count FROM benchmark_model_scores WHERE benchmark_id = ? AND task_id = ?')
      .get(benchmark.id, publicTask.body.data.task.id) as { count: number }
    expect(afterDetach.count).toBe(0)

    const detailAfterDetach = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(owner.cookie),
    })
    expect(
      detailAfterDetach.body.data.benchmark.tasks.some(
        (task: any) => task.id === publicTask.body.data.task.id
      )
    ).toBe(false)

    const detachedAgain = await requestJson(
      `/api/benchmarks/${benchmark.slug}/tasks/${publicTask.body.data.task.id}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(detachedAgain.response.status).toBe(404)
    expect(detachedAgain.body.error.code).toBe('benchmark_task_not_found')

    const mineAfterDetach = await requestJson('/api/benchmark-tasks?scope=mine', {
      headers: authHeaders(owner.cookie),
    })
    expect(
      mineAfterDetach.body.data.items.some((item: any) => item.id === publicTask.body.data.task.id)
    ).toBe(true)
  })

  it('upserts model scores and builds a direction-aware suite leaderboard with competition ranks', async () => {
    const owner = await registerUser('matrix-owner')
    const modelAlpha = await createModel(owner.cookie, 'Alpha Model', 'qiskit')
    const modelBeta = await createModel(owner.cookie, 'Beta Model', 'pennylane')
    const modelGamma = await createModel(owner.cookie, 'Gamma Model', 'qiskit')
    const modelDelta = await createModel(owner.cookie, 'Delta Model', 'qiskit')

    const suite = await createSuite(owner.cookie, { title: 'Suite Matrix Benchmark' })
    expect(suite.response.status).toBe(201)
    const benchmark = suite.body.data.benchmark

    const descTask = await createTask(owner.cookie, {
      title: 'Desc Accuracy Task',
      description: 'Higher is better',
      task_type: 'classification',
      metric_name: 'accuracy',
      metric_direction: 'desc',
      visibility: 'public',
    })
    expect(descTask.response.status).toBe(201)
    const ascTask = await createTask(owner.cookie, {
      title: 'Asc Gate Task',
      description: 'Lower is better',
      task_type: 'qasm',
      metric_name: 'gate_count',
      metric_direction: 'asc',
      visibility: 'public',
    })
    expect(ascTask.response.status).toBe(201)
    const tDesc = descTask.body.data.task
    const tAsc = ascTask.body.data.task

    const attachDesc = await attachTask(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      sort_order: 2,
    })
    expect(attachDesc.response.status).toBe(201)
    const attachAsc = await attachTask(owner.cookie, benchmark.slug, {
      task_id: tAsc.id,
      sort_order: 1,
    })
    expect(attachAsc.response.status).toBe(201)

    const initialScore = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: modelAlpha.id,
      score: 0.5,
      notes: 'initial',
    })
    expect(initialScore.response.status).toBe(200)
    expect(initialScore.body.data.score.notes).toBe('initial')

    const updatedScore = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: modelAlpha.id,
      score: 0.9,
      notes: 'updated',
    })
    expect(updatedScore.response.status).toBe(200)
    expect(updatedScore.body.data.score).toMatchObject({
      benchmark_id: benchmark.id,
      task_id: tDesc.id,
      model_id: modelAlpha.id,
      score: 0.9,
      notes: 'updated',
      submitted_by: owner.userId,
      model: {
        id: modelAlpha.id,
        slug: modelAlpha.slug,
        title: 'Alpha Model',
        framework: 'qiskit',
      },
      task: {
        id: tDesc.id,
        title: 'Desc Accuracy Task',
        metric_name: 'accuracy',
        metric_direction: 'desc',
      },
    })
    expect(typeof updatedScore.body.data.score.created_at).toBe('string')
    const alphaRows = database
      .query(
        'SELECT COUNT(*) AS count FROM benchmark_model_scores WHERE benchmark_id = ? AND task_id = ? AND model_id = ?'
      )
      .get(benchmark.id, tDesc.id, modelAlpha.id) as { count: number }
    expect(alphaRows.count).toBe(1)

    const alphaAsc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tAsc.id,
      model_id: modelAlpha.id,
      score: 10,
    })
    const betaDesc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: modelBeta.id,
      score: 0.95,
    })
    const betaAsc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tAsc.id,
      model_id: modelBeta.id,
      score: 10,
    })
    const gammaDesc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: modelGamma.id,
      score: 0.95,
    })
    const gammaAsc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tAsc.id,
      model_id: modelGamma.id,
      score: 5,
    })
    const deltaDesc = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: modelDelta.id,
      score: 0.8,
    })
    expect(alphaAsc.response.status).toBe(200)
    expect(betaDesc.response.status).toBe(200)
    expect(betaAsc.response.status).toBe(200)
    expect(gammaDesc.response.status).toBe(200)
    expect(gammaAsc.response.status).toBe(200)
    expect(deltaDesc.response.status).toBe(200)

    const unlinkedTask = await createTask(owner.cookie, { title: 'Unlinked Task' })
    expect(unlinkedTask.response.status).toBe(201)
    const notLinked = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: unlinkedTask.body.data.task.id,
      model_id: modelAlpha.id,
      score: 0.1,
    })
    expect(notLinked.response.status).toBe(422)
    expect(notLinked.body.error.code).toBe('benchmark_task_not_linked')

    const invalidModel = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: tDesc.id,
      model_id: 999999,
      score: 0.1,
    })
    expect(invalidModel.response.status).toBe(422)
    expect(invalidModel.body.error.code).toBe('model_invalid')

    const leaderboard = await requestJson(`/api/benchmarks/${benchmark.slug}/leaderboard`, {
      headers: authHeaders(owner.cookie),
    })
    expect(leaderboard.response.status).toBe(200)
    const data = leaderboard.body.data
    expect(data.benchmark).toMatchObject({
      id: benchmark.id,
      slug: benchmark.slug,
      title: 'Suite Matrix Benchmark',
      metric_name: 'score',
      metric_direction: 'desc',
      status: 'active',
    })
    expect(Array.isArray(data.items)).toBe(true)
    expect(data.items).toEqual([])
    expect(data.total).toBe(0)
    expect(data.page).toBe(1)
    expect(data.limit).toBe(50)

    expect(data.suite.tasks).toEqual([
      {
        id: tAsc.id,
        slug: tAsc.slug,
        title: 'Asc Gate Task',
        description: 'Lower is better',
        task_type: 'qasm',
        metric_name: 'gate_count',
        metric_direction: 'asc',
        sort_order: 1,
      },
      {
        id: tDesc.id,
        slug: tDesc.slug,
        title: 'Desc Accuracy Task',
        description: 'Higher is better',
        task_type: 'classification',
        metric_name: 'accuracy',
        metric_direction: 'desc',
        sort_order: 2,
      },
    ])
    expect(data.suite.total_models).toBe(4)
    expect(data.suite.models.map((entry: any) => entry.rank)).toEqual([1, 2, 3, 4])
    expect(data.suite.models.map((entry: any) => entry.model.title)).toEqual([
      'Gamma Model',
      'Beta Model',
      'Alpha Model',
      'Delta Model',
    ])
    expect(data.suite.models.map((entry: any) => entry.model.framework)).toEqual([
      'qiskit',
      'pennylane',
      'qiskit',
      'qiskit',
    ])
    for (const entry of data.suite.models) {
      expect(entry.model.owner).toEqual({
        id: owner.userId,
        display_name: owner.displayName,
        avatar_url: null,
      })
    }

    const [gamma, beta, alpha, delta] = data.suite.models
    expect(gamma).toMatchObject({ scored_tasks: 2, avg_rank: 1, wins: 2 })
    expect(beta).toMatchObject({ scored_tasks: 2, avg_rank: 1.5, wins: 1 })
    expect(alpha).toMatchObject({ scored_tasks: 2, avg_rank: 2.5, wins: 0 })
    expect(delta).toMatchObject({ scored_tasks: 1, avg_rank: 4, wins: 0 })

    expect(Object.keys(gamma.scores).sort()).toEqual(
      [String(tAsc.id), String(tDesc.id)].sort()
    )
    expect(gamma.scores[String(tDesc.id)]).toMatchObject({
      score: 0.95,
      notes: '',
      submitted_by: owner.userId,
    })
    expect(gamma.scores[String(tAsc.id)]).toMatchObject({
      score: 5,
      notes: '',
      submitted_by: owner.userId,
    })
    expect(typeof gamma.scores[String(tDesc.id)].created_at).toBe('string')
    expect(beta.scores[String(tDesc.id)].score).toBe(0.95)
    expect(beta.scores[String(tAsc.id)].score).toBe(10)
    expect(alpha.scores[String(tDesc.id)]).toMatchObject({ score: 0.9, notes: 'updated' })
    expect(alpha.scores[String(tAsc.id)].score).toBe(10)
    expect(Object.keys(delta.scores)).toEqual([String(tDesc.id)])
    expect(delta.scores[String(tAsc.id)]).toBeUndefined()
    expect(delta.scores[String(tDesc.id)].score).toBe(0.8)

    const detachDesc = await requestJson(
      `/api/benchmarks/${benchmark.slug}/tasks/${tDesc.id}`,
      { method: 'DELETE', headers: authHeaders(owner.cookie) }
    )
    expect(detachDesc.response.status).toBe(200)

    const afterDetach = await requestJson(`/api/benchmarks/${benchmark.slug}/leaderboard`, {
      headers: authHeaders(owner.cookie),
    })
    expect(afterDetach.response.status).toBe(200)
    const afterData = afterDetach.body.data
    expect(afterData.suite.tasks.map((task: any) => task.id)).toEqual([tAsc.id])
    expect(afterData.suite.total_models).toBe(3)
    expect(afterData.suite.models.map((entry: any) => entry.rank)).toEqual([1, 2, 3])
    expect(afterData.suite.models.map((entry: any) => entry.model.title)).toEqual([
      'Gamma Model',
      'Alpha Model',
      'Beta Model',
    ])
    expect(afterData.suite.models[0].model.title).toBe('Gamma Model')
    expect(afterData.suite.models[0].scores).toHaveProperty(String(tAsc.id))
    expect(afterData.suite.models[0].scores).not.toHaveProperty(String(tDesc.id))
    expect(afterData.suite.models.some((entry: any) => entry.model.id === modelDelta.id)).toBe(false)
    expect(Array.isArray(afterData.items)).toBe(true)
    expect(typeof afterData.total).toBe('number')
  })

  it('deletes benchmarks for owner/admin with cascade cleanup and hides private or missing targets', async () => {
    const owner = await registerUser('delete-owner')
    const collaborator = await registerUser('delete-collab')
    const outsider = await registerUser('delete-outsider')
    const admin = await registerUser('delete-admin', true)

    const suite = await createSuite(owner.cookie, { title: 'Cascade Delete Suite' })
    expect(suite.response.status).toBe(201)
    const benchmark = suite.body.data.benchmark

    const added = await requestJson(
      `/api/benchmarks/${benchmark.slug}/collaborators`,
      jsonInit('POST', { email: collaborator.email }, owner.cookie)
    )
    expect(added.response.status).toBe(201)

    const task = await createTask(owner.cookie, { title: 'Cascade Task' })
    expect(task.response.status).toBe(201)
    const attached = await attachTask(owner.cookie, benchmark.slug, {
      task_id: task.body.data.task.id,
    })
    expect(attached.response.status).toBe(201)
    const model = await createModel(owner.cookie, 'Cascade Model')
    const scored = await scoreModel(owner.cookie, benchmark.slug, {
      task_id: task.body.data.task.id,
      model_id: model.id,
      score: 0.66,
    })
    expect(scored.response.status).toBe(200)

    const collabDelete = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      method: 'DELETE',
      headers: authHeaders(collaborator.cookie),
    })
    expect(collabDelete.response.status).toBe(403)
    expect(collabDelete.body.error.code).toBe('benchmark_delete_forbidden')

    const hiddenDelete = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      method: 'DELETE',
      headers: authHeaders(outsider.cookie),
    })
    expect(hiddenDelete.response.status).toBe(404)
    expect(hiddenDelete.body.error.code).toBe('benchmark_not_found')

    const missingDelete = await requestJson('/api/benchmarks/does-not-exist-suite', {
      method: 'DELETE',
      headers: authHeaders(outsider.cookie),
    })
    expect(missingDelete.response.status).toBe(404)
    expect(missingDelete.body.error.code).toBe('benchmark_not_found')

    const deleted = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      method: 'DELETE',
      headers: authHeaders(owner.cookie),
    })
    expect(deleted.response.status).toBe(200)
    expect(deleted.body.data).toEqual({ deleted: true })

    expect(
      database.query('SELECT id FROM benchmarks WHERE id = ?').get(benchmark.id) ?? null
    ).toBeNull()
    const collaboratorCount = database
      .query('SELECT COUNT(*) AS count FROM benchmark_collaborators WHERE benchmark_id = ?')
      .get(benchmark.id) as { count: number }
    expect(collaboratorCount.count).toBe(0)
    const linkCount = database
      .query('SELECT COUNT(*) AS count FROM benchmark_task_links WHERE benchmark_id = ?')
      .get(benchmark.id) as { count: number }
    expect(linkCount.count).toBe(0)
    const scoreCount = database
      .query('SELECT COUNT(*) AS count FROM benchmark_model_scores WHERE benchmark_id = ?')
      .get(benchmark.id) as { count: number }
    expect(scoreCount.count).toBe(0)
    expect(database.query('SELECT id FROM benchmark_tasks WHERE id = ?').get(task.body.data.task.id)).toBeTruthy()

    const detailAfterDelete = await requestJson(`/api/benchmarks/${benchmark.slug}`, {
      headers: authHeaders(owner.cookie),
    })
    expect(detailAfterDelete.response.status).toBe(404)

    const adminTarget = await createSuite(owner.cookie, { title: 'Admin Delete Suite' })
    expect(adminTarget.response.status).toBe(201)
    const adminDeleted = await requestJson(
      `/api/benchmarks/${adminTarget.body.data.benchmark.slug}`,
      { method: 'DELETE', headers: authHeaders(admin.cookie) }
    )
    expect(adminDeleted.response.status).toBe(200)
    expect(adminDeleted.body.data).toEqual({ deleted: true })
  })
})
