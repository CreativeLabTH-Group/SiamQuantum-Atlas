import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import { hashToken } from '../lib/apiTokens'
import { KvRateLimitStore } from '../lib/rateLimit'

const database = new Database(':memory:')
const json = { 'Content-Type': 'application/json' }

beforeAll(() => {
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})
afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
})

async function register(email: string) {
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: { ...json, 'x-forwarded-for': '10.9.9.9' },
    body: JSON.stringify({ email, password: 'testpass123' }),
  })
  expect(res.status).toBeLessThan(300)
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!
  return cookie
}

describe('hashed tokens', () => {
  it('stores session tokens hashed and rejects legacy plaintext rows', async () => {
    const cookie = await register('hash-sess@example.com')
    const raw = decodeURIComponent(cookie.split('=')[1]!)
    const row = database.query('SELECT token, user_id FROM local_sessions').get() as any
    expect(row.token).not.toBe(raw)
    expect(row.token).toBe(await hashToken(raw))
    expect((await app.request('/api/auth/me', { headers: { cookie } })).status).toBe(200)
    const me = (await (await app.request('/api/auth/me', { headers: { cookie } })).json()) as any
    expect(me.data.user.email).toBe('hash-sess@example.com')

    database.query('INSERT INTO local_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run('legacy-plaintext-token', row.user_id, new Date().toISOString(), new Date(Date.now() + 1e9).toISOString())
    const legacy = (await (await app.request('/api/auth/me', { headers: { cookie: 'sq_local_session=legacy-plaintext-token' } })).json()) as any
    expect(legacy.data.user).toBeNull()
  })

  it('stores reset tokens hashed and reset works', async () => {
    await register('hash-reset@example.com')
    const res = await app.request('/api/auth/local/forgot-password', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'hash-reset@example.com' }),
    })
    const token = ((await res.json()) as any).data.reset_token as string
    const row = database.query('SELECT token FROM password_reset_tokens').get() as any
    expect(row.token).toBe(await hashToken(token))
    expect(row.token).not.toBe(token)
    const reset = await app.request('/api/auth/local/reset-password', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ token, password: 'brandnew123' }),
    })
    expect(reset.status).toBe(200)
  })
})

describe('forgot-password in production', () => {
  it('returns 503 without leaking reset_token when no provider is configured', async () => {
    await register('prod-reset@example.com')
    const res = await app.request(
      '/api/auth/local/forgot-password',
      { method: 'POST', headers: json, body: JSON.stringify({ email: 'prod-reset@example.com' }) },
      { APP_ENV: 'production' }
    )
    const text = await res.text()
    expect(res.status).toBe(503)
    expect(text).toContain('email_provider_unconfigured')
    expect(text).not.toContain('reset_token')
  })

  it('sends via Resend when configured and does not leak the token', async () => {
    await register('prod-send@example.com')
    const realFetch = globalThis.fetch
    let sent: any = null
    globalThis.fetch = (async (url: string, init: any) => {
      sent = { url, body: JSON.parse(init.body) }
      return new Response('{}', { status: 200 })
    }) as any
    try {
      const res = await app.request(
        '/api/auth/local/forgot-password',
        { method: 'POST', headers: json, body: JSON.stringify({ email: 'prod-send@example.com' }) },
        { APP_ENV: 'production', RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.c' }
      )
      expect(res.status).toBe(200)
      expect(((await res.json()) as any).data.reset_token).toBeUndefined()
      expect(sent.url).toBe('https://api.resend.com/emails')
      expect(sent.body.to).toEqual(['prod-send@example.com'])
    } finally {
      globalThis.fetch = realFetch
    }
  })
})

describe('KvRateLimitStore', () => {
  it('limits within a window', async () => {
    const mem = new Map<string, string>()
    const store = new KvRateLimitStore({
      get: async (k) => mem.get(k) ?? null,
      put: async (k, v) => void mem.set(k, v),
    })
    expect((await store.consume('k', 2, 60_000, 1000)).allowed).toBe(true)
    expect((await store.consume('k', 2, 60_000, 1001)).allowed).toBe(true)
    expect((await store.consume('k', 2, 60_000, 1002)).allowed).toBe(false)
    expect((await store.consume('k', 2, 60_000, 70_000)).allowed).toBe(true)
  })
})
