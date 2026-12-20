import { Hono } from 'hono'
import { z } from 'zod'
import { getSql, type AppEnv } from '../db/client'
import { requireCookieAuth, type LocalUser } from '../lib/auth'
import {
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  MAX_ACTIVE_TOKENS,
  SCOPES,
  generateToken,
  type Scope,
} from '../lib/apiTokens'
import { fail, nowIso, ok } from '../lib/http'
import { getClientIp, rateLimitMiddleware } from '../lib/rateLimit'

export const apiTokenRoutes = new Hono<AppEnv>()

type ApiTokenRow = {
  id: string
  user_id: string
  name: string
  prefix: string
  scopes: string
  expires_at: string
  last_used_at: string | null
  created_at: string
  revoked_at: string | null
}

const createTokenSchema = z.object({
  name: z.string().trim().min(1).max(60),
  scopes: z
    .array(z.enum(SCOPES))
    .min(1)
    .max(SCOPES.length)
    .refine((values) => new Set(values).size === values.length, 'Scopes must be unique.'),
  expiresInDays: z
    .union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)])
    .default(DEFAULT_EXPIRY_DAYS),
})

function parseScopes(raw: string): Scope[] {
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

function tokenStatus(row: ApiTokenRow, nowMs: number): 'active' | 'revoked' | 'expired' {
  if (row.revoked_at) return 'revoked'
  if (!(Date.parse(row.expires_at) > nowMs)) return 'expired'
  return 'active'
}

function tokenPayload(row: ApiTokenRow, nowMs: number) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: parseScopes(row.scopes),
    created_at: row.created_at,
    expires_at: row.expires_at,
    last_used_at: row.last_used_at ?? null,
    revoked_at: row.revoked_at ?? null,
    status: tokenStatus(row, nowMs),
  }
}

apiTokenRoutes.get('/tokens', async (c) => {
  const user = await requireCookieAuth(c, 'token_cannot_manage_tokens')
  if (user instanceof Response) return user

  const sql = getSql(c)
  const rows = await sql<ApiTokenRow[]>`
    SELECT id, user_id, name, prefix, scopes, expires_at, last_used_at, created_at, revoked_at
    FROM api_tokens
    WHERE user_id = ${user.id}
    ORDER BY created_at DESC, id DESC
  `
  const nowMs = Date.now()
  return ok(c, { tokens: rows.map((row) => tokenPayload(row, nowMs)) })
})

apiTokenRoutes.post(
  '/tokens',
  rateLimitMiddleware({
    prefix: 'api-token-create',
    limit: 20,
    windowMs: 60 * 60_000,
    keyBy: (c) => {
      const user = c.get('authUser') as LocalUser | null | undefined
      return user?.id ?? `ip:${getClientIp(c)}`
    },
    message: 'Too many API token creation attempts. Please try again later.',
  }),
  async (c) => {
    const user = await requireCookieAuth(c, 'token_cannot_manage_tokens')
    if (user instanceof Response) return user

    const parsed = createTokenSchema.safeParse(await c.req.json().catch(() => ({})))
    if (!parsed.success) {
      return fail(c, 422, 'token_invalid', 'Invalid API token payload.', parsed.error.flatten())
    }

    const sql = getSql(c)
    const nowMs = Date.now()
    const now = nowIso()
    const [countRow] = await sql<{ count: number }[]>`
      SELECT COUNT(*) AS count
      FROM api_tokens
      WHERE user_id = ${user.id}
        AND revoked_at IS NULL
        AND expires_at > ${now}
    `
    if (Number(countRow?.count ?? 0) >= MAX_ACTIVE_TOKENS) {
      return fail(
        c,
        409,
        'token_limit_reached',
        `You can have at most ${MAX_ACTIVE_TOKENS} active API tokens. Revoke an existing token first.`
      )
    }

    const expiresAt = new Date(
      nowMs + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
    ).toISOString()

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { token, prefix, hash } = await generateToken()
      try {
        const [row] = await sql<ApiTokenRow[]>`
          INSERT INTO api_tokens
            (id, user_id, name, prefix, token_hash, scopes, expires_at, created_at)
          VALUES
            (${crypto.randomUUID()}, ${user.id}, ${parsed.data.name}, ${prefix}, ${hash},
             ${JSON.stringify(parsed.data.scopes)}, ${expiresAt}, ${now})
          RETURNING id, user_id, name, prefix, scopes, expires_at, last_used_at, created_at, revoked_at
        `
        if (!row) break
        return c.json(
          {
            ok: true,
            data: { token, ...tokenPayload(row, nowMs) },
            error: null,
          },
          201
        )
      } catch (error) {
        if (error instanceof Error && error.message.includes('UNIQUE')) continue
        throw error
      }
    }

    return fail(c, 500, 'token_create_failed', 'Failed to generate a unique API token.')
  }
)

apiTokenRoutes.delete('/tokens/:id', async (c) => {
  const user = await requireCookieAuth(c, 'token_cannot_manage_tokens')
  if (user instanceof Response) return user

  const sql = getSql(c)
  const id = c.req.param('id')
  const [existing] = await sql<ApiTokenRow[]>`
    SELECT id, user_id, name, prefix, scopes, expires_at, last_used_at, created_at, revoked_at
    FROM api_tokens
    WHERE id = ${id} AND user_id = ${user.id}
    LIMIT 1
  `
  if (!existing) return fail(c, 404, 'token_not_found', 'API token not found.')

  let row = existing
  if (!existing.revoked_at) {
    const [updated] = await sql<ApiTokenRow[]>`
      UPDATE api_tokens
      SET revoked_at = ${nowIso()}
      WHERE id = ${id} AND user_id = ${user.id}
      RETURNING id, user_id, name, prefix, scopes, expires_at, last_used_at, created_at, revoked_at
    `
    if (updated) row = updated
  }

  return ok(c, { token: tokenPayload(row, Date.now()) })
})
