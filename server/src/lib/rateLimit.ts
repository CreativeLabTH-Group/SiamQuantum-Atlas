import type { MiddlewareHandler } from 'hono'
import type { AppContext, AppEnv, KVNamespaceLike } from '../db/client'
import { fail } from './http'

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  retryAfterSeconds: number
}

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number, now?: number): Promise<RateLimitResult> | RateLimitResult
  reset?(): void
}

interface RateLimitEntry {
  count: number
  resetAt: number
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly entries = new Map<string, RateLimitEntry>()

  consume(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
    if (this.entries.size > 10_000) {
      for (const [entryKey, entry] of this.entries) {
        if (entry.resetAt <= now) {
          this.entries.delete(entryKey)
        }
      }
    }

    const existing = this.entries.get(key)
    if (!existing || existing.resetAt <= now) {
      this.entries.set(key, { count: 1, resetAt: now + windowMs })
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      }
    }

    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    if (existing.count >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
      }
    }

    existing.count += 1
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds,
    }
  }

  reset(): void {
    this.entries.clear()
  }
}

/** Fixed-window limiter on Workers KV (eventually consistent; best-effort). */
export class KvRateLimitStore implements RateLimitStore {
  constructor(private readonly kv: KVNamespaceLike) {}

  async consume(key: string, limit: number, windowMs: number, now = Date.now()): Promise<RateLimitResult> {
    const kvKey = `rl:${key}`
    let entry: RateLimitEntry | null = null
    try {
      const raw = await this.kv.get(kvKey)
      if (raw) entry = JSON.parse(raw) as RateLimitEntry
    } catch {
      entry = null
    }
    if (!entry || !Number.isFinite(entry.resetAt) || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
    }
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
    if (entry.count >= limit) {
      return { allowed: false, limit, remaining: 0, retryAfterSeconds }
    }
    entry.count += 1
    // KV requires expirationTtl >= 60s.
    const expirationTtl = Math.max(60, retryAfterSeconds)
    try {
      await this.kv.put(kvKey, JSON.stringify(entry), { expirationTtl })
    } catch (error) {
      console.warn('Rate limit KV write failed:', error)
    }
    return { allowed: true, limit, remaining: Math.max(0, limit - entry.count), retryAfterSeconds }
  }
}

const defaultStore = new InMemoryRateLimitStore()
const kvStores = new WeakMap<object, KvRateLimitStore>()

export function selectRateLimitStore(c: AppContext, explicit?: RateLimitStore): RateLimitStore {
  if (explicit) return explicit
  const kv = c.env?.RATE_LIMIT_KV
  if (!kv) return defaultStore
  let store = kvStores.get(kv)
  if (!store) {
    store = new KvRateLimitStore(kv)
    kvStores.set(kv, store)
  }
  return store
}

export function resetRateLimitsForTest(): void {
  defaultStore.reset()
}

export function getClientIp(c: AppContext): string {
  const cfIp = c.req.header('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded
  const realIp = c.req.header('x-real-ip')?.trim()
  if (realIp) return realIp
  return 'unknown'
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  store: RateLimitStore = defaultStore
): Promise<RateLimitResult> {
  return store.consume(key, limit, windowMs)
}

export function rateLimitResponse(
  c: AppContext,
  retryAfterSeconds: number,
  message = 'Too many requests. Please try again later.'
): Response {
  c.header('Retry-After', String(retryAfterSeconds))
  return fail(c, 429, 'rate_limited', message)
}

export async function enforceRateLimit(
  c: AppContext,
  key: string,
  limit: number,
  windowMs: number,
  message?: string,
  store?: RateLimitStore
): Promise<Response | null> {
  const result = await consumeRateLimit(key, limit, windowMs, selectRateLimitStore(c, store))
  if (!result.allowed) {
    return rateLimitResponse(c, result.retryAfterSeconds, message)
  }
  return null
}

export function rateLimitMiddleware(options: {
  prefix: string
  limit: number
  windowMs: number
  keyBy?: (c: AppContext) => string | Promise<string>
  message?: string
  store?: RateLimitStore
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const subject = options.keyBy ? await options.keyBy(c) : getClientIp(c)
    const blocked = await enforceRateLimit(
      c,
      `${options.prefix}:${subject}`,
      options.limit,
      options.windowMs,
      options.message,
      options.store
    )
    if (blocked) return blocked
    await next()
  }
}
