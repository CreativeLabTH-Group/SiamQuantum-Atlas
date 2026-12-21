import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { publicRoutes } from './routes/public'
import { authRoutes } from './routes/auth'
import { submissionRoutes } from './routes/submissions'
import { exportRoutes } from './routes/export'
import { systemRoutes } from './routes/system'
import { avatarRoutes } from './routes/avatar'
import { datasetRoutes } from './routes/datasets'
import { benchmarkRoutes } from './routes/benchmarks'
import { leaderboardRoutes } from './routes/leaderboards'
import { researcherRoutes } from './routes/researchers'
import { adminRoutes } from './routes/admin'
import { notebookRoutes } from './routes/notebooks'
import { discussionRoutes } from './routes/discussions'
import { teamRoutes } from './routes/teams'
import { modelRoutes } from './routes/models'
import { courseRoutes } from './routes/courses'
import { communityRoutes } from './routes/community'
import { apiTokenRoutes } from './routes/apiTokens'
import { resolveAuth } from './lib/auth'
import type { AppEnv } from './db/client'

type OriginEnv = {
  ALLOWED_ORIGINS?: string
  APP_URL?: string
  APP_ENV?: string
  NODE_ENV?: string
}

const DEFAULT_LOCAL_ORIGIN_PATTERN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i

function isProductionEnv(env?: OriginEnv): boolean {
  return (
    env?.NODE_ENV === 'production' ||
    env?.APP_ENV === 'production' ||
    process.env.NODE_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  )
}

function normalizeOrigin(value: string | undefined | null): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

function getAllowedOrigins(env?: OriginEnv): string[] {
  const origins = new Set<string>()
  const raw: string | undefined = env?.ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGINS
  if (raw) {
    for (const entry of raw.split(',')) {
      const origin = normalizeOrigin(entry)
      if (origin) origins.add(origin)
    }
  }
  const appUrl = normalizeOrigin(env?.APP_URL ?? process.env.APP_URL)
  if (appUrl) origins.add(appUrl)
  return [...origins]
}

function requestOriginFrom(url: string): string | null {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

function isOriginAllowed(origin: string, requestOrigin: string | null, env?: OriginEnv): boolean {
  if (!origin) return false
  if (requestOrigin && origin === requestOrigin) return true
  if (getAllowedOrigins(env).includes(origin)) return true
  if (!isProductionEnv(env) && DEFAULT_LOCAL_ORIGIN_PATTERN.test(origin)) return true
  return false
}

export const app = new Hono<AppEnv>()

app.use('*', logger())
app.use(
  '*',
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  })
)
app.use(
  '/api/*',
  cors({
    origin: (origin: string, c) =>
      isOriginAllowed(origin, requestOriginFrom(c.req.url), c.env) ? origin : null,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
)
app.use('/api/*', async (c, next) => {
  const method = c.req.method.toUpperCase()
  if (method === 'POST' || method === 'PATCH' || method === 'DELETE') {
    const origin = c.req.header('origin')
    if (origin && !isOriginAllowed(origin, requestOriginFrom(c.req.url), c.env)) {
      return c.json(
        {
          ok: false,
          data: null,
          error: { code: 'csrf_origin_denied', message: 'Origin not allowed.' },
        },
        403
      )
    }
  }
  await next()
})

app.use('/api/*', async (c, next) => {
  const auth = await resolveAuth(c)
  if (auth instanceof Response) return auth
  await next()
})

app.get('/', (c) => c.text('SiamQuantum Atlas Hono API'))
app.get('/healthz', (c) =>
  c.json({
    ok: true,
    data: { status: 'ok', runtime: c.env?.DB ? 'cloudflare' : 'bun', service: 'hono' },
    error: null,
  })
)

app.route('/api', publicRoutes)
app.route('/api', authRoutes)
app.route('/api', apiTokenRoutes)
app.route('/api', avatarRoutes)
app.route('/api', submissionRoutes)
app.route('/api', datasetRoutes)
app.route('/api', benchmarkRoutes)
app.route('/api', leaderboardRoutes)
app.route('/api', researcherRoutes)
app.route('/api', adminRoutes)
app.route('/api', notebookRoutes)
app.route('/api', discussionRoutes)
app.route('/api', teamRoutes)
app.route('/api', modelRoutes)
app.route('/api', courseRoutes)
app.route('/api', communityRoutes)
app.route('/api', exportRoutes)
app.route('/api', systemRoutes)

app.notFound((c) =>
  c.json({ ok: false, data: null, error: { code: 'not_found', message: 'Route not found' } }, 404)
)

app.onError((error, c) => {
  console.error(error)
  const message = isProductionEnv(c.env)
    ? 'Internal server error'
    : error.message || 'Internal server error'
  return c.json(
    {
      ok: false,
      data: null,
      error: { code: 'internal_error', message },
    },
    500
  )
})
