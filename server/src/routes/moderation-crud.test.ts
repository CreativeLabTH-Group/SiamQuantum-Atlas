import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import { resetRateLimitsForTest } from '../lib/rateLimit'

const database = new Database(':memory:')
let seq = 0

beforeAll(() => {
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})
afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
})
beforeEach(() => resetRateLimitsForTest())

async function registerUser(prefix: string, makeAdmin = false) {
  seq += 1
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.9.${Math.floor(seq / 250)}.${(seq % 250) + 1}` },
    body: JSON.stringify({ email: `${prefix}-${Date.now()}-${seq}@example.com`, password: 'testpass123', display_name: prefix }),
  })
  expect(res.status).toBe(201)
  const body = (await res.json()) as any
  const userId = body.data.user.id as string
  if (makeAdmin) database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [userId])
  return { cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '', userId }
}

async function pat(cookie: string, scopes: string[]) {
  const res = await app.request('/api/tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 't', scopes, expiresInDays: 30 }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as any).data.token as string
}

const json = (cookie: string, method: string, body?: unknown) => ({
  method,
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: body === undefined ? undefined : JSON.stringify(body),
})

describe('dataset PATCH/DELETE', () => {
  it('enforces owner/admin and PAT scopes, cleans up versions and references', async () => {
    const owner = await registerUser('ds-owner')
    const other = await registerUser('ds-other')
    const admin = await registerUser('ds-admin', true)
    const create = await app.request('/api/datasets', json(owner.cookie, 'POST', { title: 'Patchable', slug: 'patchable' }))
    expect(create.status).toBe(201)
    const id = ((await create.json()) as any).data.dataset.id as number
    const now = new Date().toISOString()
    database.run(
      `INSERT INTO dataset_versions (dataset_id, version_tag, storage_key, file_name, sha256, size_bytes, created_by, created_at)
       VALUES (?, 'v1.0.0', 'datasets/x/a.json', 'a.json', 'abc', 1, ?, ?)`,
      [id, owner.userId, now]
    )

    expect((await app.request('/api/datasets/patchable', { method: 'PATCH', body: '{}' })).status).toBe(401)
    expect((await app.request('/api/datasets/patchable', json(other.cookie, 'PATCH', { title: 'x' }))).status).toBe(403)
    expect((await app.request('/api/datasets/patchable', json(owner.cookie, 'PATCH', { bogus: 1 }))).status).toBe(422)

    const ok = await app.request('/api/datasets/patchable', json(owner.cookie, 'PATCH', { title: 'Renamed', visibility: 'private' }))
    expect(ok.status).toBe(200)
    const okBody = (await ok.json()) as any
    expect(okBody.data.dataset.title).toBe('Renamed')
    expect(okBody.data.dataset.visibility).toBe('private')

    const readTok = await pat(owner.cookie, ['read'])
    const writeTok = await pat(owner.cookie, ['read', 'datasets:write'])
    const denied = await app.request('/api/datasets/patchable', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${readTok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'nope' }),
    })
    expect(denied.status).toBe(403)
    expect((await app.request('/api/datasets/patchable', { method: 'DELETE', headers: { Authorization: `Bearer ${readTok}` } })).status).toBe(403)
    const allowed = await app.request('/api/datasets/patchable', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${writeTok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: 'via pat' }),
    })
    expect(allowed.status).toBe(200)

    // mine=1
    const mine = (await (await app.request('/api/datasets?mine=1', { headers: { Cookie: owner.cookie } })).json()) as any
    expect(mine.data.items.map((i: any) => i.slug)).toContain('patchable')
    const theirs = (await (await app.request('/api/datasets?mine=1', { headers: { Cookie: other.cookie } })).json()) as any
    expect(theirs.data.items.length).toBe(0)

    database.run(
      `INSERT INTO benchmarks (slug, owner_id, title, task_type, metric_name, dataset_id, dataset_version_id, created_at, updated_at)
       SELECT 'bm-del', ?, 'B', 'classification', 'accuracy', ?, (SELECT id FROM dataset_versions WHERE dataset_id = ?), ?, ? `,
      [owner.userId, id, id, now, now]
    )

    expect((await app.request('/api/datasets/patchable', json(other.cookie, 'DELETE'))).status).toBe(404)
    expect((await app.request('/api/datasets/patchable', json(admin.cookie, 'DELETE'))).status).toBe(200)
    expect(database.query('SELECT COUNT(*) AS n FROM dataset_versions WHERE dataset_id = ?').get(id)).toEqual({ n: 0 })
    expect(database.query("SELECT dataset_id, dataset_version_id FROM benchmarks WHERE slug = 'bm-del'").get()).toEqual({
      dataset_id: null,
      dataset_version_id: null,
    })
    expect((await app.request('/api/datasets/patchable', json(owner.cookie, 'DELETE'))).status).toBe(404)
  })
})

describe('model PATCH/DELETE', () => {
  it('enforces owner/admin and PAT scopes and removes versions', async () => {
    const owner = await registerUser('m-owner')
    const other = await registerUser('m-other')
    const admin = await registerUser('m-admin', true)
    const create = await app.request('/api/models', json(owner.cookie, 'POST', { title: 'Mod', slug: 'mod-a' }))
    expect(create.status).toBe(201)
    const id = ((await create.json()) as any).data.model.id as number
    database.run(
      `INSERT INTO model_versions (model_id, version_tag, storage_key, file_name, sha256, size_bytes, created_by, created_at)
       VALUES (?, 'v1.0.0', 'models/x/a.bin', 'a.bin', 'abc', 1, ?, ?)`,
      [id, owner.userId, new Date().toISOString()]
    )

    expect((await app.request('/api/models/mod-a', { method: 'PATCH', body: '{}' })).status).toBe(401)
    expect((await app.request('/api/models/mod-a', json(other.cookie, 'PATCH', { title: 'x' }))).status).toBe(403)
    const res = await app.request('/api/models/mod-a', json(owner.cookie, 'PATCH', { title: 'Mod 2', framework: 'pennylane' }))
    expect(res.status).toBe(200)
    expect(((await res.json()) as any).data.model.title).toBe('Mod 2')

    const readTok = await pat(owner.cookie, ['read'])
    const writeTok = await pat(owner.cookie, ['models:write'])
    const h = (t: string) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' })
    expect((await app.request('/api/models/mod-a', { method: 'PATCH', headers: h(readTok), body: '{"title":"z"}' })).status).toBe(403)
    expect((await app.request('/api/models/mod-a', { method: 'PATCH', headers: h(writeTok), body: '{"title":"z"}' })).status).toBe(200)

    const mine = (await (await app.request('/api/models?mine=1', { headers: { Cookie: other.cookie } })).json()) as any
    expect(mine.data.items.length).toBe(0)
    const mineOwner = (await (await app.request('/api/models?mine=1', { headers: { Cookie: owner.cookie } })).json()) as any
    expect(mineOwner.data.items.length).toBe(1)

    expect((await app.request('/api/models/mod-a', { method: 'DELETE', headers: h(readTok) })).status).toBe(403)
    expect((await app.request('/api/models/mod-a', json(other.cookie, 'DELETE'))).status).toBe(403)
    expect((await app.request('/api/models/mod-a', json(admin.cookie, 'DELETE'))).status).toBe(200)
    expect(database.query('SELECT COUNT(*) AS n FROM model_versions WHERE model_id = ?').get(id)).toEqual({ n: 0 })
    expect((await app.request('/api/models/mod-a', json(owner.cookie, 'DELETE'))).status).toBe(404)
  })
})

describe('admin moderation for models and notebooks', () => {
  it('lists, moderates and audits', async () => {
    const owner = await registerUser('mod-owner')
    const admin = await registerUser('mod-admin', true)
    const model = ((await (await app.request('/api/models', json(owner.cookie, 'POST', { title: 'ModM', slug: 'modm' }))).json()) as any).data.model
    const nbRes = await app.request('/api/notebooks', json(owner.cookie, 'POST', { title: 'NbM', slug: 'nbm' }))
    expect(nbRes.status).toBe(201)
    const nb = ((await nbRes.json()) as any).data.notebook

    for (const [kind, entity, key] of [['models', model, 'model'], ['notebooks', nb, 'notebook']] as const) {
      expect((await app.request(`/api/admin/${kind}`, { headers: { Cookie: owner.cookie } })).status).toBe(403)
      expect((await app.request(`/api/admin/${kind}/${entity.id}/moderation`, json(owner.cookie, 'PATCH', { moderation_status: 'approved' }))).status).toBe(403)
      expect((await app.request(`/api/admin/${kind}/${entity.id}/moderation`, json(admin.cookie, 'PATCH', { moderation_status: 'hidden' }))).status).toBe(422)
      expect((await app.request(`/api/admin/${kind}/99999/moderation`, json(admin.cookie, 'PATCH', { moderation_status: 'flagged' }))).status).toBe(404)

      const res = await app.request(`/api/admin/${kind}/${entity.id}/moderation`, json(admin.cookie, 'PATCH', { moderation_status: 'flagged', reason: 'spam' }))
      expect(res.status).toBe(200)
      expect(((await res.json()) as any).data[key].moderation_status).toBe('flagged')

      const list = (await (await app.request(`/api/admin/${kind}?moderation_status=flagged`, { headers: { Cookie: admin.cookie } })).json()) as any
      expect(list.data.items.map((i: any) => i.id)).toContain(entity.id)
      const none = (await (await app.request(`/api/admin/${kind}?moderation_status=rejected`, { headers: { Cookie: admin.cookie } })).json()) as any
      expect(none.data.items.map((i: any) => i.id)).not.toContain(entity.id)

      const audit = database.query('SELECT details FROM admin_audit_log WHERE action = ? AND target_id = ?').get(`${key}_moderated`, String(entity.id)) as any
      expect(JSON.parse(audit.details).moderation_status).toBe('flagged')
    }
  })
})
