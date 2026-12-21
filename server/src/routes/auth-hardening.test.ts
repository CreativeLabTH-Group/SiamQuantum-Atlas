import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import { hashToken } from '../lib/apiTokens'
import { resetRateLimitsForTest } from '../lib/rateLimit'

const database = new Database(':memory:')
const json = { 'Content-Type': 'application/json' }

beforeAll(() => {
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

beforeEach(() => {
  resetRateLimitsForTest()
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
})

async function register(email: string, ip = '10.20.0.1') {
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: { ...json, 'x-forwarded-for': ip },
    body: JSON.stringify({ email, password: 'testpass123' }),
  })
  expect(res.status).toBe(201)
  const body = (await res.json()) as any
  return {
    cookie: res.headers.get('set-cookie')!.split(';')[0]!,
    userId: body.data.user.id as string,
    email,
  }
}

describe('CORS and CSRF origin enforcement', () => {
  const loginBody = JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password' })

  it('rejects foreign Origin on mutating requests with csrf_origin_denied', async () => {
    const res = await app.request('/api/auth/local/login', {
      method: 'POST',
      headers: { ...json, Origin: 'https://evil.example' },
      body: loginBody,
    })
    expect(res.status).toBe(403)
    const body = (await res.json()) as any
    expect(body.error.code).toBe('csrf_origin_denied')
    expect(res.headers.get('access-control-allow-origin')).toBeNull()

    const corsRes = await app.request('/api/auth/me', {
      headers: { Origin: 'https://evil.example' },
    })
    expect(corsRes.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('allows same-origin HTTPS requests in production', async () => {
    const res = await app.request(
      'https://atlas.example.com/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'https://atlas.example.com' },
        body: loginBody,
      },
      { APP_ENV: 'production' }
    )
    expect(res.status).toBe(401)

    const corsRes = await app.request(
      'https://atlas.example.com/api/auth/me',
      { headers: { Origin: 'https://atlas.example.com' } },
      { APP_ENV: 'production' }
    )
    expect(corsRes.status).toBe(200)
    expect(corsRes.headers.get('access-control-allow-origin')).toBe('https://atlas.example.com')
  })

  it('allows explicit ALLOWED_ORIGINS in production', async () => {
    const res = await app.request(
      'https://api.atlas.example/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'https://app.atlas.example' },
        body: loginBody,
      },
      { APP_ENV: 'production', ALLOWED_ORIGINS: 'https://app.atlas.example, https://other.example' }
    )
    expect(res.status).toBe(401)
    expect(res.headers.get('access-control-allow-origin')).toBe('https://app.atlas.example')

    const corsRes = await app.request(
      'https://api.atlas.example/api/auth/me',
      { headers: { Origin: 'https://other.example' } },
      { APP_ENV: 'production', ALLOWED_ORIGINS: 'https://app.atlas.example, https://other.example' }
    )
    expect(corsRes.status).toBe(200)
    expect(corsRes.headers.get('access-control-allow-origin')).toBe('https://other.example')
  })

  it('allows APP_URL origin in production for CORS and mutating requests', async () => {
    const res = await app.request(
      'https://api.atlas.example/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'https://atlas.example.com' },
        body: loginBody,
      },
      { APP_ENV: 'production', APP_URL: 'https://atlas.example.com/app/welcome' }
    )
    expect(res.status).toBe(401)
    expect(res.headers.get('access-control-allow-origin')).toBe('https://atlas.example.com')

    const corsRes = await app.request(
      'https://api.atlas.example/api/auth/me',
      { headers: { Origin: 'https://atlas.example.com' } },
      { APP_ENV: 'production', APP_URL: 'https://atlas.example.com/app/welcome' }
    )
    expect(corsRes.status).toBe(200)
    expect(corsRes.headers.get('access-control-allow-origin')).toBe('https://atlas.example.com')
  })

  it('ignores invalid APP_URL values in production', async () => {
    const res = await app.request(
      'https://api.atlas.example/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'https://atlas.example.com' },
        body: loginBody,
      },
      { APP_ENV: 'production', APP_URL: 'not a valid url' }
    )
    expect(res.status).toBe(403)
    expect(((await res.json()) as any).error.code).toBe('csrf_origin_denied')
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('does not allow localhost defaults in production unless same-origin', async () => {
    const res = await app.request(
      'https://api.atlas.example/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'http://localhost:4321' },
        body: loginBody,
      },
      { APP_ENV: 'production' }
    )
    expect(res.status).toBe(403)
    expect(((await res.json()) as any).error.code).toBe('csrf_origin_denied')

    const sameOrigin = await app.request(
      'http://localhost:4321/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'http://localhost:4321' },
        body: loginBody,
      },
      { APP_ENV: 'production' }
    )
    expect(sameOrigin.status).toBe(401)
  })

  it('allows localhost defaults in non-production and missing Origin', async () => {
    const localhost = await app.request(
      'https://api.atlas.example/api/auth/local/login',
      {
        method: 'POST',
        headers: { ...json, Origin: 'http://localhost:4321' },
        body: loginBody,
      },
      { APP_ENV: 'development' }
    )
    expect(localhost.status).toBe(401)

    const missing = await app.request(
      'https://atlas.example.com/api/auth/local/login',
      { method: 'POST', headers: json, body: loginBody },
      { APP_ENV: 'production' }
    )
    expect(missing.status).toBe(401)
  })
})

describe('forgot-password hardening', () => {
  it('never returns reset_token in production and cleans up the token row when provider is missing', async () => {
    const user = await register('prod-missing-flow@example.com')
    const res = await app.request(
      '/api/auth/local/forgot-password',
      {
        method: 'POST',
        headers: { ...json, 'x-forwarded-for': '10.20.1.1' },
        body: JSON.stringify({ email: user.email }),
      },
      { APP_ENV: 'production' }
    )
    const text = await res.text()
    expect(res.status).toBe(503)
    expect(text).not.toContain('reset_token')
    expect((JSON.parse(text) as any).error.code).toBe('email_provider_unconfigured')
    const rows = database
      .query('SELECT token FROM password_reset_tokens WHERE user_id = ?')
      .all(user.userId)
    expect(rows).toHaveLength(0)
  })

  it('uses /login?mode=reset&token=... in the reset email and hides the token in production', async () => {
    const user = await register('prod-link@example.com')
    const realFetch = globalThis.fetch
    const captured: { url: string; body: any } = { url: '', body: {} }
    globalThis.fetch = (async (input: any, init?: any) => {
      captured.url = String(input)
      captured.body = JSON.parse(String(init?.body ?? '{}'))
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    try {
      const res = await app.request(
        '/api/auth/local/forgot-password',
        {
          method: 'POST',
          headers: { ...json, 'x-forwarded-for': '10.20.2.1' },
          body: JSON.stringify({ email: user.email }),
        },
        {
          APP_ENV: 'production',
          RESEND_API_KEY: 'test-key',
          EMAIL_FROM: 'Atlas <no-reply@example.com>',
          APP_URL: 'https://atlas.example.com/',
        }
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as any
      expect(body.data.reset_token).toBeUndefined()
      expect(captured.url).toBe('https://api.resend.com/emails')
      const text = captured.body.text as string
      const match = /https?:\/\/\S+/.exec(text)
      expect(match).not.toBeNull()
      const link = new URL(match![0])
      expect(link.origin).toBe('https://atlas.example.com')
      expect(link.pathname).toBe('/login')
      expect(link.searchParams.get('mode')).toBe('reset')
      const token = link.searchParams.get('token')
      expect(token).toBeTruthy()
      const row = database
        .query('SELECT token FROM password_reset_tokens WHERE user_id = ?')
        .get(user.userId) as { token: string }
      expect(row.token).toBe(await hashToken(token!))
    } finally {
      globalThis.fetch = realFetch
    }
  })

  it('falls back to the request origin when APP_URL is missing', async () => {
    const user = await register('prod-fallback-url@example.com')
    const realFetch = globalThis.fetch
    let capturedText = ''
    globalThis.fetch = (async (_input: any, init?: any) => {
      capturedText = JSON.parse(String(init?.body ?? '{}')).text as string
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    try {
      const res = await app.request(
        'https://atlas.example.com/api/auth/local/forgot-password',
        {
          method: 'POST',
          headers: { ...json, 'x-forwarded-for': '10.20.3.1' },
          body: JSON.stringify({ email: user.email }),
        },
        {
          APP_ENV: 'production',
          RESEND_API_KEY: 'test-key',
          EMAIL_FROM: 'Atlas <no-reply@example.com>',
        }
      )
      expect(res.status).toBe(200)
      const match = /https?:\/\/\S+/.exec(capturedText)
      expect(match).not.toBeNull()
      const link = new URL(match![0])
      expect(link.origin).toBe('https://atlas.example.com')
      expect(link.pathname).toBe('/login')
      expect(link.searchParams.get('mode')).toBe('reset')
    } finally {
      globalThis.fetch = realFetch
    }
  })
})

describe('auth rate limiting', () => {
  it('limits forgot-password to 5 requests per 15 minutes per IP', async () => {
    for (let index = 0; index < 5; index += 1) {
      const res = await app.request('/api/auth/local/forgot-password', {
        method: 'POST',
        headers: { ...json, 'x-forwarded-for': '10.30.0.1' },
        body: JSON.stringify({ email: `missing-ip-${index}@example.com` }),
      })
      expect(res.status).toBe(200)
    }
    const blocked = await app.request('/api/auth/local/forgot-password', {
      method: 'POST',
      headers: { ...json, 'x-forwarded-for': '10.30.0.1' },
      body: JSON.stringify({ email: 'missing-ip-6@example.com' }),
    })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(((await blocked.json()) as any).error.code).toBe('rate_limited')
  })

  it('limits forgot-password to 5 requests per 15 minutes per normalized email across IPs', async () => {
    const user = await register('rate-email@example.com', '10.30.1.1')
    const variants = [
      'Rate-Email@Example.com',
      ' rate-email@example.com ',
      'RATE-EMAIL@EXAMPLE.COM',
      'rate-email@Example.com',
      'rate-email@example.com',
    ]
    for (let index = 0; index < 5; index += 1) {
      const res = await app.request('/api/auth/local/forgot-password', {
        method: 'POST',
        headers: { ...json, 'x-forwarded-for': `10.30.2.${index + 1}` },
        body: JSON.stringify({ email: variants[index] }),
      })
      expect(res.status).toBe(200)
    }
    const blocked = await app.request('/api/auth/local/forgot-password', {
      method: 'POST',
      headers: { ...json, 'x-forwarded-for': '10.30.2.99' },
      body: JSON.stringify({ email: user.email.toUpperCase() }),
    })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(((await blocked.json()) as any).error.code).toBe('rate_limited')
  })

  it('limits google sign-in to 20 requests per 10 minutes per IP', async () => {
    for (let index = 0; index < 20; index += 1) {
      const res = await app.request(
        '/api/auth/google',
        {
          method: 'POST',
          headers: { ...json, 'x-forwarded-for': '10.40.0.1' },
          body: JSON.stringify({ credential: 'x'.repeat(32) }),
        },
        { GOOGLE_CLIENT_ID: '' }
      )
      expect(res.status).toBe(503)
    }
    const blocked = await app.request(
      '/api/auth/google',
      {
        method: 'POST',
        headers: { ...json, 'x-forwarded-for': '10.40.0.1' },
        body: JSON.stringify({ credential: 'x'.repeat(32) }),
      },
      { GOOGLE_CLIENT_ID: '' }
    )
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(((await blocked.json()) as any).error.code).toBe('rate_limited')
  })

  it('uses the bound RATE_LIMIT_KV namespace for forgot-password limits', async () => {
    const kvData = new Map<string, string>()
    const res = await app.request(
      '/api/auth/local/forgot-password',
      {
        method: 'POST',
        headers: { ...json, 'x-forwarded-for': '10.50.0.1' },
        body: JSON.stringify({ email: 'kv-missing@example.com' }),
      },
      {
        RATE_LIMIT_KV: {
          get: async (key: string) => kvData.get(key) ?? null,
          put: async (key: string, value: string) => {
            kvData.set(key, value)
          },
        },
      }
    )
    expect(res.status).toBe(200)
    const keys = [...kvData.keys()]
    expect(keys.some((key) => key.includes('auth-forgot-password-ip'))).toBe(true)
    expect(keys.some((key) => key.includes('auth-forgot-password-email'))).toBe(true)
  })
})

describe('legacy plaintext session tokens', () => {
  it('rejects unhashed local_sessions rows', async () => {
    const user = await register('plaintext-session@example.com')
    database
      .query(
        'INSERT INTO local_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
      )
      .run(
        'legacy-plaintext-token',
        user.userId,
        new Date().toISOString(),
        new Date(Date.now() + 1e9).toISOString()
      )
    const res = await app.request('/api/auth/me', {
      headers: { cookie: 'sq_local_session=legacy-plaintext-token' },
    })
    expect(res.status).toBe(200)
    expect(((await res.json()) as any).data.user).toBeNull()
  })
})

describe('500 error sanitization', () => {
  it('does not leak raw error details in production', async () => {
    const secret = 'SQLITE_ERROR: near "SELECT": secret_sqlite_detail_xyz'
    const throwingDb = {
      prepare() {
        throw new Error(secret)
      },
    }
    const res = await app.request(
      '/api/auth/me',
      { headers: { cookie: 'sq_local_session=some-session-token' } },
      { APP_ENV: 'production', DB: throwingDb }
    )
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(text).not.toContain('secret_sqlite_detail_xyz')
    expect(text).not.toContain('SQLITE_ERROR')
    const body = JSON.parse(text) as any
    expect(body.ok).toBe(false)
    expect(body.data).toBeNull()
    expect(body.error.code).toBe('internal_error')
    expect(body.error.message).toBe('Internal server error')
  })
})
