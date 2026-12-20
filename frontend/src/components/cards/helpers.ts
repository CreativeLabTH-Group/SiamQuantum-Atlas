import type { CoverFields } from './types'
import { formatCompactNumber, formatDate } from '@/lib/format'

export function getCoverSrc(item: CoverFields): string | null {
  return item.coverImage || item.cover_image_url || item.thumbnail || item.thumbnail_url || null
}

export function resolveOwnerId(
  explicit: string | null | undefined,
  ...fallbacks: Array<string | null | undefined>
): string | null {
  for (const candidate of [explicit, ...fallbacks]) {
    if (candidate === null || candidate === undefined) continue
    const value = String(candidate).trim()
    if (value) return value
  }
  return null
}

export function formatUsDate(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return formatDate(date, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatGbDate(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return formatDate(date, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatCompact(num?: number | null): string {
  return formatCompactNumber(num ?? 0)
}
