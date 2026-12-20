import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const FRONTEND_ROOT = resolve(import.meta.dir, '..')
const PAGES_DIR = resolve(FRONTEND_ROOT, 'src/pages')
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g

function collectVueFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectVueFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith('.vue')) {
      files.push(fullPath)
    }
  }
  return files.sort()
}

interface Violation {
  file: string
  line: number
  match: string
}

function scanFile(filePath: string): Violation[] {
  const content = readFileSync(filePath, 'utf8')
  const relPath = relative(FRONTEND_ROOT, filePath)
  const lines = content.split(/\r?\n/)
  const violations: Violation[] = []
  let inHtmlComment = false

  for (let idx = 0; idx < lines.length; idx++) {
    let line = lines[idx]

    // Strip HTML comments (<!-- ... -->) so commented-out markup does not trigger false positives
    if (inHtmlComment) {
      const endIdx = line.indexOf('-->')
      if (endIdx === -1) {
        continue
      }
      line = line.slice(endIdx + 3)
      inHtmlComment = false
    }

    while (true) {
      const startIdx = line.indexOf('<!--')
      if (startIdx === -1) break
      const endIdx = line.indexOf('-->', startIdx + 4)
      if (endIdx === -1) {
        line = line.slice(0, startIdx)
        inHtmlComment = true
        break
      }
      line = line.slice(0, startIdx) + line.slice(endIdx + 3)
    }

    HEX_COLOR_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = HEX_COLOR_RE.exec(line)) !== null) {
      violations.push({
        file: relPath,
        line: idx + 1,
        match: match[0],
      })
    }
  }

  return violations
}

const vueFiles = collectVueFiles(PAGES_DIR)
const allViolations: Violation[] = []

for (const file of vueFiles) {
  allViolations.push(...scanFile(file))
}

if (allViolations.length > 0) {
  for (const v of allViolations) {
    console.log(`${v.file}:${v.line}: ${v.match}`)
  }
  console.error(`\nFound ${allViolations.length} raw hex color violation(s) across ${vueFiles.length} page file(s).`)
  process.exit(1)
}

console.log(`check:ui passed — 0 raw hex color violations across ${vueFiles.length} page file(s).`)
process.exit(0)
