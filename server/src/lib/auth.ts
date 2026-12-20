import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { getSql, type AppContext } from '../db/client'
import { fail, nowIso } from './http'
import { SCOPES, TOKEN_REGEX, hashToken, timingSafeEqualHex, type Scope } from './apiTokens'
import { enforceRateLimit } from './rateLimit'

export const SESSION_COOKIE = 'sq_local_session'
const SESSION_DAYS = 30
const LAST_SEEN_THROTTLE_MS = 5 * 60_000
const PBKDF2_ITERATIONS = 100_000
const LEGACY_PBKDF2_ITERATIONS = 120_000

export interface LocalUser {
  id: string
  email: string
  password_salt: string
  password_hash: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  website_url: string | null
  organization: string | null
  focus: string | null
  citation: string | null
  handle: string | null
  banner_variant: string | null
  last_seen_at: string | null
  role: string
  created_at: string
  updated_at: string
}

function derivePassword(password: string, salt: string, iterations: number): string {
  return pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex')
}

function matchesHash(expected: string, actual: string): boolean {
  const a = new Uint8Array(Buffer.from(expected, 'utf8'))
  const b = new Uint8Array(Buffer.from(actual, 'utf8'))
  return a.length === b.length && timingSafeEqual(a, b)
}

export function hashPassword(password: string, salt: string): string {
  return derivePassword(password, salt, PBKDF2_ITERATIONS)
}

export function verifyPassword(password: string, user: LocalUser): boolean {
  if (matchesHash(derivePassword(password, user.password_salt, PBKDF2_ITERATIONS), user.password_hash)) {
    return true
  }

  try {
    return matchesHash(
      derivePassword(password, user.password_salt, LEGACY_PBKDF2_ITERATIONS),
      user.password_hash
    )
  } catch {
    return false
  }
}

export function newSalt(): string {
  return randomBytes(16).toString('hex')
}

export function newUserId(): string {
  return randomBytes(16).toString('hex')
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function profilePayload(user: LocalUser) {
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    avatar_url: user.avatar_url,
    bio: user.bio,
    website_url: user.website_url,
    organization: user.organization,
    focus: user.focus,
    citation: user.citation,
    handle: user.handle ?? null,
    banner_variant: user.banner_variant ?? null,
    role: user.role || 'user',
    created_at: user.created_at,
    updated_at: user.updated_at,
  }
}

type ApiTokenAuthRow = {
  id: string
  user_id: string
  prefix: string
  token_hash: string
  scopes: string
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
}

const TOKEN_LAST_USED_THROTTLE_MS = 60_000
const TOKEN_RATE_LIMIT = 120
const TOKEN_RATE_WINDOW_MS = 60_000

function tokenInvalid(c: AppContext): Response {
  return fail(c, 401, 'token_invalid', 'Personal access token is invalid, expired, or revoked.')
}

function parseStoredScopes(raw: string): Scope[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.filter(
    (value): value is Scope =>
      typeof value === 'string' && (SCOPES as readonly string[]).includes(value)
  )
}

export async function resolveAuth(c: AppContext): Promise<LocalUser | null | Response> {
  if (c.get('authResolved')) {
    return (c.get('authUser') as LocalUser | null | undefined) ?? null
  }

  const authHeader = c.req.header('authorization')
  if (authHeader && authHeader.trim()) {
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
    const rawToken = bearerMatch?.[1]?.trim() ?? ''
    const tokenMatch = TOKEN_REGEX.exec(rawToken)
    const prefix = tokenMatch?.[1]
    if (!bearerMatch || !tokenMatch || !prefix) return tokenInvalid(c)

    const sql = getSql(c)
    const [tokenRow] = await sql<ApiTokenAuthRow[]>`
      SELECT id, user_id, prefix, token_hash, scopes, expires_at, last_used_at, revoked_at
      FROM api_tokens
      WHERE prefix = ${prefix}
      LIMIT 1
    `
    if (!tokenRow || tokenRow.revoked_at) return tokenInvalid(c)
    const expiresMs = Date.parse(tokenRow.expires_at)
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) return tokenInvalid(c)
    const computedHash = await hashToken(rawToken)
    if (!timingSafeEqualHex(tokenRow.token_hash, computedHash)) return tokenInvalid(c)

    const [user] = await sql<LocalUser[]>`
      SELECT * FROM local_users WHERE id = ${tokenRow.user_id} LIMIT 1
    `
    if (!user) return tokenInvalid(c)

    const limited = await enforceRateLimit(
      c,
      `api-token:${tokenRow.id}`,
      TOKEN_RATE_LIMIT,
      TOKEN_RATE_WINDOW_MS,
      'API token rate limit exceeded. Please try again later.'
    )
    if (limited) return limited

    const lastUsed = tokenRow.last_used_at ? Date.parse(tokenRow.last_used_at) : 0
    if (!(Date.now() - lastUsed < TOKEN_LAST_USED_THROTTLE_MS)) {
      const usedAt = nowIso()
      await sql`UPDATE api_tokens SET last_used_at = ${usedAt} WHERE id = ${tokenRow.id}`
    }

    c.set('authResolved', true)
    c.set('authMethod', 'token')
    c.set('tokenScopes', parseStoredScopes(tokenRow.scopes))
    c.set('tokenId', tokenRow.id)
    c.set('authUser', user)
    return user
  }

  const sql = getSql(c)
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) {
    c.set('authResolved', true)
    c.set('authUser', null)
    return null
  }
  const tokenHash = await hashToken(token)
  const rows = await sql<LocalUser[]>`
    SELECT u.*
    FROM local_sessions s
    JOIN local_users u ON u.id = s.user_id
    WHERE s.token = ${tokenHash}
      AND (s.expires_at IS NULL OR s.expires_at > ${new Date().toISOString()})
    LIMIT 1
  `
  const user = rows[0] ?? null
  if (!user) {
    c.set('authResolved', true)
    c.set('authUser', null)
    return null
  }
  const last = user.last_seen_at ? Date.parse(user.last_seen_at) : 0
  if (!(Date.now() - last < LAST_SEEN_THROTTLE_MS)) {
    const seen = nowIso()
    user.last_seen_at = seen
    await sql`UPDATE local_users SET last_seen_at = ${seen} WHERE id = ${user.id}`
  }
  c.set('authResolved', true)
  c.set('authMethod', 'cookie')
  c.set('authUser', user)
  return user
}

export async function currentUser(c: AppContext): Promise<LocalUser | null> {
  const auth = await resolveAuth(c)
  if (auth instanceof Response) return null
  return auth
}

export async function requireUser(c: AppContext): Promise<LocalUser | Response> {
  const user = await resolveAuth(c)
  if (user instanceof Response) return user
  if (!user) return fail(c, 401, 'auth_required', 'Login is required for this action.')
  return user
}

export async function requireAdmin(c: AppContext): Promise<LocalUser | Response> {
  const user = await resolveAuth(c)
  if (user instanceof Response) return user
  if (!user) return fail(c, 401, 'auth_required', 'Login is required for this action.')
  if (c.get('authMethod') === 'token') {
    return fail(c, 403, 'token_admin_forbidden', 'Personal access tokens cannot access admin endpoints.')
  }
  if (user.role !== 'admin') return fail(c, 403, 'admin_required', 'Admin access is required.')
  return user
}

export async function requireScope(c: AppContext, scope: Scope): Promise<Response | null> {
  const user = await resolveAuth(c)
  if (user instanceof Response) return user
  if (!user) return fail(c, 401, 'auth_required', 'Login is required for this action.')
  if (c.get('authMethod') === 'token') {
    const scopes = c.get('tokenScopes') ?? []
    if (!scopes.includes(scope)) {
      return fail(
        c,
        403,
        'insufficient_scope',
        `Personal access token is missing the required scope: ${scope}.`
      )
    }
  }
  return null
}

export async function requireCookieAuth(
  c: AppContext,
  tokenDeniedCode: 'token_forbidden' | 'token_cannot_manage_tokens' = 'token_forbidden'
): Promise<LocalUser | Response> {
  const user = await resolveAuth(c)
  if (user instanceof Response) return user
  if (!user) return fail(c, 401, 'auth_required', 'Login is required for this action.')
  if (c.get('authMethod') === 'token') {
    const message =
      tokenDeniedCode === 'token_cannot_manage_tokens'
        ? 'Personal access tokens cannot manage API tokens.'
        : 'Personal access tokens cannot be used for this endpoint.'
    return fail(c, 403, tokenDeniedCode, message)
  }
  return user
}

export function setSessionCookie(c: AppContext, token: string): void {
  const secure = (c.env?.SESSION_COOKIE_SECURE ?? process.env.SESSION_COOKIE_SECURE) === 'true'
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  })
}

export function clearSessionCookie(c: AppContext): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

export async function createSession(c: AppContext, userId: string): Promise<string> {
  const sql = getSql(c)
  const token = newSessionToken()
  const created = nowIso()
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  await sql`
    INSERT INTO local_sessions (token, user_id, created_at, expires_at)
    VALUES (${await hashToken(token)}, ${userId}, ${created}, ${expires})
  `
  return token
}

export function handleBaseFromEmail(email: string): string {
  let base = (email.split('@')[0] ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '')
  if (base.length < 3) base = (base + 'user').slice(0, Math.max(4, base.length))
  return base.slice(0, 24)
}

export async function allocateHandle(c: AppContext, email: string): Promise<string> {
  const sql = getSql(c)
  const base = handleBaseFromEmail(email)
  let candidate = base
  for (let n = 2; n < 10_000; n++) {
    const rows = await sql<{ id: string }[]>`SELECT id FROM local_users WHERE handle = ${candidate} LIMIT 1`
    if (!rows[0]) return candidate
    candidate = `${base}-${n}`
  }
  return `${base}-${randomBytes(4).toString('hex')}`
}
