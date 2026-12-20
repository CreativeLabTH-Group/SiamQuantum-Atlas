import { createHeadingSlugger, plainTextSummary, slugifyHeading } from './markdownText'

export { createHeadingSlugger, slugifyHeading }

export type DocLocale = 'en' | 'th'

export const DOC_SECTION_ORDER = [
  'getting-started',
  'datasets',
  'competitions',
  'notebooks',
  'models',
  'courses',
  'community',
  'atlas',
  'api',
  'faq',
] as const

export type DocSectionId = (typeof DOC_SECTION_ORDER)[number]

const SECTION_LABELS: Record<DocSectionId, Record<DocLocale, string>> = {
  'getting-started': { en: 'Getting Started', th: 'เริ่มต้นใช้งาน' },
  datasets: { en: 'Datasets', th: 'ชุดข้อมูล' },
  competitions: { en: 'Competitions', th: 'การแข่งขัน' },
  notebooks: { en: 'Notebooks', th: 'โน้ตบุ๊ก' },
  models: { en: 'Models', th: 'โมเดล' },
  courses: { en: 'Courses', th: 'หลักสูตร' },
  community: { en: 'Community & Rankings', th: 'ชุมชนและอันดับ' },
  atlas: { en: 'Atlas & Data', th: 'แผนที่และข้อมูล' },
  api: { en: 'API Reference', th: 'เอกสาร API' },
  faq: { en: 'FAQ & Troubleshooting', th: 'คำถามที่พบบ่อย' },
}

export interface DocFrontmatter {
  title: string
  description: string
  order: number
  section?: DocSectionId
  updated: string
}

export interface DocHeading {
  id: string
  text: string
  depth: 2 | 3
}

export interface DocNeighbor {
  section: DocSectionId
  slug: string
  title: string
  url: string
}

export interface DocPage {
  section: DocSectionId
  sectionLabel: string
  slug: string
  url: string
  title: string
  description: string
  order: number
  updated: string
  body: string
  headings: DocHeading[]
  prev: DocNeighbor | null
  next: DocNeighbor | null
  locale: DocLocale
}

export interface DocSection {
  id: DocSectionId
  label: string
  pages: DocPage[]
}

export interface DocsManifest {
  locale: DocLocale
  sections: DocSection[]
  pages: DocPage[]
}

export interface DocSearchResult {
  section: DocSectionId
  sectionLabel: string
  slug: string
  title: string
  url: string
  snippet: string
}

const rawDocModules = import.meta.glob('../content/docs/**/*.md', {
  query: '?raw',
  eager: true,
}) as Record<string, string | { default: string }>

const SECTION_SET = new Set<string>(DOC_SECTION_ORDER)

function isDocSectionId(value: string): value is DocSectionId {
  return SECTION_SET.has(value)
}

function unquote(value: string): string {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/**
 * Parses YAML-like key/value frontmatter from the top of a markdown file.
 */
export function parseFrontmatter(raw: string): {
  frontmatter: DocFrontmatter
  body: string
} {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)

  const defaults: DocFrontmatter = {
    title: '',
    description: '',
    order: 999,
    updated: '',
  }

  if (!match) {
    return { frontmatter: defaults, body: normalized }
  }

  const [, header, body] = match
  const result: DocFrontmatter = { ...defaults }

  for (const line of header.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx <= 0) continue

    const key = line.slice(0, colonIdx).trim()
    const val = unquote(line.slice(colonIdx + 1))

    switch (key) {
      case 'title':
        result.title = val
        break
      case 'description':
        result.description = val
        break
      case 'order': {
        const parsed = Number(val)
        result.order = Number.isFinite(parsed) ? parsed : 999
        break
      }
      case 'section':
        if (isDocSectionId(val)) {
          result.section = val
        }
        break
      case 'updated':
        result.updated = val
        break
    }
  }

  return { frontmatter: result, body }
}

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/(^|[^\w])_([^_\n]+)_([^\w]|$)/g, '$1$2$3')
    .replace(/<[^>]+>/g, '')
    .replace(/\s*#+\s*$/, '')
    .trim()
}

/**
 * Extracts h2 and h3 headings with stable slug IDs matching MarkdownRenderer.
 */
export function extractHeadings(markdownBody: string): DocHeading[] {
  const headings: DocHeading[] = []
  const slugFor = createHeadingSlugger()
  const lines = markdownBody.replace(/\r\n?/g, '\n').split('\n')
  let activeFence: string | null = null

  for (const line of lines) {
    const fenceMatch = line.match(/^[ \t]*(`{3,}|~{3,})/)
    if (fenceMatch) {
      const marker = fenceMatch[1]
      if (!activeFence) {
        activeFence = marker[0]
        continue
      }
      if (marker[0] === activeFence) {
        activeFence = null
        continue
      }
    }
    if (activeFence) continue

    const headingMatch = line.match(/^(#{2,3})\s+(.+?)\s*$/)
    if (!headingMatch) continue

    const depth = headingMatch[1].length as 2 | 3
    const rawText = headingMatch[2]
    const text = cleanHeadingText(rawText)
    if (!text) continue

    headings.push({
      id: slugFor(text),
      text,
      depth,
    })
  }

  return headings
}

interface RawDocEntry {
  locale: DocLocale
  section: DocSectionId
  slug: string
  raw: string
}

function loadRawEntries(): RawDocEntry[] {
  const entries: RawDocEntry[] = []

  for (const [path, mod] of Object.entries(rawDocModules)) {
    const raw = typeof mod === 'string' ? mod : mod?.default ?? ''
    const rel = path.replace(/^.*\/content\/docs\//, '').replace(/\.md$/, '')
    const parts = rel.split('/')

    if (parts.length === 3 && parts[0] === 'th' && isDocSectionId(parts[1])) {
      entries.push({
        locale: 'th',
        section: parts[1],
        slug: parts[2],
        raw,
      })
    } else if (parts.length === 2 && isDocSectionId(parts[0])) {
      entries.push({
        locale: 'en',
        section: parts[0],
        slug: parts[1],
        raw,
      })
    }
  }

  return entries
}

function formatSlugTitle(slug: string): string {
  return slug
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ')
}

const manifestCache = new Map<DocLocale, DocsManifest>()

/**
 * Builds the ordered documentation manifest for the requested locale,
 * applying Thai overrides when `locale === 'th'` and falling back to English.
 */
export function getDocsManifest(locale: DocLocale = 'en'): DocsManifest {
  const cached = manifestCache.get(locale)
  if (cached) return cached

  const rawEntries = loadRawEntries()
  const chosenByKey = new Map<string, RawDocEntry>()

  for (const entry of rawEntries) {
    if (entry.locale === 'en') {
      chosenByKey.set(`${entry.section}/${entry.slug}`, entry)
    }
  }

  if (locale === 'th') {
    for (const entry of rawEntries) {
      if (entry.locale === 'th') {
        chosenByKey.set(`${entry.section}/${entry.slug}`, entry)
      }
    }
  }

  const pagesBySection = new Map<DocSectionId, DocPage[]>()
  for (const sectionId of DOC_SECTION_ORDER) {
    pagesBySection.set(sectionId, [])
  }

  for (const entry of chosenByKey.values()) {
    const { frontmatter, body } = parseFrontmatter(entry.raw)
    const section = frontmatter.section ?? entry.section
    const sectionLabel = SECTION_LABELS[section][locale]
    const title = frontmatter.title || formatSlugTitle(entry.slug)
    const description = frontmatter.description || plainTextSummary(body, 160)

    const page: DocPage = {
      section,
      sectionLabel,
      slug: entry.slug,
      url: `/docs/${section}/${entry.slug}`,
      title,
      description,
      order: frontmatter.order,
      updated: frontmatter.updated,
      body,
      headings: extractHeadings(body),
      prev: null,
      next: null,
      locale: entry.locale,
    }

    pagesBySection.get(section)?.push(page)
  }

  const sections: DocSection[] = []
  const orderedPages: DocPage[] = []

  for (const sectionId of DOC_SECTION_ORDER) {
    const sectionPages = pagesBySection.get(sectionId) ?? []
    if (sectionPages.length === 0) continue

    sectionPages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))

    sections.push({
      id: sectionId,
      label: SECTION_LABELS[sectionId][locale],
      pages: sectionPages,
    })
    orderedPages.push(...sectionPages)
  }

  for (let i = 0; i < orderedPages.length; i += 1) {
    const current = orderedPages[i]
    const prevPage = i > 0 ? orderedPages[i - 1] : null
    const nextPage = i < orderedPages.length - 1 ? orderedPages[i + 1] : null

    current.prev = prevPage
      ? {
          section: prevPage.section,
          slug: prevPage.slug,
          title: prevPage.title,
          url: prevPage.url,
        }
      : null

    current.next = nextPage
      ? {
          section: nextPage.section,
          slug: nextPage.slug,
          title: nextPage.title,
          url: nextPage.url,
        }
      : null
  }

  const manifest: DocsManifest = {
    locale,
    sections,
    pages: orderedPages,
  }
  manifestCache.set(locale, manifest)
  return manifest
}

export function getDocPage(
  section: string,
  slug: string,
  locale: DocLocale = 'en'
): DocPage | null {
  const manifest = getDocsManifest(locale)
  return manifest.pages.find((p) => p.section === section && p.slug === slug) ?? null
}

export function getFirstDocPage(locale: DocLocale = 'en'): DocPage | null {
  const manifest = getDocsManifest(locale)
  return manifest.pages[0] ?? null
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlightMatches(text: string, terms: string[]): string {
  const escaped = escapeHtml(text)
  if (terms.length === 0) return escaped

  const pattern = new RegExp(`(${terms.map(escapeRegex).join('|')})`, 'gi')
  return escaped.replace(pattern, '<mark class="sqa-doc-match">$1</mark>')
}

function buildSnippet(bodyText: string, terms: string[]): string {
  const lower = bodyText.toLowerCase()
  let firstMatchIdx = -1

  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (firstMatchIdx === -1 || idx < firstMatchIdx)) {
      firstMatchIdx = idx
    }
  }

  const windowStart = firstMatchIdx > 48 ? Math.max(0, firstMatchIdx - 48) : 0
  const windowEnd = Math.min(bodyText.length, windowStart + 180)
  let slice = bodyText.slice(windowStart, windowEnd).trim()

  if (windowStart > 0) slice = `...${slice}`
  if (windowEnd < bodyText.length) slice = `${slice}...`

  return highlightMatches(slice, terms)
}

/**
 * Searches documentation pages with ranked scoring (title > heading > body)
 * and returns highlighted match snippets.
 */
export function searchDocs(
  query: string,
  locale: DocLocale = 'en'
): DocSearchResult[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return []

  const terms = Array.from(
    new Set(normalized.split(/\s+/).filter((t) => t.length > 0))
  )
  if (terms.length === 0) return []

  const manifest = getDocsManifest(locale)
  const ranked: Array<{ score: number; result: DocSearchResult }> = []

  for (const page of manifest.pages) {
    const titleLower = page.title.toLowerCase()
    const descLower = page.description.toLowerCase()
    const headingsText = page.headings.map((h) => h.text).join(' ')
    const headingsLower = headingsText.toLowerCase()
    const bodyPlain = plainTextSummary(page.body, 0)
    const bodyLower = bodyPlain.toLowerCase()

    let score = 0

    if (titleLower.includes(normalized)) score += 120
    if (headingsLower.includes(normalized)) score += 60
    if (bodyLower.includes(normalized)) score += 25

    for (const term of terms) {
      if (titleLower.includes(term)) score += 40
      if (descLower.includes(term)) score += 15
      if (headingsLower.includes(term)) score += 20
      if (bodyLower.includes(term)) score += 8
    }

    if (score === 0) continue

    const snippetSource = bodyPlain || page.description || headingsText
    const snippet = buildSnippet(snippetSource, terms)

    ranked.push({
      score,
      result: {
        section: page.section,
        sectionLabel: page.sectionLabel,
        slug: page.slug,
        title: page.title,
        url: page.url,
        snippet,
      },
    })
  }

  ranked.sort((a, b) => b.score - a.score || a.result.title.localeCompare(b.result.title))
  return ranked.map((item) => item.result)
}
