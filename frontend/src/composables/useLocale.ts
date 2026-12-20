import { computed, ref, watch } from 'vue'
import { th } from '@/locales/th'

export type Lang = 'th' | 'en'
export type TranslateParams = Record<string, string | number | boolean | null | undefined>

const STORAGE_KEY = 'sq_lang'
const warnedMissingKeys = new Set<string>()

function readLang(): Lang {
  if (typeof localStorage === 'undefined') return 'th'
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}

export const lang = ref<Lang>(readLang())
export const locale = computed(() => (lang.value === 'th' ? 'th-TH' : 'en-GB'))

export function syncDocumentLang(value: Lang = lang.value): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = value
}

function warnMissingKey(key: string): void {
  if (warnedMissingKeys.has(key)) return
  warnedMissingKeys.add(key)
  try {
    if (import.meta.env?.DEV && typeof console !== 'undefined') {
      console.warn(`[i18n] Missing Thai translation for key: ${JSON.stringify(key)}`)
    }
  } catch {
    // Running outside Vite (for example in a Bun script) has no import.meta.env.
    return
  }
}

function selectPlural(template: string, count: number | undefined): string {
  if (count === undefined || !template.includes('|')) return template
  const forms = template.split('|')
  if (forms.length === 1) return forms[0]
  if (forms.length === 2) return count === 1 ? forms[0] : forms[1]
  if (count === 0) return forms[0]
  if (count === 1) return forms[1]
  return forms[2]
}

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key]
    return value === undefined || value === null ? match : String(value)
  })
}

function normalizeParams(params?: TranslateParams | number): TranslateParams | undefined {
  if (typeof params === 'number') return { n: params, count: params }
  if (!params) return undefined
  if (params.n !== undefined && params.count === undefined) return { ...params, count: params.n }
  return params
}

function countFrom(params?: TranslateParams): number | undefined {
  const raw = params?.n ?? params?.count
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function resolveTemplate(key: string, count: number | undefined): string {
  if (lang.value === 'th') {
    let template = th[key]
    if (template === undefined && count !== undefined) {
      template = th[`${key}#${count === 1 ? 'one' : 'other'}`]
    }
    if (template === undefined) {
      warnMissingKey(key)
      template = key
    }
    return selectPlural(template, count)
  }
  return selectPlural(key, count)
}

export function t(text: string, params?: TranslateParams | number): string {
  const normalized = normalizeParams(params)
  const template = resolveTemplate(text, countFrom(normalized))
  return interpolate(template, normalized)
}

export function setLang(next: Lang): void {
  lang.value = next
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, next)
  } catch (error) {
    // Storage may be disabled; the in-memory language still switches.
    console.warn('[i18n] Unable to persist language preference', error)
  }
  syncDocumentLang(next)
}

export function toggleLang(): void {
  setLang(lang.value === 'th' ? 'en' : 'th')
}

export function useLocale() {
  return { lang, locale, t, setLang, toggleLang }
}

if (typeof document !== 'undefined') syncDocumentLang(lang.value)
watch(lang, (value) => syncDocumentLang(value))
