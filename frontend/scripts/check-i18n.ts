import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { th } from '../src/locales/th'

const FRONTEND_ROOT = resolve(import.meta.dir, '..')
const SRC_DIR = resolve(FRONTEND_ROOT, 'src')
const LOCALE_DIR = resolve(SRC_DIR, 'locales')
const FORMAT_HELPER = resolve(SRC_DIR, 'lib/format.ts')
const SKIP_T_CALL_FILES = new Set([
  resolve(SRC_DIR, 'composables/useLocale.ts'),
  resolve(SRC_DIR, 'lib/format.ts'),
])
const SKIP_FORMAT_SCAN_FILES = new Set([
  resolve(SRC_DIR, 'composables/useLocale.ts'),
  resolve(SRC_DIR, 'lib/format.ts'),
])

const ALLOWED_BRAND_AND_TECH_TERMS = [
  'SiamQuantum',
  'Atlas',
  'Qiskit',
  'PennyLane',
  'OpenQASM',
  'TypeScript',
  'Python',
  'PyTorch',
  'Pyodide',
  'WebAssembly',
  'Google Colab',
  'Google',
  'Colab',
  'YouTube',
  'GDELT',
  'BibTeX',
  'DenStream',
  'Mann-Kendall',
  'SHA-256',
  'JetBrains Mono',
  'IBM Plex Sans Thai',
  'IBM',
  'Plex',
  'Sans',
  'Thai',
  'Mono',
  'Tailwind',
  'Markdown',
  'KaTeX',
] as const

const PRESENTATION_ATTRS = new Set([
  'placeholder',
  'title',
  'aria-label',
  'alt',
  'aria-description',
  'aria-valuetext',
  'label',
  'content',
  'description',
  'subtitle',
  'empty-text',
  'heading',
  'hint',
])

interface Violation {
  file: string
  line: number
  message: string
}

function collectFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath))
    } else if (entry.isFile() && /\.(ts|vue)$/.test(entry.name)) {
      files.push(fullPath)
    }
  }
  return files.sort()
}

function lineNumberAt(source: string, index: number): number {
  let line = 1
  for (let i = 0; i < index && i < source.length; i++) {
    if (source[i] === '\n') line++
  }
  return line
}

function decodeEntity(entity: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  }
  if (entity.startsWith('&#x')) {
    const code = Number.parseInt(entity.slice(3, -1), 16)
    return Number.isFinite(code) ? String.fromCodePoint(code) : ' '
  }
  if (entity.startsWith('&#')) {
    const code = Number.parseInt(entity.slice(2, -1), 10)
    return Number.isFinite(code) ? String.fromCodePoint(code) : ' '
  }
  return named[entity.slice(1, -1)] ?? ' '
}

function hasHardcodedEnglish(text: string): boolean {
  let stripped = text.replace(/&(?:#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity) => decodeEntity(entity))
  stripped = stripped.replace(/\s+/g, ' ').trim()
  if (!stripped || !/[A-Za-z]/.test(stripped)) return false

  for (const term of ALLOWED_BRAND_AND_TECH_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    stripped = stripped.replace(new RegExp(`\\b${escaped}\\b`, 'g'), ' ')
  }

  stripped = stripped
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/--[a-z0-9-]+/gi, ' ')
    .replace(/\b[A-Z]{2,}(?:[-–][A-Z0-9]+)*\b/g, ' ')
    .replace(/\b[A-Za-z0-9_-]*\d[A-Za-z0-9_.-]*\b/g, ' ')
    .replace(/\.[a-z][a-z0-9-]*/gi, ' ')
    .replace(/\b(?:e\.g\.|i\.e\.|vs\.?)\b/gi, ' ')

  return /[A-Za-z]{2,}/.test(stripped)
}

function parseAttributes(tagText: string): Array<{ name: string; value: string; index: number }> {
  const attrs: Array<{ name: string; value: string; index: number }> = []
  const attrRe = /([:@#]?[A-Za-z_][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match: RegExpExecArray | null
  const start = tagText.indexOf(' ') + 1
  attrRe.lastIndex = Math.max(0, start)
  while ((match = attrRe.exec(tagText)) !== null) {
    const value = match[2] ?? match[3] ?? match[4]
    if (value === undefined) continue
    attrs.push({ name: match[1], value, index: match.index })
  }
  return attrs
}

function scanTemplate(
  source: string,
  file: string,
  templateStart: number,
  templateContent: string,
  violations: Violation[],
): void {
  let i = 0
  let textStart = 0

  function flushText(end: number) {
    if (end <= textStart) return
    const text = templateContent.slice(textStart, end)
    if (hasHardcodedEnglish(text)) {
      violations.push({
        file,
        line: lineNumberAt(source, templateStart + textStart),
        message: `Hardcoded English template text: ${JSON.stringify(text.trim().replace(/\s+/g, ' ').slice(0, 120))}`,
      })
    }
  }

  while (i < templateContent.length) {
    if (templateContent.startsWith('<!--', i)) {
      flushText(i)
      const end = templateContent.indexOf('-->', i + 4)
      i = end === -1 ? templateContent.length : end + 3
      textStart = i
      continue
    }

    if (templateContent.startsWith('{{', i)) {
      flushText(i)
      const end = templateContent.indexOf('}}', i + 2)
      i = end === -1 ? templateContent.length : end + 2
      textStart = i
      continue
    }

    if (templateContent[i] === '<') {
      flushText(i)
      let j = i + 1
      let quote: string | null = null
      while (j < templateContent.length) {
        const ch = templateContent[j]
        if (quote) {
          if (ch === quote) quote = null
        } else if (ch === '"' || ch === "'") {
          quote = ch
        } else if (ch === '>') {
          break
        }
        j++
      }
      const tagText = templateContent.slice(i, Math.min(j + 1, templateContent.length))
      for (const attr of parseAttributes(tagText)) {
        const name = attr.name
        if (name.startsWith(':') || name.startsWith('@') || name.startsWith('#') || name.startsWith('v-')) {
          continue
        }
        if (!PRESENTATION_ATTRS.has(name)) continue
        if (hasHardcodedEnglish(attr.value)) {
          violations.push({
            file,
            line: lineNumberAt(source, templateStart + i),
            message: `Hardcoded English ${name} attribute: ${JSON.stringify(attr.value.slice(0, 120))}`,
          })
        }
      }
      i = j < templateContent.length ? j + 1 : templateContent.length
      textStart = i
      continue
    }

    i++
  }

  flushText(templateContent.length)
}

function readStringLiteral(source: string, start: number): { value: string; end: number } | null {
  const quote = source[start]
  if (quote !== "'" && quote !== '"' && quote !== '`') return null
  let value = ''
  let i = start + 1
  while (i < source.length) {
    const ch = source[i]
    if (ch === '\\') {
      const next = source[i + 1]
      if (next === 'n') value += '\n'
      else if (next === 't') value += '\t'
      else if (next === 'r') value += '\r'
      else if (next === undefined) return null
      else value += next
      i += 2
      continue
    }
    if (quote === '`' && ch === '$' && source[i + 1] === '{') {
      return null
    }
    if (ch === quote) {
      return { value, end: i + 1 }
    }
    value += ch
    i++
  }
  return null
}

function scanTCalls(source: string, file: string, violations: Violation[], usedKeys: Set<string>): void {
  const callRe = /(?<![.\w$])t\(/g
  let match: RegExpExecArray | null
  while ((match = callRe.exec(source)) !== null) {
    let i = match.index + match[0].length
    while (i < source.length && /\s/.test(source[i])) i++
    const parsed = readStringLiteral(source, i)
    if (!parsed) {
      const exprEnd = source.indexOf('\n', i)
      const expr = source.slice(i, exprEnd === -1 ? source.length : exprEnd).split(')')[0].trim()
      violations.push({
        file,
        line: lineNumberAt(source, match.index),
        message: `Dynamic t() call cannot be verified statically: t(${expr.slice(0, 100)})`,
      })
      continue
    }
    usedKeys.add(parsed.value)
    if (!(parsed.value in th)) {
      violations.push({
        file,
        line: lineNumberAt(source, match.index),
        message: `Missing TH key: ${JSON.stringify(parsed.value)}`,
      })
    }
  }
}

function scanFormatters(source: string, file: string, violations: Violation[]): void {
  if (SKIP_FORMAT_SCAN_FILES.has(file) || file === FORMAT_HELPER) return
  const patterns: Array<{ re: RegExp; message: string }> = [
    {
      re: /(['"`])(?:en-US|en-GB|en_US|en_GB)\1/g,
      message: 'Hardcoded English locale in formatter; use @/lib/format helpers',
    },
    {
      re: /\.toLocale(?:Date|Time)?String\(\s*\)/g,
      message: 'Locale-free toLocale*String() call; use @/lib/format helpers',
    },
  ]
  for (const pattern of patterns) {
    let match: RegExpExecArray | null
    while ((match = pattern.re.exec(source)) !== null) {
      violations.push({
        file,
        line: lineNumberAt(source, match.index),
        message: pattern.message,
      })
    }
  }
}

const files = collectFiles(SRC_DIR)
const allViolations: Violation[] = []
const usedKeys = new Set<string>()

for (const file of files) {
  if (file.startsWith(LOCALE_DIR)) continue
  const source = readFileSync(file, 'utf8')
  const relPath = relative(FRONTEND_ROOT, file)

  if (!SKIP_T_CALL_FILES.has(file)) {
    scanTCalls(source, relPath, allViolations, usedKeys)
  }

  scanFormatters(source, file, allViolations)

  if (file.endsWith('.vue')) {
    const templateMatch = source.match(/<template(?:\s[^>]*)?>([\s\S]*)<\/template>/)
    if (templateMatch && templateMatch.index !== undefined) {
      const contentStart = templateMatch.index + templateMatch[0].indexOf('>') + 1
      scanTemplate(source, relPath, contentStart, templateMatch[1], allViolations)
    }
  }
}

const emptyTranslations = Object.entries(th).filter(([, value]) => value.trim() === '')
for (const [key] of emptyTranslations) {
  allViolations.push({
    file: 'src/locales/th',
    line: 0,
    message: `Empty TH translation for key: ${JSON.stringify(key)}`,
  })
}

const placeholderNames = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
for (const [key, value] of Object.entries(th)) {
  if (placeholderNames(key) !== placeholderNames(value)) {
    allViolations.push({
      file: 'src/locales/th',
      line: 0,
      message: `Placeholder mismatch for key: ${JSON.stringify(key)}`,
    })
  }
}

for (const key of Object.keys(th)) {
  if (!usedKeys.has(key)) {
    allViolations.push({
      file: 'src/locales/th',
      line: 0,
      message: `Unused TH key: ${JSON.stringify(key)}`,
    })
  }
}

if (allViolations.length > 0) {
  for (const violation of allViolations) {
    console.error(`${violation.file}:${violation.line}: ${violation.message}`)
  }
  console.error(`\nFound ${allViolations.length} i18n violation(s).`)
  process.exit(1)
}

console.log(`check:i18n passed — ${usedKeys.size} used keys / ${Object.keys(th).length} TH keys, 0 missing or unused keys, 0 hardcoded English UI violations, 0 hardcoded formatter locales.`)
process.exit(0)
