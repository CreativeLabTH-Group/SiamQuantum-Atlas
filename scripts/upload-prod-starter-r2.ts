import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

interface ManifestEntry {
  key: string
  file: string
  contentType: string
}

const ROOT = resolve(import.meta.dir, '..')
const MANIFEST_DIR = resolve(ROOT, 'tmp/prod-starter-r2')
const MANIFEST_PATH = resolve(MANIFEST_DIR, 'manifest.json')
const WRANGLER_BIN = './worker/node_modules/.bin/wrangler'
const WRANGLER_CONFIG = 'worker/wrangler.jsonc'
const BUCKET = 'qatlas-storage'

function loadManifest(): ManifestEntry[] {
  const parsed: unknown = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
  if (!Array.isArray(parsed)) {
    throw new Error('Manifest must be a JSON array of { key, file, contentType } entries.')
  }
  const entries: ManifestEntry[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Manifest contains a non-object entry.')
    }
    const record = item as Record<string, unknown>
    if (
      typeof record.key !== 'string' ||
      typeof record.file !== 'string' ||
      typeof record.contentType !== 'string' ||
      record.key.trim() === '' ||
      record.file.trim() === '' ||
      record.contentType.trim() === ''
    ) {
      throw new Error('Manifest entry requires non-empty key, file, and contentType strings.')
    }
    entries.push({ key: record.key, file: record.file, contentType: record.contentType })
  }
  return entries
}

function resolveArtifactFile(file: string): string {
  const fromRoot = resolve(ROOT, file)
  if (existsSync(fromRoot)) return fromRoot
  const fromManifest = resolve(MANIFEST_DIR, file)
  if (existsSync(fromManifest)) return fromManifest
  throw new Error(`Artifact file not found: ${file}`)
}

function main(): void {
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(`Manifest not found: ${MANIFEST_PATH}. Run bun scripts/build-prod-starter.ts first.`)
  }
  if (!existsSync(resolve(ROOT, WRANGLER_BIN))) {
    throw new Error(`Wrangler binary not found: ${WRANGLER_BIN}. Install worker dependencies first.`)
  }
  const manifest = loadManifest()
  if (manifest.length === 0) {
    throw new Error('Manifest has no artifacts to upload.')
  }

  for (const [index, entry] of manifest.entries()) {
    const filePath = resolveArtifactFile(entry.file)
    const objectKey = `${BUCKET}/${entry.key}`
    console.log(`[${index + 1}/${manifest.length}] Uploading ${objectKey} from ${entry.file}`)
    const result = spawnSync(
      'bun',
      [
        '--bun',
        WRANGLER_BIN,
        'r2',
        'object',
        'put',
        objectKey,
        '--file',
        filePath,
        '--content-type',
        entry.contentType,
        '--remote',
        '--config',
        WRANGLER_CONFIG,
      ],
      { cwd: ROOT, stdio: 'inherit' },
    )
    if (result.error) throw result.error
    if (result.status !== 0) {
      throw new Error(
        `Wrangler R2 upload failed for ${entry.key} with exit code ${result.status ?? 'unknown'}.`,
      )
    }
  }
  console.log(`Uploaded ${manifest.length} R2 artifacts to ${BUCKET}.`)
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
