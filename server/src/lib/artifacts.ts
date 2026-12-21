import { createHash } from 'node:crypto'
import { parseCsvRecords } from './csv'

export const MAX_ARTIFACT_BYTES = 50 * 1024 * 1024
export const MAX_SCORING_BYTES = 25 * 1024 * 1024

const ALLOWED_EXTENSIONS = new Set([
  'csv',
  'tsv',
  'json',
  'jsonl',
  'qasm',
  'parquet',
  'txt',
  'xlsx',
])

const SCORER_EXTENSIONS = new Set(['csv', 'tsv', 'json', 'jsonl', 'qasm'])

const MODEL_ALLOWED_EXTENSIONS = new Set([
  'safetensors',
  'onnx',
  'pt',
  'pth',
  'bin',
  'gguf',
  'h5',
  'keras',
  'pkl',
  'joblib',
  'qpy',
  'qasm',
  'json',
  'npz',
  'npy',
  'pb',
  'tflite',
  'zip',
])

export interface ArtifactMetadata {
  row_count: number | null
  schema_json: string | null
}

export function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.')
  return index >= 0 ? fileName.slice(index + 1).toLowerCase() : ''
}

export function isAllowedArtifact(fileName: string, _contentType?: string): boolean {
  return ALLOWED_EXTENSIONS.has(extensionOf(fileName))
}

export function isScorableArtifact(fileName: string): boolean {
  return SCORER_EXTENSIONS.has(extensionOf(fileName))
}

export function isAllowedModelArtifact(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.tar.gz') && lower.length > '.tar.gz'.length) return true
  return MODEL_ALLOWED_EXTENSIONS.has(extensionOf(fileName))
}

export function safeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? 'artifact'
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '')
  return cleaned || 'artifact'
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}

export function contentTypeForArtifact(fileName: string, declared: string): string {
  if (declared && declared !== 'application/octet-stream') return declared
  switch (extensionOf(fileName)) {
    case 'csv':
      return 'text/csv'
    case 'tsv':
      return 'text/tab-separated-values'
    case 'json':
      return 'application/json'
    case 'jsonl':
      return 'application/jsonl'
    case 'qasm':
      return 'text/plain'
    case 'parquet':
      return 'application/x-parquet'
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    default:
      return 'application/octet-stream'
  }
}

export function inspectArtifact(fileName: string, bytes: Uint8Array): ArtifactMetadata {
  const extension = extensionOf(fileName)
  try {
    if (extension === 'csv' || extension === 'tsv') {
      const records = parseCsvRecords(decodeText(bytes))
      if (records.columns.length === 0) return { row_count: null, schema_json: null }
      return {
        row_count: records.rows.length,
        schema_json: JSON.stringify({ format: 'csv', columns: records.columns }),
      }
    }

    if (extension === 'json') {
      const parsed: unknown = JSON.parse(decodeText(bytes))
      if (Array.isArray(parsed)) {
        const first = parsed.find(
          (entry) => entry !== null && typeof entry === 'object' && !Array.isArray(entry)
        )
        const columns =
          first && typeof first === 'object' && !Array.isArray(first) ? Object.keys(first) : []
        return {
          row_count: parsed.length,
          schema_json: JSON.stringify({ format: 'json', columns }),
        }
      }
      if (parsed !== null && typeof parsed === 'object') {
        return {
          row_count: Object.keys(parsed).length,
          schema_json: JSON.stringify({ format: 'json', columns: Object.keys(parsed) }),
        }
      }
      return { row_count: null, schema_json: null }
    }

    if (extension === 'jsonl') {
      const lines = decodeText(bytes)
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '')
      const first = lines[0] ? (JSON.parse(lines[0]) as unknown) : null
      const columns =
        first && typeof first === 'object' && !Array.isArray(first) ? Object.keys(first) : []
      return {
        row_count: lines.length,
        schema_json: JSON.stringify({ format: 'jsonl', columns }),
      }
    }

    if (extension === 'qasm') {
      return { row_count: null, schema_json: JSON.stringify({ format: 'qasm' }) }
    }
  } catch {
    return { row_count: null, schema_json: null }
  }

  return { row_count: null, schema_json: null }
}
