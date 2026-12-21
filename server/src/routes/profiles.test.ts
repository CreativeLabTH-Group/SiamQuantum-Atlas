import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'

const database = new Database(':memory:')
let userSeq = 0

beforeAll(() => {
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
})

async function registerUser(local: string) {
  userSeq += 1
  const email = `${local}@example.com`
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.9.0.${userSeq}` },
    body: JSON.stringify({ email, password: 'testpass123', display_name: `${local}-name` }),
  })
  const body = (await res.json()) as any
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  return { cookie, userId: body.data.user.id as string, email }
}

function patchProfile(cookie: string, payload: unknown) {
  return app.request('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(payload),
  })
}

function follow(method: 'POST' | 'DELETE', target: string, cookie?: string) {
  return app.request(`/api/researchers/${target}/follow`, {
    method,
    headers: cookie ? { cookie } : {},
  })
}

describe('profiles', () => {
  it('assigns unique handles on registration/backfill', async () => {
    const a = await registerUser('dupe')
    userSeq += 1
    const res = await app.request('/api/auth/local/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.9.1.${userSeq}` },
      body: JSON.stringify({ email: 'dupe@other.org', password: 'testpass123', display_name: 'dupe2' }),
    })
    expect(res.status).toBe(201)
    const rows = database.query(`SELECT handle FROM local_users WHERE email IN (?, ?)`).all(a.email, 'dupe@other.org') as { handle: string }[]
    expect(rows.length).toBe(2)
    expect(rows.every((r) => /^[a-z0-9_-]{3,}$/.test(r.handle))).toBe(true)
    expect(new Set(rows.map((r) => r.handle)).size).toBe(2)
  })

  it('validates PATCH /profile handle and returns 409 on clash', async () => {
    const a = await registerUser('alice')
    const b = await registerUser('bobby')
    expect((await patchProfile(a.cookie, { handle: 'alice-q' })).status).toBe(200)
    expect((await patchProfile(a.cookie, { handle: 'AB' })).status).toBe(422)
    expect((await patchProfile(a.cookie, { handle: 'bad handle!' })).status).toBe(422)
    expect((await patchProfile(b.cookie, { handle: 'alice-q' })).status).toBe(409)
  })

  it('persists and returns the selected profile banner public variant', async () => {
    const a = await registerUser('banner')
    expect((await patchProfile(a.cookie, { banner_variant: 'aurora' })).status).toBe(200)
    const profile = ((await (await app.request(`/api/researchers/${a.userId}`)).json()) as any).data
    expect(profile.banner_variant).toBe('aurora')
    expect(profile.researcher.banner_variant).toBe('aurora')
  })

  it('serves public profile by id and handle without email or exact last_seen_at', async () => {
    const a = await registerUser('carol')
    await patchProfile(a.cookie, { handle: 'carol-q' })
    for (const key of [a.userId, 'carol-q', 'CAROL-Q']) {
      const res = await app.request(`/api/researchers/${key}`)
      expect(res.status).toBe(200)
      const text = await res.text()
      expect(text).not.toContain('email')
      expect(text).not.toContain(a.email)
      expect(text).not.toContain('last_seen_at')
      const data = JSON.parse(text).data
      expect(data.id).toBe(a.userId)
      expect(data.handle).toBe('carol-q')
      expect(['today', 'this week', 'this month', 'a while ago']).toContain(data.last_seen_bucket)
      expect(data.counts).toBeDefined()
    }
    database.run(`UPDATE local_users SET last_seen_at = ? WHERE id = ?`, [new Date(Date.now() - 10 * 86_400_000).toISOString(), a.userId])
    const data = ((await (await app.request(`/api/researchers/${a.userId}`)).json()) as any).data
    expect(data.last_seen_bucket).toBe('this month')
    expect((await app.request('/api/researchers/nobody-here')).status).toBe(404)
  })

  it('follows idempotently, rejects self-follow and anonymous', async () => {
    const a = await registerUser('dave')
    const b = await registerUser('erin')
    expect((await follow('POST', b.userId)).status).toBe(401)
    expect((await follow('DELETE', b.userId)).status).toBe(401)
    expect((await follow('POST', a.userId, a.cookie)).status).toBe(400)
    expect((await follow('POST', 'missing-user', a.cookie)).status).toBe(404)

    for (let i = 0; i < 2; i++) {
      const res = await follow('POST', b.userId, a.cookie)
      expect(res.status).toBe(200)
      expect(((await res.json()) as any).data).toEqual({ following: true, followers_count: 1 })
    }
    const profile = ((await (await app.request(`/api/researchers/${b.userId}`, { headers: { cookie: a.cookie } })).json()) as any).data
    expect(profile.is_following).toBe(true)
    expect(profile.followers_count).toBe(1)
    expect(profile.is_me).toBe(false)

    for (let i = 0; i < 2; i++) {
      const res = await follow('DELETE', b.userId, a.cookie)
      expect(res.status).toBe(200)
      expect(((await res.json()) as any).data).toEqual({ following: false, followers_count: 0 })
    }
  })
})
