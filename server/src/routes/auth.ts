import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import {
  allocateHandle,
  clearSessionCookie,
  createSession,
  currentUser,
  hashPassword,
  newSalt,
  newUserId,
  profilePayload,
  requireCookieAuth,
  requireScope,
  requireUser,
  setSessionCookie,
  verifyPassword,
  type LocalUser,
} from '../lib/auth'
import { hashToken } from '../lib/apiTokens'
import { isDevFallbackAllowed, isProduction, sendPasswordResetEmail } from '../lib/email'
import { fail, nowIso, ok } from '../lib/http'
import { enforceRateLimit, rateLimitMiddleware } from '../lib/rateLimit'

export const authRoutes = new Hono<AppEnv>()

const FORGOT_PASSWORD_LIMIT = 5
const FORGOT_PASSWORD_WINDOW_MS = 15 * 60_000

const authRateLimit = (prefix: string) =>
  rateLimitMiddleware({
    prefix,
    limit: 10,
    windowMs: 10 * 60_000,
    message: 'Too many authentication attempts. Please try again later.',
  })

const forgotPasswordRateLimit = rateLimitMiddleware({
  prefix: 'auth-forgot-password-ip',
  limit: FORGOT_PASSWORD_LIMIT,
  windowMs: FORGOT_PASSWORD_WINDOW_MS,
  message: 'Too many password reset requests. Please try again later.',
})

const googleRateLimit = rateLimitMiddleware({
  prefix: 'auth-google-ip',
  limit: 20,
  windowMs: 10 * 60_000,
  message: 'Too many Google sign-in attempts. Please try again later.',
})

function errorMessage(
  error: unknown,
  env?: { APP_ENV?: string; NODE_ENV?: string } | null,
  fallback = 'Request failed.'
): string {
  if (isProduction(env)) return fallback
  return error instanceof Error && error.message ? error.message : fallback
}

const credentialsSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
})

const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
})

const resetPasswordSchema = z.object({
  token: z.string().trim().min(10),
  password: z.string().min(6),
})

const avatarUrlSchema = z
  .string()
  .trim()
  .max(400_000)
  .refine(
    (value) =>
      value === '' ||
      /^https?:\/\//i.test(value) ||
      /^\/api\/avatar\/[a-f0-9]{32}\/[A-Za-z0-9._-]+$/i.test(value) ||
      /^data:image\/(?:png|jpe?g|webp);base64,/i.test(value),
    'Avatar must be an HTTP(S) URL, a local avatar URL, or a PNG/JPEG/WebP data URL.'
  )

const profilePatchSchema = z.object({
  display_name: z.string().trim().max(160).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  website_url: z.string().trim().max(500).optional().nullable(),
  avatar_url: avatarUrlSchema.optional().nullable(),
  organization: z.string().trim().max(200).optional().nullable(),
  focus: z.string().trim().max(200).optional().nullable(),
  citation: z.string().trim().max(300).optional().nullable(),
  handle: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{3,30}$/).optional(),
  banner_variant: z.string().trim().max(60).optional().nullable(),
})

function userResponse(user: LocalUser) {
  return {
    user: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      handle: user.handle ?? null,
      banner_variant: user.banner_variant ?? null,
      user_metadata: {},
    },
    profile: profilePayload(user),
  }
}

authRoutes.get('/auth/config', (c) => {
  const googleClientId = c.env?.GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID ?? ''
  return ok(c, {
    enabled: Boolean(googleClientId),
    auth_mode: 'local',
    local_mode: true,
    google_oauth_available: Boolean(googleClientId),
    google_client_id: googleClientId,
    supabase_url: '',
    supabase_publishable_key: '',
  })
})

const googleAuthSchema = z.object({
  credential: z.string().min(20),
})

authRoutes.post('/auth/google', googleRateLimit, async (c) => {
  const sql = getSql(c)
  const clientId = c.env?.GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID
  if (!clientId) return fail(c, 503, 'google_not_configured', 'Google sign-in is not configured.')
  const parsed = googleAuthSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return fail(c, 422, 'validation_failed', 'A Google credential is required.')
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`,
      { signal: AbortSignal.timeout(10_000) }
    )
    if (!res.ok) return fail(c, 401, 'google_invalid', 'Invalid Google credential.')
    const info = (await res.json()) as {
      aud?: string
      email?: string
      email_verified?: string | boolean
      name?: string
      given_name?: string
      picture?: string
    }
    if (info.aud !== clientId) return fail(c, 401, 'google_invalid', 'Google credential audience mismatch.')
    if (!info.email || !(info.email_verified === true || info.email_verified === 'true')) {
      return fail(c, 401, 'google_email_unverified', 'Google account email is not verified.')
    }

    const email = info.email.toLowerCase()
    let [user] = await sql<LocalUser[]>`
      SELECT * FROM local_users WHERE email = ${email} LIMIT 1
    `
    if (!user) {
      const id = newUserId()
      const salt = newSalt()
      const now = nowIso()
      const displayName =
        (info.name ?? info.given_name ?? email.split('@')[0] ?? 'Researcher').trim() || 'Researcher'
      const handle = await allocateHandle(c, email)
      ;[user] = await sql<LocalUser[]>`
        INSERT INTO local_users
          (id, email, password_salt, password_hash, display_name, avatar_url, handle, role, created_at, updated_at)
        VALUES
          (${id}, ${email}, ${salt}, ${hashPassword(newSalt(), salt)}, ${displayName}, ${info.picture ?? null}, ${handle}, 'user', ${now}, ${now})
        RETURNING *
      `
    }
    if (!user) return fail(c, 500, 'google_login_failed', 'Failed to create or load the account.')
    const token = await createSession(c, user.id)
    setSessionCookie(c, token)
    return ok(c, userResponse(user))
  } catch (error) {
    return fail(
      c,
      500,
      'google_login_failed',
      errorMessage(error, c.env, 'Failed to sign in with Google')
    )
  }
})

authRoutes.post('/auth/local/register', authRateLimit('auth-register'), async (c) => {
  const sql = getSql(c)
  try {
    const parsed = credentialsSchema.safeParse(await c.req.json())
    if (!parsed.success) {
      return fail(c, 422, 'validation_failed', 'A valid email and password of at least 6 characters are required.')
    }
    const email = parsed.data.email.toLowerCase()
    const [existing] = await sql<{ id: string }[]>`SELECT id FROM local_users WHERE email = ${email} LIMIT 1`
    if (existing) return fail(c, 409, 'email_exists', 'An account with this email already exists.')

    const role = 'user'
    const id = newUserId()
    const salt = newSalt()
    const now = nowIso()
    const displayName = email.split('@')[0] ?? 'Researcher'
    const handle = await allocateHandle(c, email)
    const [user] = await sql<LocalUser[]>`
      INSERT INTO local_users
        (id, email, password_salt, password_hash, display_name, handle, role, created_at, updated_at)
      VALUES
        (${id}, ${email}, ${salt}, ${hashPassword(parsed.data.password, salt)}, ${displayName}, ${handle}, ${role}, ${now}, ${now})
      RETURNING *
    `
    if (!user) return fail(c, 500, 'register_failed', 'Failed to create the account.')
    const token = await createSession(c, user.id)
    setSessionCookie(c, token)
    return c.json({ ok: true, data: userResponse(user), error: null }, 201)
  } catch (error) {
    return fail(c, 500, 'register_failed', errorMessage(error, c.env, 'Failed to register'))
  }
})

authRoutes.post('/auth/local/login', authRateLimit('auth-login'), async (c) => {
  const sql = getSql(c)
  try {
    const parsed = credentialsSchema.safeParse(await c.req.json())
    if (!parsed.success) return fail(c, 401, 'auth_invalid', 'Invalid email or password.')
    const [user] = await sql<LocalUser[]>`
      SELECT * FROM local_users WHERE email = ${parsed.data.email.toLowerCase()} LIMIT 1
    `
    if (!user || !user.password_hash || !user.password_salt || !verifyPassword(parsed.data.password, user)) {
      return fail(c, 401, 'auth_invalid', 'Invalid email or password.')
    }
    const token = await createSession(c, user.id)
    setSessionCookie(c, token)
    return ok(c, userResponse(user))
  } catch (error) {
    return fail(c, 500, 'login_failed', errorMessage(error, c.env, 'Failed to login'))
  }
})

authRoutes.post('/auth/local/logout', async (c) => {
  const sql = getSql(c)
  const token = c.req.header('cookie')?.match(/sq_local_session=([^;]+)/)?.[1]
  if (token) {
    const raw = decodeURIComponent(token)
    await sql`DELETE FROM local_sessions WHERE token = ${await hashToken(raw)}`
  }
  clearSessionCookie(c)
  return ok(c, { logged_out: true })
})

authRoutes.post('/auth/local/forgot-password', forgotPasswordRateLimit, async (c) => {
  const sql = getSql(c)
  const parsed = forgotPasswordSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return fail(c, 422, 'validation_failed', 'A valid email is required.')
  }

  const email = parsed.data.email.trim().toLowerCase()
  const emailLimited = await enforceRateLimit(
    c,
    `auth-forgot-password-email:${email}`,
    FORGOT_PASSWORD_LIMIT,
    FORGOT_PASSWORD_WINDOW_MS,
    'Too many password reset requests for this email. Please try again later.'
  )
  if (emailLimited) return emailLimited

  const [user] = await sql<{ id: string }[]>`
    SELECT id FROM local_users WHERE email = ${email} LIMIT 1
  `
  if (!user) {
    return ok(c, { sent: true })
  }

  await sql`DELETE FROM password_reset_tokens WHERE user_id = ${user.id} AND used_at IS NULL`
  const token = newSalt()
  const tokenHash = await hashToken(token)
  const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString()
  await sql`
    INSERT INTO password_reset_tokens (token, user_id, expires_at, created_at)
    VALUES (${tokenHash}, ${user.id}, ${expiresAt}, ${nowIso()})
  `

  const configuredAppUrl = (c.env?.APP_URL ?? process.env.APP_URL ?? '').trim()
  const appUrl = configuredAppUrl || new URL(c.req.url).origin
  const resetUrl = `${appUrl.replace(/\/$/, '')}/login?mode=reset&token=${encodeURIComponent(token)}`
  const result = await sendPasswordResetEmail(
    { to: email, resetToken: token, resetUrl },
    c.env ?? undefined,
    c.req.url
  )
  if (result.status === 'unconfigured') {
    console.error('[auth] password reset email provider is not configured')
    await sql`DELETE FROM password_reset_tokens WHERE token = ${tokenHash}`
    return fail(
      c,
      503,
      'email_provider_unconfigured',
      'Password reset email is not configured. Set RESEND_API_KEY and EMAIL_FROM.'
    )
  }
  if (result.status === 'failed') {
    console.error('[auth] password reset email failed:', result.error)
    await sql`DELETE FROM password_reset_tokens WHERE token = ${tokenHash}`
    return fail(c, 503, 'email_send_failed', 'Failed to send password reset email.')
  }
  return ok(c, {
    sent: true,
    ...(result.status === 'dev_fallback' && isDevFallbackAllowed(c.env, c.req.url)
      ? { reset_token: token }
      : {}),
  })
})

authRoutes.post('/auth/local/reset-password', async (c) => {
  const sql = getSql(c)
  const parsed = resetPasswordSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return fail(
      c,
      422,
      'validation_failed',
      'A valid reset token and password of at least 6 characters are required.'
    )
  }

  const [row] = await sql<{ token: string; user_id: string; expires_at: string }[]>`
    SELECT token, user_id, expires_at FROM password_reset_tokens
    WHERE token IN (${await hashToken(parsed.data.token)}, ${parsed.data.token}) AND used_at IS NULL
    LIMIT 1
  `
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    return fail(c, 400, 'reset_token_invalid', 'Reset token is invalid or expired.')
  }

  const salt = newSalt()
  const hash = hashPassword(parsed.data.password, salt)
  const now = nowIso()

  await sql`
    UPDATE local_users
    SET password_salt = ${salt}, password_hash = ${hash}, updated_at = ${now}
    WHERE id = ${row.user_id}
  `
  await sql`
    UPDATE password_reset_tokens
    SET used_at = ${now}
    WHERE token = ${row.token}
  `
  await sql`DELETE FROM local_sessions WHERE user_id = ${row.user_id}`
  await sql`
    UPDATE api_tokens SET revoked_at = ${now}
    WHERE user_id = ${row.user_id} AND revoked_at IS NULL
  `

  return ok(c, { reset: true })
})

authRoutes.delete('/auth/account', async (c) => {
  const sql = getSql(c)
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user
  await sql`
    UPDATE api_tokens SET revoked_at = ${nowIso()}
    WHERE user_id = ${user.id} AND revoked_at IS NULL
  `
  const [deleted] = await sql<{ id: string }[]>`
    DELETE FROM local_users WHERE id = ${user.id} RETURNING id
  `
  if (!deleted) return fail(c, 404, 'account_not_found', 'Account not found.')
  clearSessionCookie(c)
  return ok(c, { deleted: true })
})

authRoutes.get('/auth/me', async (c) => {
  const sql = getSql(c)
  const user = await currentUser(c)
  if (!user) return ok(c, { user: null, profile: null })
  return ok(c, userResponse(user))
})

authRoutes.post('/auth/sync-profile', async (c) => {
  const sql = getSql(c)
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user
  return ok(c, { profile: profilePayload(user) })
})

authRoutes.get('/profile', async (c) => {
  const sql = getSql(c)
  const user = await requireUser(c)
  if (user instanceof Response) return user
  const scopeError = await requireScope(c, 'read')
  if (scopeError) return scopeError
  return ok(c, { profile: profilePayload(user) })
})

authRoutes.patch('/profile', async (c) => {
  const sql = getSql(c)
  const user = await requireCookieAuth(c)
  if (user instanceof Response) return user
  const parsed = profilePatchSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) return fail(c, 422, 'profile_invalid', 'Invalid profile fields.')
  const patch = parsed.data
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined)
  if (entries.length === 0) return fail(c, 422, 'profile_empty_update', 'No profile fields were provided.')

  if (patch.handle !== undefined && patch.handle !== user.handle) {
    const [clash] = await sql<{ id: string }[]>`
      SELECT id FROM local_users WHERE handle = ${patch.handle} AND id <> ${user.id} LIMIT 1
    `
    if (clash) return fail(c, 409, 'handle_taken', 'That handle is already taken.')
  }

  const assignments = entries.map(([key], index) => `${key} = $${index + 1}`)
  const values = entries.map(([, value]) => (typeof value === 'string' ? value.trim() || null : value))
  const [updated] = await sql.unsafe<LocalUser[]>(
    `UPDATE local_users SET ${assignments.join(', ')}, updated_at = $${values.length + 1} WHERE id = $${values.length + 2} RETURNING *`,
    [...values, nowIso(), user.id]
  )
  if (!updated) return fail(c, 500, 'profile_update_failed', 'Failed to update profile.')
  return ok(c, { profile: profilePayload(updated) })
})
