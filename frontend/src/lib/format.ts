import { lang } from '@/composables/useLocale'

export type DateInput = Date | string | number | null | undefined

type DateFormatOptions = Intl.DateTimeFormatOptions
type NumberFormatOptions = Intl.NumberFormatOptions

export function dateLocale(): string {
  return lang.value === 'th' ? 'th-TH' : 'en-GB'
}

export function numberLocale(): string {
  return lang.value === 'th' ? 'th-TH' : 'en'
}

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value: DateInput, options?: DateFormatOptions): string {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(dateLocale(), options ?? {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(value: DateInput, options?: DateFormatOptions): string {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(dateLocale(), options ?? {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatNumber(value: number | string | null | undefined, options?: NumberFormatOptions): string {
  if (value === null || value === undefined || value === '') return '—'
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return '—'
  return new Intl.NumberFormat(numberLocale(), options).format(numeric)
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(numberLocale(), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}
