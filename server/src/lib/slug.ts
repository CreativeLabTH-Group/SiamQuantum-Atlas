import { z } from 'zod'

export const SLUG_MAX_LENGTH = 80
export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const RESERVED_SLUGS = new Set([
  'admin',
  'all',
  'api',
  'assets',
  'auth',
  'benchmarks',
  'create',
  'datasets',
  'delete',
  'download',
  'edit',
  'health',
  'healthz',
  'leaderboard',
  'login',
  'logout',
  'me',
  'new',
  'null',
  'private',
  'public',
  'register',
  'search',
  'settings',
  'static',
  'submissions',
  'system',
  'undefined',
  'update',
  'versions',
])

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug)
}

export const slugSchema = z
  .string()
  .trim()
  .min(1, 'Slug is required.')
  .max(SLUG_MAX_LENGTH, `Slug must be at most ${SLUG_MAX_LENGTH} characters.`)
  .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case (letters, numbers, and single hyphens).')
  .refine((value) => !isReservedSlug(value), 'This slug is reserved.')

function trimSlug(value: string): string {
  return value.slice(0, SLUG_MAX_LENGTH).replace(/^-+|-+$/g, '')
}

export function slugify(value: string, fallback = 'item'): string {
  const safeFallback = trimSlug(fallback.toLowerCase()) || 'item'
  const normalized = trimSlug(
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
  )

  const base = normalized || safeFallback
  if (!isReservedSlug(base)) return base

  const suffix = `-${safeFallback}`
  const prefix = base.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/g, '')
  return `${prefix}${suffix}`
}

export async function allocateSuffixedSlug(
  base: string,
  exists: (candidate: string) => Promise<boolean>
): Promise<string> {
  if (!(await exists(base))) return base

  for (let suffix = 2; suffix < 100; suffix += 1) {
    const tag = `-${suffix}`
    const prefix = base.slice(0, SLUG_MAX_LENGTH - tag.length).replace(/-+$/g, '')
    const candidate = `${prefix}${tag}`
    if (!(await exists(candidate))) return candidate
  }

  throw new Error('Unable to allocate a unique slug.')
}
