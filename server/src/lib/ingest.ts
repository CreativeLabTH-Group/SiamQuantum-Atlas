import type { SqlClient } from '../db/client'
import { nowIso } from './http'
import {
  assessSourceQuality,
  formatRejectionReason,
  hasThaiSignal,
  HEURISTIC_FALLBACK_CONFIDENCE,
  inferHeuristicDomain,
  MIN_AI_CONFIDENCE,
  MIN_PUBLIC_CONFIDENCE,
  selectUniqueSources,
  type QualityAssessment,
  type QualitySourceFields,
} from './corpusQuality'

export interface IngestOptions {
  youtubeApiKey?: string
  gdeltBaseUrl?: string
  opencodeApiKey?: string
  opencodeBaseUrl?: string
  opencodeModel?: string
  taskName?: 'manual' | 'cron'
}

export interface IngestResult {
  inserted: number
  skipped: number
  filtered: number
  fetched: number
  youtube: number
  gdelt: number
  web: number
  errors: string[]
  last_ingest_at: string
}

const COOLDOWN_MS = 5 * 60 * 1000
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000
const YOUTUBE_QUERIES = [
  'quantum Thailand',
  'ควอนตัม',
  'เทคโนโลยีควอนตัม',
]
const RSS_FEEDS: Array<[string, string]> = [
  ['Techsauce', 'https://techsauce.co/feed'],
  ['Blognone', 'https://www.blognone.com/atom.xml'],
  ['Matichon', 'https://www.matichon.co.th/feed'],
  ['Prachachat', 'https://www.prachachat.net/feed'],
]
const BING_BASE = 'https://www.bing.com/news/search'
const BING_QUERIES = ['ควอนตัม', 'quantum Thailand']
const QUANTUM_KEYWORDS = /(quantum|ควอนตัม|qubit|คิวบิต|post-quantum)/i
const YOUTUBE_BASE = 'https://www.googleapis.com/youtube/v3'
const OPENCODE_BASE_DEFAULT = 'https://opencode.ai/inference/go/openai/v1'
const OPENCODE_MODEL_DEFAULT = 'deepseek-v4.1-flash'
const AI_BATCH_SIZE = 20

interface SourceRow {
  platform: string
  url: string
  title: string | null
  raw_text: string | null
  published_year: number
  view_count: number | null
  like_count: number | null
  comment_count: number | null
  channel_id: string | null
  channel_title: string | null
  source_meta: string | null
}

interface Classification {
  quantum: number
  thai: number
  domain: string | null
  confidence: number | null
  rejectionReason: string | null
}

interface ExistingSourceRow {
  id: number
  platform: string
  url: string
  title: string | null
  raw_text: string | null
  channel_title: string | null
  view_count: number | null
  like_count: number | null
  comment_count: number | null
  relevance_confidence: number | null
  is_quantum_tech: number | null
  is_thailand_related: number | null
  rejection_reason: string | null
  fetched_at: string | null
  published_year: number | null
}

interface DedupeEntry extends QualitySourceFields {
  candidateIndex?: number
}

const DOMAIN_IDS = [
  'quantum_computing',
  'quantum_sensing',
  'quantum_communication',
  'quantum_materials',
  'quantum_education',
  'quantum_policy_industry',
  'quantum_fundamentals',
  'quantum_information',
  'not_applicable',
]

function rejectedClassification(reason: string, confidence = 0.1): Classification {
  return {
    quantum: 0,
    thai: 0,
    domain: 'not_applicable',
    confidence,
    rejectionReason: reason,
  }
}

function qualityGateRejection(assessment: QualityAssessment): Classification {
  const reason =
    assessment.rejectionReason ??
    formatRejectionReason(assessment.primaryReason ?? 'not_quantum_tech')
  return rejectedClassification(reason)
}

function normalizeDomain(value: string | null, text: string): string {
  if (value) {
    const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_')
    if (DOMAIN_IDS.includes(normalized)) return normalized
  }
  return inferHeuristicDomain(text)
}

function heuristicClassification(row: SourceRow): Classification {
  const assessment = assessSourceQuality(row)
  if (!assessment.accepted) return qualityGateRejection(assessment)
  const text = `${row.title ?? ''} ${row.raw_text ?? ''}`
  if (!hasThaiSignal(text)) {
    return rejectedClassification('quality_gate:not_thailand_related', 0.2)
  }
  return {
    quantum: 1,
    thai: 1,
    domain: inferHeuristicDomain(text),
    confidence: HEURISTIC_FALLBACK_CONFIDENCE,
    rejectionReason: 'quality_gate:low_confidence',
  }
}

function finalizeAiClassification(ai: Classification, row: SourceRow): Classification {
  const text = `${row.title ?? ''} ${row.raw_text ?? ''}`
  const domain = ai.quantum === 0 ? 'not_applicable' : normalizeDomain(ai.domain, text)
  const confidence = ai.confidence
  if (confidence === null || confidence < MIN_AI_CONFIDENCE) {
    return {
      quantum: ai.quantum,
      thai: ai.thai,
      domain,
      confidence: confidence ?? 0.2,
      rejectionReason: 'quality_gate:low_confidence',
    }
  }
  if (ai.quantum === 0) {
    return {
      quantum: 0,
      thai: 0,
      domain: 'not_applicable',
      confidence,
      rejectionReason: 'quality_gate:not_quantum_tech',
    }
  }
  if (ai.thai === 0) {
    return {
      quantum: 1,
      thai: 0,
      domain,
      confidence,
      rejectionReason: 'quality_gate:not_thailand_related',
    }
  }
  return { quantum: 1, thai: 1, domain, confidence, rejectionReason: null }
}

function isRejectedClassification(classification: Classification): boolean {
  if (classification.rejectionReason) return true
  if (classification.quantum === 0 || classification.thai === 0) return true
  return (
    classification.confidence !== null &&
    classification.confidence < MIN_PUBLIC_CONFIDENCE
  )
}

function toDedupeEntry(row: SourceRow, candidateIndex: number): DedupeEntry {
  return {
    platform: row.platform,
    url: row.url,
    title: row.title,
    raw_text: row.raw_text,
    channel_title: row.channel_title,
    view_count: row.view_count,
    like_count: row.like_count,
    comment_count: row.comment_count,
    published_year: row.published_year,
    candidateIndex,
  }
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(25_000),
  })
  const text = await res.text()
  if (!res.ok) {
    const hint = text.trim().slice(0, 200)
    throw new Error(`HTTP ${res.status} from ${new URL(url).host}${hint ? `: ${hint}` : ''}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    const hint = text.trim().slice(0, 120)
    throw new Error(hint ? `Non-JSON response: ${hint}` : 'Empty response from upstream')
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`)
  return res.text()
}

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function extractTag(block: string, tag: string): string | null {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  return match && match[1] ? decodeEntities(match[1]).trim() : null
}

function extractLink(block: string): string | null {
  const text = extractTag(block, 'link')
  if (text) return text
  const href = block.match(/<link[^>]*href="([^"]+)"/i)
  return href ? decodeEntities(href[1]!).trim() : null
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeBingLink(link: string): string {
  try {
    const url = new URL(link)
    if (url.hostname.endsWith('bing.com')) {
      const target = url.searchParams.get('url')
      if (target) return decodeURIComponent(target)
    }
  } catch {
    return link
  }
  return link
}

function extractJsonArray(content: string): unknown[] | null {
  const match = content.match(/\[[\s\S]*\]/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[0])
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

async function classifyBatch(
  rows: SourceRow[],
  offset: number,
  sessionId: string,
  options: IngestOptions
): Promise<Map<number, Classification>> {
  const map = new Map<number, Classification>()
  const baseUrl = (options.opencodeBaseUrl ?? OPENCODE_BASE_DEFAULT).replace(/\/+$/, '')
  const model = options.opencodeModel ?? OPENCODE_MODEL_DEFAULT

  const items = rows.map((row, index) => ({
    i: offset + index,
    title: row.title ?? '',
    source: row.channel_title ?? row.platform,
    text: (row.raw_text ?? '').slice(0, 300),
  }))

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${options.opencodeApiKey}`,
      'content-type': 'application/json',
      'user-agent': 'siamquantum-atlas/1.0',
      'x-opencode-session': sessionId,
    },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            'You classify items for a Thai quantum-technology research corpus. Strictly reject items that are not genuinely about quantum technology/science or the Thai quantum ecosystem. ' +
            'Set quantum = 0 for crypto/Bitcoin/Satoshi/blockchain/token "quantum hack" sensationalism or crypto market hype, unless it is genuine post-quantum cryptography research such as NIST FIPS 203/204/205, ML-KEM, ML-DSA, SLH-DSA, or quantum-resistant encryption research. ' +
            'Set quantum = 0 for multiverse, sci-fi, anime, movie, gaming, time-travel or other entertainment; pseudoscience, quantum mysticism, quantum healing/wellness/coffee/water, manifestation, law of attraction, astrology, horoscopes, amulets, religion, self-help or lifestyle uses of "quantum"/"ควอนตัม"; clickbait, spam, gambling, promotions, affiliate or advertising; and non-technical uses. ' +
            'Reject low-effort Shorts and YouTube videos with fewer than 50 views unless from an allowlisted academic, research or news channel. ' +
            'Be cautious: if uncertain whether an item is genuine quantum technology/science or genuinely Thai-related, set quantum = 0 or thai = 0 and give a low confidence. ' +
            'quantum = 1 only if the content is genuinely about quantum technology, quantum science, quantum computing, quantum sensing, quantum communications, quantum materials or quantum policy/education, else 0. ' +
            'thai = 1 only if the content relates to Thailand, Thai organizations/institutions, Thai language, or the Thai quantum ecosystem, else 0. ' +
            'domain = one of "quantum_computing", "quantum_sensing", "quantum_communication", "quantum_materials", "quantum_education", "quantum_policy_industry", "quantum_fundamentals", "quantum_information", "not_applicable". ' +
            'confidence = 0 to 1; use >= 0.75 only when clearly confident, and lower when uncertain. ' +
            'Respond ONLY with a JSON array like [{"i":0,"quantum":1,"thai":1,"domain":"quantum_computing","confidence":0.9}]. No markdown, no explanation.',
        },
        { role: 'user', content: JSON.stringify(items) },
      ],
    }),
  })

  const text = await response.text()
  if (!response.ok) {
    const hint = text.trim().slice(0, 160)
    throw new Error(`HTTP ${response.status} from ${new URL(baseUrl).host}${hint ? `: ${hint}` : ''}`)
  }

  let content = ''
  try {
    const payload = JSON.parse(text)
    content = payload?.choices?.[0]?.message?.content ?? ''
  } catch {
    throw new Error('AI gateway returned a non-JSON response')
  }

  const parsed = extractJsonArray(content)
  if (!parsed) throw new Error('AI response did not contain a JSON array')

  const parseFlag = (value: unknown): number =>
    value === 1 || value === true || value === '1' ? 1 : 0

  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Record<string, unknown>
    const index = Number(item.i)
    if (!Number.isFinite(index)) continue
    const domain = typeof item.domain === 'string' ? item.domain : null
    const rawConfidence = item.confidence
    const numericConfidence =
      typeof rawConfidence === 'number'
        ? rawConfidence
        : typeof rawConfidence === 'string' && rawConfidence.trim() !== ''
          ? Number(rawConfidence)
          : Number.NaN
    const confidence = Number.isFinite(numericConfidence)
      ? Math.max(0, Math.min(1, numericConfidence))
      : null
    map.set(index, {
      quantum: parseFlag(item.quantum),
      thai: parseFlag(item.thai),
      domain,
      confidence,
      rejectionReason: null,
    })
  }

  return map
}

async function classifyRows(
  rows: SourceRow[],
  options: IngestOptions,
  errors: string[]
): Promise<Map<number, Classification>> {
  const map = new Map<number, Classification>()
  if (!rows.length) return map
  if (!options.opencodeApiKey) {
    errors.push('ai: OPENCODE_API_KEY is not configured, using heuristic categorization')
    rows.forEach((row, index) => map.set(index, heuristicClassification(row)))
    return map
  }
  const sessionId = `siamquantum-atlas-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  for (let offset = 0; offset < rows.length; offset += AI_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + AI_BATCH_SIZE)
    try {
      const result = await classifyBatch(batch, offset, sessionId, options)
      for (const [key, value] of result) map.set(key, value)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      errors.push(`ai: batch ${offset / AI_BATCH_SIZE + 1} failed (${message})`)
      if (/Insufficient balance|HTTP 40[12]|FreeUsageLimit/i.test(message)) break
    }
  }
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!
    const assessment = assessSourceQuality(row)
    if (!assessment.accepted) {
      map.set(index, qualityGateRejection(assessment))
      continue
    }
    const classification = map.get(index)
    if (!classification) {
      map.set(index, heuristicClassification(row))
      continue
    }
    map.set(index, finalizeAiClassification(classification, row))
  }
  return map
}

async function insertSource(sql: SqlClient, row: SourceRow, classification?: Classification): Promise<boolean> {
  const fetchedAt = nowIso()
  const resolved: Classification = classification ?? {
    quantum: 1,
    thai: 1,
    domain: null,
    confidence: null,
    rejectionReason: null,
  }
  const rejected = isRejectedClassification(resolved)
  const quantum = rejected ? 0 : resolved.quantum === 1 ? 1 : 0
  const thai = rejected ? 0 : resolved.thai === 1 ? 1 : 0
  const inserted = await sql<{ id: number }[]>`
    INSERT INTO sources (
      platform, url, title, raw_text, published_year, fetched_at,
      view_count, like_count, comment_count,
      is_quantum_tech, is_thailand_related, quantum_domain,
      relevance_confidence, relevance_checked_at, rejection_reason,
      channel_id, channel_title, source_meta
    )
    VALUES (
      ${row.platform}, ${row.url}, ${row.title}, ${row.raw_text}, ${row.published_year}, ${fetchedAt},
      ${row.view_count}, ${row.like_count}, ${row.comment_count},
      ${quantum}, ${thai}, ${resolved.domain},
      ${resolved.confidence}, ${classification ? fetchedAt : null},
      ${resolved.rejectionReason},
      ${row.channel_id}, ${row.channel_title}, ${row.source_meta}
    )
    ON CONFLICT(url) DO NOTHING
    RETURNING id
  `
  return inserted.length > 0
}

async function fetchYoutubeJson(url: string): Promise<any> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await fetchJson(url)
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : ''
      if (!message.includes('HTTP 429') || /per day/i.test(message)) throw error
      await new Promise((resolve) => setTimeout(resolve, 3000 * (attempt + 1)))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('YouTube request failed')
}

async function ingestYoutube(sql: SqlClient, apiKey: string, errors: string[]): Promise<SourceRow[]> {
  const rows: SourceRow[] = []
  const publishedAfter = new Date(Date.now() - LOOKBACK_MS).toISOString()

  for (const query of YOUTUBE_QUERIES) {
    try {
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        order: 'date',
        regionCode: 'TH',
        relevanceLanguage: 'th',
        maxResults: '25',
        publishedAfter,
        q: query,
        key: apiKey,
      })
      const search = await fetchYoutubeJson(`${YOUTUBE_BASE}/search?${params.toString()}`)
      const ids: string[] = (search.items ?? [])
        .map((item: any) => item?.id?.videoId)
        .filter((id: unknown): id is string => typeof id === 'string')
      if (ids.length) {
        const detailsParams = new URLSearchParams({
          part: 'snippet,statistics',
          id: ids.join(','),
          key: apiKey,
        })
        const details = await fetchJson(`${YOUTUBE_BASE}/videos?${detailsParams.toString()}`)

        for (const item of details.items ?? []) {
          const snippet = item.snippet ?? {}
          const stats = item.statistics ?? {}
          if (!item.id) continue
          rows.push({
            platform: 'youtube',
            url: `https://www.youtube.com/watch?v=${item.id}`,
            title: snippet.title ?? null,
            raw_text: snippet.description ?? null,
            published_year: new Date(snippet.publishedAt ?? Date.now()).getFullYear(),
            view_count: Number(stats.viewCount ?? 0) || null,
            like_count: Number(stats.likeCount ?? 0) || null,
            comment_count: Number(stats.commentCount ?? 0) || null,
            channel_id: snippet.channelId ?? null,
            channel_title: snippet.channelTitle ?? null,
            source_meta: JSON.stringify({ query, ingest: 'manual' }),
          })
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      errors.push(`youtube: ${message}`)
      if (/per day/i.test(message)) break
    }
    await new Promise((resolve) => setTimeout(resolve, 800))
  }

  return rows
}

async function ingestRssFeeds(errors: string[]): Promise<SourceRow[]> {
  const rows: SourceRow[] = []
  const seen = new Set<string>()
  for (const [name, feedUrl] of RSS_FEEDS) {
    try {
      const xml = await fetchText(feedUrl)
      const blocks = xml.match(/<(?:item|entry)>[\s\S]*?<\/(?:item|entry)>/g) ?? []
      for (const block of blocks.slice(0, 50)) {
        const title = extractTag(block, 'title')
        const link = extractLink(block)
        if (!title || !link || seen.has(link)) continue
        const description = stripHtml(
          extractTag(block, 'description') ?? extractTag(block, 'summary') ?? ''
        )
        if (!QUANTUM_KEYWORDS.test(`${title} ${description}`)) continue
        seen.add(link)
        const dateStr =
          extractTag(block, 'pubDate') ??
          extractTag(block, 'published') ??
          extractTag(block, 'updated')
        const published = new Date(dateStr ?? '')
        rows.push({
          platform: 'web',
          url: link,
          title,
          raw_text: description.slice(0, 500) || null,
          published_year: Number.isNaN(published.getTime())
            ? new Date().getFullYear()
            : published.getFullYear(),
          view_count: null,
          like_count: null,
          comment_count: null,
          channel_id: null,
          channel_title: name,
          source_meta: JSON.stringify({ ingest: 'manual', via: 'rss' }),
        })
      }
    } catch (error) {
      errors.push(`rss ${name}: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
  }
  return rows
}

async function ingestBingNews(errors: string[]): Promise<SourceRow[]> {
  const rows: SourceRow[] = []
  const seen = new Set<string>()
  for (const query of BING_QUERIES) {
    try {
      const url = `${BING_BASE}?q=${encodeURIComponent(query)}&format=rss`
      const xml = await fetchText(url)
      const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? []
      for (const block of blocks.slice(0, 30)) {
        const title = extractTag(block, 'title')
        const rawLink = extractTag(block, 'link')
        const link = rawLink ? normalizeBingLink(rawLink) : null
        if (!title || !link || seen.has(link)) continue
        const description = stripHtml(extractTag(block, 'description') ?? '')
        if (!QUANTUM_KEYWORDS.test(`${title} ${description}`)) continue
        seen.add(link)
        const published = new Date(extractTag(block, 'pubDate') ?? '')
        rows.push({
          platform: 'web',
          url: link,
          title,
          raw_text: description.slice(0, 500) || null,
          published_year: Number.isNaN(published.getTime())
            ? new Date().getFullYear()
            : published.getFullYear(),
          view_count: null,
          like_count: null,
          comment_count: null,
          channel_id: null,
          channel_title: extractTag(block, 'source') ?? 'Bing News',
          source_meta: JSON.stringify({ query, ingest: 'manual', via: 'bing-news' }),
        })
      }
      await new Promise((resolve) => setTimeout(resolve, 1000))
    } catch (error) {
      errors.push(`bing: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
  }
  return rows
}

async function loadAcceptedExistingSources(sql: SqlClient): Promise<ExistingSourceRow[]> {
  const rows = await sql<ExistingSourceRow[]>`
    SELECT id, platform, url, title, raw_text, channel_title, view_count, like_count, comment_count,
           relevance_confidence, is_quantum_tech, is_thailand_related, rejection_reason, fetched_at, published_year
    FROM sources
    WHERE is_quantum_tech = 1 AND rejection_reason IS NULL
    LIMIT 5000
  `
  return rows.filter(
    (row) =>
      row.is_quantum_tech === 1 &&
      row.rejection_reason === null &&
      assessSourceQuality(row).accepted
  )
}

async function findDuplicateCandidateIndexes(
  sql: SqlClient,
  candidates: SourceRow[]
): Promise<Set<number>> {
  const existing = await loadAcceptedExistingSources(sql)
  const existingEntries: DedupeEntry[] = existing.map((row) => ({
    id: row.id,
    platform: row.platform,
    url: row.url,
    title: row.title,
    raw_text: row.raw_text,
    channel_title: row.channel_title,
    view_count: Math.max(Number(row.view_count ?? 0) || 0, 1_000_000_000),
    like_count: Math.max(Number(row.like_count ?? 0) || 0, 1_000_000_000),
    comment_count: Math.max(Number(row.comment_count ?? 0) || 0, 1_000_000_000),
    relevance_confidence: 1,
  }))
  const candidateEntries: DedupeEntry[] = []
  candidates.forEach((row, candidateIndex) => {
    if (assessSourceQuality(row).accepted) {
      candidateEntries.push(toDedupeEntry(row, candidateIndex))
    }
  })
  const { duplicates } = selectUniqueSources<DedupeEntry>([
    ...existingEntries,
    ...candidateEntries,
  ])
  const duplicateIndexes = new Set<number>()
  for (const duplicate of duplicates) {
    if (typeof duplicate.candidateIndex === 'number') {
      duplicateIndexes.add(duplicate.candidateIndex)
    }
  }
  return duplicateIndexes
}

async function backfillDomains(sql: SqlClient): Promise<number> {
  const rows = await sql<{ id: number; title: string | null; raw_text: string | null }[]>`
    SELECT id, title, raw_text FROM sources
    WHERE quantum_domain IS NULL AND is_quantum_tech = 1 AND is_thailand_related = 1
    LIMIT 500
  `
  let updated = 0
  for (const row of rows) {
    const domain = inferHeuristicDomain(`${row.title ?? ''} ${row.raw_text ?? ''}`)
    await sql`
      UPDATE sources
      SET quantum_domain = ${domain}
      WHERE id = ${row.id}
    `
    updated += 1
  }
  return updated
}

export async function manualIngest(sql: SqlClient, options: IngestOptions = {}): Promise<IngestResult> {
  const startedAt = Date.now()
  const started = nowIso()
  const taskName = options.taskName ?? 'manual'

  if (taskName === 'manual') {
    const [cooldown] = await sql<{ value: string }[]>`
      SELECT value FROM pipeline_meta WHERE key = 'last_manual_ingest_at' LIMIT 1
    `
    if (cooldown) {
      const elapsed = startedAt - Date.parse(cooldown.value)
      if (Number.isFinite(elapsed) && elapsed < COOLDOWN_MS) {
        const retryAfter = Math.ceil((COOLDOWN_MS - elapsed) / 1000)
        throw new Error(`cooldown:${retryAfter}`)
      }
    }
  }

  const errors: string[] = []
  const youtubeRows = options.youtubeApiKey
    ? await ingestYoutube(sql, options.youtubeApiKey, errors)
    : []
  if (!options.youtubeApiKey) errors.push('youtube: YOUTUBE_API_KEY is not configured')

  const bingRows = await ingestBingNews(errors)
  const feedRows = await ingestRssFeeds(errors)

  const uniqueByUrl = new Map<string, SourceRow>()
  for (const row of [...youtubeRows, ...bingRows, ...feedRows]) {
    if (!uniqueByUrl.has(row.url)) uniqueByUrl.set(row.url, row)
  }

  const allUrls = [...uniqueByUrl.keys()]
  const existingUrls = new Set<string>()
  for (let index = 0; index < allUrls.length; index += 100) {
    const chunk = allUrls.slice(index, index + 100)
    const placeholders = chunk.map(() => '?').join(',')
    const found = await sql.unsafe<{ url: string }[]>(
      `SELECT url FROM sources WHERE url IN (${placeholders})`,
      chunk
    )
    for (const row of found) existingUrls.add(row.url)
  }

  const candidates = [...uniqueByUrl.values()].filter((row) => !existingUrls.has(row.url))
  const duplicateCandidateIndexes = await findDuplicateCandidateIndexes(sql, candidates)
  const classifications = await classifyRows(candidates, options, errors)
  for (const candidateIndex of duplicateCandidateIndexes) {
    classifications.set(
      candidateIndex,
      rejectedClassification(formatRejectionReason('duplicate_title'))
    )
  }

  let inserted = 0
  let skipped = existingUrls.size
  let filtered = 0
  let youtube = 0
  let gdelt = 0
  let web = 0

  for (let index = 0; index < candidates.length; index += 1) {
    const row = candidates[index]!
    const classification =
      classifications.get(index) ?? rejectedClassification('quality_gate:low_confidence')
    if (isRejectedClassification(classification)) filtered += 1
    if (await insertSource(sql, row, classification)) {
      inserted += 1
      if (row.platform === 'youtube') youtube += 1
      else if (row.platform === 'gdelt') gdelt += 1
      else web += 1
    } else {
      skipped += 1
    }
  }

  const finished = nowIso()
  await backfillDomains(sql)
  const duration = (Date.now() - startedAt) / 1000
  const status = errors.length && !inserted ? 'failed' : 'success'
  await sql`
    INSERT INTO pipeline_runs (flow_name, task_name, status, started_at, finished_at, duration_s, error_text)
    VALUES ('ingest', ${taskName}, ${status}, ${started}, ${finished}, ${duration}, ${errors.length ? errors.join('; ') : null})
  `
  await sql`
    INSERT INTO pipeline_meta (key, value, updated_at) VALUES ('last_ingest_at', ${finished}, ${finished})
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `
  if (taskName === 'manual') {
    await sql`
      INSERT INTO pipeline_meta (key, value, updated_at) VALUES ('last_manual_ingest_at', ${finished}, ${finished})
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `
  }

  return {
    inserted,
    skipped,
    filtered,
    fetched: uniqueByUrl.size,
    youtube,
    gdelt,
    web,
    errors,
    last_ingest_at: finished,
  }
}
