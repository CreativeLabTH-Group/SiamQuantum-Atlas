import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import { hashToken } from '../lib/apiTokens'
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

beforeEach(() => {
  resetRateLimitsForTest()
})

async function registerUser(prefix = 'user', makeAdmin = false) {
  seq += 1
  const email = `${prefix}-${Date.now()}-${seq}@example.com`
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.7.${Math.floor(seq / 250)}.${(seq % 250) + 1}`,
    },
    body: JSON.stringify({ email, password: 'testpass123', display_name: `${prefix}-name` }),
  })
  expect(res.status).toBe(201)
  const body = (await res.json()) as any
  const userId = body.data.user.id as string
  if (makeAdmin) {
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [userId])
  }
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  return { cookie, userId, email }
}

function issueToken(
  cookie: string,
  options: { name?: string; scopes?: string[]; expiresInDays?: number } = {}
) {
  return app.request('/api/tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      name: options.name ?? 'Test token',
      scopes: options.scopes ?? ['read'],
      expiresInDays: options.expiresInDays ?? 90,
    }),
  })
}

function bearer(token: string, extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${token}`, ...extra }
}

describe('personal access tokens', () => {
  it('creates a token once and never returns its secret or hash from list', async () => {
    const user = await registerUser('token-create')
    const res = await issueToken(user.cookie, {
      name: 'CI dataset publisher',
      scopes: ['read', 'datasets:write'],
    })
    expect(res.status).toBe(201)
    const body = (await res.json()) as any
    expect(body.ok).toBe(true)
    const token = body.data.token as string
    expect(token).toMatch(/^sqa_pat_[A-Za-z0-9]{8}_[A-Za-z0-9_-]{43}$/)
    expect(body.data.prefix).toBe(token.split('_')[2])
    expect(body.data.name).toBe('CI dataset publisher')
    expect(body.data.scopes).toEqual(['read', 'datasets:write'])
    expect(body.data.token_hash).toBeUndefined()
    expect(body.data.status).toBe('active')

    const stored = database
      .query('SELECT token_hash FROM api_tokens WHERE id = ?')
      .get(body.data.id) as { token_hash: string }
    expect(stored.token_hash).toBe(await hashToken(token))
    expect(stored.token_hash).not.toBe(token)

    const listRes = await app.request('/api/tokens', {
      headers: { Cookie: user.cookie },
    })
    expect(listRes.status).toBe(200)
    const listText = await listRes.text()
    expect(listText).not.toContain(token)
    expect(listText).not.toContain(stored.token_hash)
    const listBody = JSON.parse(listText) as any
    expect(listBody.data.tokens).toHaveLength(1)
    const listed = listBody.data.tokens[0]
    expect(listed.id).toBe(body.data.id)
    expect(listed.prefix).toBe(body.data.prefix)
    expect(listed.token).toBeUndefined()
    expect(listed.token_hash).toBeUndefined()
    expect(listed.scopes).toEqual(['read', 'datasets:write'])
    expect(listed.status).toBe('active')
  })

  it('authenticates bearer tokens on scoped writes and rejects missing scopes', async () => {
    const user = await registerUser('token-scope')
    const readRes = await issueToken(user.cookie, { name: 'read only', scopes: ['read'] })
    const readBody = (await readRes.json()) as any
    const readToken = readBody.data.token as string

    const writeRes = await issueToken(user.cookie, {
      name: 'dataset writer',
      scopes: ['datasets:write'],
    })
    const writeBody = (await writeRes.json()) as any
    const writeToken = writeBody.data.token as string

    const meRes = await app.request('/api/auth/me', {
      headers: bearer(writeToken),
    })
    expect(meRes.status).toBe(200)
    const meBody = (await meRes.json()) as any
    expect(meBody.data.user.id).toBe(user.userId)
    expect(meBody.data.user.email).toBe(user.email)

    const datasetPayload = JSON.stringify({
      title: 'PAT dataset',
      domain: 'quantum-circuits',
      license: 'MIT',
      visibility: 'public',
    })
    const deniedRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...bearer(readToken) },
      body: datasetPayload,
    })
    expect(deniedRes.status).toBe(403)
    const deniedBody = (await deniedRes.json()) as any
    expect(deniedBody.error.code).toBe('insufficient_scope')

    const allowedRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...bearer(writeToken) },
      body: datasetPayload,
    })
    expect(allowedRes.status).toBe(201)
    const allowedBody = (await allowedRes.json()) as any
    expect(allowedBody.data.dataset.owner.id).toBe(user.userId)
  })

  it('rejects malformed, wrong-secret, expired, and revoked tokens with 401', async () => {
    const user = await registerUser('token-invalid')

    const malformed = await app.request('/api/auth/me', {
      headers: { Authorization: 'Bearer not-a-real-token', Cookie: user.cookie },
    })
    expect(malformed.status).toBe(401)
    expect(((await malformed.json()) as any).error.code).toBe('token_invalid')

    const created = await issueToken(user.cookie, { name: 'wrong secret', scopes: ['read'] })
    const createdBody = (await created.json()) as any
    const token = createdBody.data.token as string
    const replacement = token.endsWith('A') ? 'B' : 'A'
    const wrongSecret = `${token.slice(0, -1)}${replacement}`
    const wrongRes = await app.request('/api/auth/me', {
      headers: bearer(wrongSecret, { Cookie: user.cookie }),
    })
    expect(wrongRes.status).toBe(401)
    expect(((await wrongRes.json()) as any).error.code).toBe('token_invalid')

    const expiredRes = await issueToken(user.cookie, { name: 'expired', scopes: ['read'] })
    const expiredBody = (await expiredRes.json()) as any
    database.run('UPDATE api_tokens SET expires_at = ? WHERE id = ?', [
      new Date(Date.now() - 60_000).toISOString(),
      expiredBody.data.id,
    ])
    const expiredUse = await app.request('/api/auth/me', {
      headers: bearer(expiredBody.data.token),
    })
    expect(expiredUse.status).toBe(401)
    expect(((await expiredUse.json()) as any).error.code).toBe('token_invalid')

    const revokedRes = await issueToken(user.cookie, { name: 'revoked', scopes: ['read'] })
    const revokedBody = (await revokedRes.json()) as any
    const deleteRes = await app.request(`/api/tokens/${revokedBody.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: user.cookie },
    })
    expect(deleteRes.status).toBe(200)
    const deleteBody = (await deleteRes.json()) as any
    expect(deleteBody.data.token.status).toBe('revoked')
    expect(deleteBody.data.token.revoked_at).toBeTruthy()

    const revokedUse = await app.request('/api/auth/me', {
      headers: bearer(revokedBody.data.token),
    })
    expect(revokedUse.status).toBe(401)
    expect(((await revokedUse.json()) as any).error.code).toBe('token_invalid')
  })

  it('never grants admin routes to tokens, even for admin users', async () => {
    const admin = await registerUser('token-admin', true)
    const created = await issueToken(admin.cookie, { scopes: ['read', 'datasets:write'] })
    const token = ((await created.json()) as any).data.token as string

    const viaToken = await app.request('/api/admin/datasets', {
      headers: bearer(token),
    })
    expect(viaToken.status).toBe(403)
    expect(((await viaToken.json()) as any).error.code).toBe('token_admin_forbidden')

    const viaCookie = await app.request('/api/admin/datasets', {
      headers: { Cookie: admin.cookie },
    })
    expect(viaCookie.status).toBe(200)
  })

  it('rejects token-authenticated management calls on /api/tokens', async () => {
    const user = await registerUser('token-manage')
    const created = await issueToken(user.cookie, { name: 'manager', scopes: ['read'] })
    const createdBody = (await created.json()) as any
    const token = createdBody.data.token as string

    const listRes = await app.request('/api/tokens', { headers: bearer(token) })
    expect(listRes.status).toBe(403)
    expect(((await listRes.json()) as any).error.code).toBe('token_cannot_manage_tokens')

    const createRes = await app.request('/api/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...bearer(token) },
      body: JSON.stringify({ name: 'nested', scopes: ['read'], expiresInDays: 90 }),
    })
    expect(createRes.status).toBe(403)
    expect(((await createRes.json()) as any).error.code).toBe('token_cannot_manage_tokens')

    const deleteRes = await app.request(`/api/tokens/${createdBody.data.id}`, {
      method: 'DELETE',
      headers: bearer(token),
    })
    expect(deleteRes.status).toBe(403)
    expect(((await deleteRes.json()) as any).error.code).toBe('token_cannot_manage_tokens')
  })

  it('rejects tokens on user write routes that have no scope', async () => {
    const user = await registerUser('token-unscoped')
    const created = await issueToken(user.cookie, {
      scopes: ['read', 'datasets:write', 'submissions:write', 'notebooks:write', 'models:write', 'discussions:write'],
    })
    const token = ((await created.json()) as any).data.token as string

    const profileRes = await app.request('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...bearer(token) },
      body: JSON.stringify({ display_name: 'Token edit' }),
    })
    expect(profileRes.status).toBe(403)
    expect(((await profileRes.json()) as any).error.code).toBe('token_forbidden')

    const teamRes = await app.request('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...bearer(token) },
      body: JSON.stringify({ name: 'Token team' }),
    })
    expect(teamRes.status).toBe(403)
    expect(((await teamRes.json()) as any).error.code).toBe('token_forbidden')

    const accountRes = await app.request('/api/auth/account', {
      method: 'DELETE',
      headers: bearer(token),
    })
    expect(accountRes.status).toBe(403)
    expect(((await accountRes.json()) as any).error.code).toBe('token_forbidden')
  })

  it('allows at most 10 active tokens per user', async () => {
    const user = await registerUser('token-limit')
    for (let index = 0; index < 10; index += 1) {
      const res = await issueToken(user.cookie, {
        name: `token-${index}`,
        scopes: ['read'],
      })
      expect(res.status).toBe(201)
    }

    const eleventh = await issueToken(user.cookie, { name: 'token-11', scopes: ['read'] })
    expect([409, 422]).toContain(eleventh.status)
    expect(((await eleventh.json()) as any).error.code).toBe('token_limit_reached')

    const listRes = await app.request('/api/tokens', { headers: { Cookie: user.cookie } })
    const listBody = (await listRes.json()) as any
    const active = listBody.data.tokens.filter((entry: any) => entry.status === 'active')
    expect(active).toHaveLength(10)

    const revokedId = active[0].id as string
    const revokeRes = await app.request(`/api/tokens/${revokedId}`, {
      method: 'DELETE',
      headers: { Cookie: user.cookie },
    })
    expect(revokeRes.status).toBe(200)
    const replacement = await issueToken(user.cookie, { name: 'token-replacement', scopes: ['read'] })
    expect(replacement.status).toBe(201)
  })

  it('revokes all tokens on password reset', async () => {
    const user = await registerUser('token-reset')
    const created = await issueToken(user.cookie, { name: 'reset me', scopes: ['read'] })
    const createdBody = (await created.json()) as any
    const token = createdBody.data.token as string

    const forgotRes = await app.request('/api/auth/local/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email }),
    })
    expect(forgotRes.status).toBe(200)
    const forgotBody = (await forgotRes.json()) as any
    const resetToken = forgotBody.data.reset_token as string

    const resetRes = await app.request('/api/auth/local/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, password: 'newpass456' }),
    })
    expect(resetRes.status).toBe(200)

    const useToken = await app.request('/api/auth/me', {
      headers: bearer(token),
    })
    expect(useToken.status).toBe(401)
    expect(((await useToken.json()) as any).error.code).toBe('token_invalid')

    const stored = database
      .query('SELECT revoked_at FROM api_tokens WHERE id = ?')
      .get(createdBody.data.id) as { revoked_at: string | null }
    expect(stored.revoked_at).toBeTruthy()
  })

  it('rate limits each token to 120 requests per minute with Retry-After', async () => {
    const user = await registerUser('token-rate')
    const created = await issueToken(user.cookie, { name: 'rate limit', scopes: ['read'] })
    const token = ((await created.json()) as any).data.token as string
    expect(created.status).toBe(201)

    for (let index = 0; index < 120; index += 1) {
      const res = await app.request('/api/auth/me', { headers: bearer(token) })
      expect(res.status).toBe(200)
    }

    const blocked = await app.request('/api/auth/me', { headers: bearer(token) })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    const body = (await blocked.json()) as any
    expect(body.ok).toBe(false)
    expect(body.data).toBeNull()
    expect(body.error.code).toBe('rate_limited')

    const otherTokenRes = await issueToken(user.cookie, { name: 'separate limit', scopes: ['read'] })
    const otherToken = ((await otherTokenRes.json()) as any).data.token as string
    const otherRes = await app.request('/api/auth/me', { headers: bearer(otherToken) })
    expect(otherRes.status).toBe(200)
  })

  it('validates payloads, supports default expiry, and scopes revocation to the owner', async () => {
    const owner = await registerUser('token-owner')
    const other = await registerUser('token-other')

    const invalidName = await issueToken(owner.cookie, { name: '', scopes: ['read'] })
    expect(invalidName.status).toBe(422)
    const invalidScopes = await issueToken(owner.cookie, { scopes: [] })
    expect(invalidScopes.status).toBe(422)
    const invalidScope = await issueToken(owner.cookie, { scopes: ['admin'] })
    expect(invalidScope.status).toBe(422)
    const invalidExpiry = await issueToken(owner.cookie, { expiresInDays: 10 })
    expect(invalidExpiry.status).toBe(422)

    const defaultExpiryRes = await app.request('/api/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({ name: 'default expiry', scopes: ['read'] }),
    })
    expect(defaultExpiryRes.status).toBe(201)
    const defaultExpiryBody = (await defaultExpiryRes.json()) as any
    const days = Math.round(
      (Date.parse(defaultExpiryBody.data.expires_at) - Date.parse(defaultExpiryBody.data.created_at)) /
        86_400_000
    )
    expect(days).toBe(90)

    const otherDelete = await app.request(`/api/tokens/${defaultExpiryBody.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: other.cookie },
    })
    expect(otherDelete.status).toBe(404)
    expect(((await otherDelete.json()) as any).error.code).toBe('token_not_found')

    const stillWorks = await app.request('/api/auth/me', {
      headers: bearer(defaultExpiryBody.data.token),
    })
    expect(stillWorks.status).toBe(200)
  })
})
