import { parseCsvRecords } from './csv'

export const SCORER_METRICS = ['accuracy', 'f1', 'rmse', 'fidelity', 'gate_count'] as const
export type ScorerMetric = (typeof SCORER_METRICS)[number]
export type ScorerDirection = 'asc' | 'desc'
export type ScorerFormat = 'csv' | 'tsv' | 'json' | 'jsonl' | 'qasm'

export interface ScorerConfig {
  format?: ScorerFormat
  id_column?: string
  prediction_column?: string
  target_column?: string
  positive_label?: string
  gate_metric?: 'two_qubit' | 'total'
  [key: string]: unknown
}

export interface ScoreInput {
  metric: ScorerMetric
  config: ScorerConfig
  submission: { content: string; fileName: string }
  groundTruth?: { content: string; fileName: string }
}

export interface ScoreResult {
  score: number
  metrics: Record<string, number>
  sample_count: number | null
}

export class ScorerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ScorerError'
  }
}

interface ParsedRecords {
  columns: string[]
  rows: Array<Record<string, string>>
}

interface Series {
  ids: string[] | null
  values: string[]
  valueKey: string
}

interface QasmStats {
  qubitCount: number
  gateCount: number
  twoQubitGateCount: number
  depth: number
}

function round(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

function detectFormat(fileName: string, config: ScorerConfig): ScorerFormat {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase()
  if (extension === 'csv') return 'csv'
  if (extension === 'tsv') return 'tsv'
  if (extension === 'jsonl') return 'jsonl'
  if (extension === 'json') return 'json'
  if (extension === 'qasm') return 'qasm'
  return config.format ?? 'csv'
}

function normalizeJsonRow(row: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      value === null || value === undefined
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value),
    ])
  )
}

function recordsFromJsonArray(items: unknown[]): ParsedRecords {
  if (items.length === 0) return { columns: [], rows: [] }
  const objectRows = items.filter(
    (entry) => entry !== null && typeof entry === 'object' && !Array.isArray(entry)
  )
  if (objectRows.length === 0) {
    return {
      columns: ['value'],
      rows: items.map((entry) => ({ value: entry === null || entry === undefined ? '' : String(entry) })),
    }
  }
  const rows = objectRows.map((entry) => normalizeJsonRow(entry as Record<string, unknown>))
  return { columns: Array.from(new Set(rows.flatMap((row) => Object.keys(row)))), rows }
}

function parseJsonlRecords(text: string): ParsedRecords {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length === 0) return { columns: [], rows: [] }

  const rows: Array<Record<string, string>> = []
  for (const line of lines) {
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      throw new ScorerError('Artifact is not valid JSONL.')
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ScorerError('Each JSONL line must be a JSON object.')
    }
    rows.push(normalizeJsonRow(parsed as Record<string, unknown>))
  }
  return { columns: Array.from(new Set(rows.flatMap((row) => Object.keys(row)))), rows }
}

function parseJsonRecords(text: string): ParsedRecords {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ScorerError('Artifact is not valid JSON.')
  }

  if (Array.isArray(parsed)) {
    return recordsFromJsonArray(parsed)
  }

  if (parsed !== null && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>
    const arrayKey = ['data', 'rows', 'items', 'predictions', 'targets'].find((key) =>
      Array.isArray(record[key])
    )
    if (arrayKey) return recordsFromJsonArray(record[arrayKey] as unknown[])

    const rows: Array<Record<string, string>> = []
    for (const [key, entry] of Object.entries(record)) {
      const row: Record<string, string> = { id: key }
      if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
        Object.assign(row, normalizeJsonRow(entry as Record<string, unknown>))
      } else {
        row.value = entry === null || entry === undefined ? '' : String(entry)
      }
      rows.push(row)
    }
    return { columns: Array.from(new Set(rows.flatMap((row) => Object.keys(row)))), rows }
  }

  throw new ScorerError('JSON artifact must be an array or object.')
}

function recordsFromText(
  content: string,
  fileName: string,
  config: ScorerConfig
): { format: ScorerFormat; records: ParsedRecords } {
  const format = detectFormat(fileName, config)
  if (format === 'qasm') return { format, records: { columns: [], rows: [] } }
  if (format === 'jsonl') return { format, records: parseJsonlRecords(content) }
  if (format === 'json') return { format, records: parseJsonRecords(content) }
  if (format === 'tsv') return { format, records: parseCsvRecords(content, '\t') }
  return { format, records: parseCsvRecords(content) }
}

function extractSeries(
  records: ParsedRecords,
  idColumn: string,
  preferredValueColumn: string | undefined
): Series {
  const { columns, rows } = records
  if (rows.length === 0) throw new ScorerError('Artifact contains no data rows.')

  const idKey = columns.includes(idColumn) ? idColumn : columns.includes('id') ? 'id' : null
  const candidates = columns.filter((column) => column !== idKey)
  if (candidates.length === 0) throw new ScorerError('Artifact does not contain a value column.')

  const valueKey =
    (preferredValueColumn && columns.includes(preferredValueColumn)
      ? preferredValueColumn
      : undefined) ??
    (candidates.includes('prediction') ? 'prediction' : undefined) ??
    (candidates.includes('target') ? 'target' : undefined) ??
    (candidates.includes('value') ? 'value' : undefined) ??
    (candidates.includes('score') ? 'score' : undefined) ??
    candidates[0]
  if (!valueKey) throw new ScorerError('Artifact does not contain a value column.')

  const values = rows.map((row) => (row[valueKey] ?? '').trim())
  if (values.some((value) => value === '')) {
    throw new ScorerError(`Artifact has empty values in column "${valueKey}".`)
  }

  let ids: string[] | null = null
  if (idKey) {
    ids = rows.map((row) => (row[idKey] ?? '').trim())
    if (ids.some((id) => id === '')) {
      throw new ScorerError(`Artifact has empty ids in column "${idKey}".`)
    }
  }

  return { ids, values, valueKey }
}

function alignSeries(
  truth: Series,
  prediction: Series
): { targets: string[]; predictions: string[] } {
  if ((truth.ids && !prediction.ids) || (!truth.ids && prediction.ids)) {
    throw new ScorerError('Both ground truth and prediction must include an id column, or neither.')
  }

  if (truth.ids && prediction.ids) {
    const truthSeen = new Set<string>()
    for (const id of truth.ids) {
      if (truthSeen.has(id)) throw new ScorerError(`Ground truth contains duplicate id "${id}".`)
      truthSeen.add(id)
    }
    if (truth.ids.length !== prediction.ids.length) {
      throw new ScorerError(
        `Prediction row count (${prediction.ids.length}) does not match ground truth (${truth.ids.length}).`
      )
    }
    const predictionsById = new Map<string, string>()
    for (let index = 0; index < prediction.ids.length; index += 1) {
      const id = prediction.ids[index] ?? ''
      if (predictionsById.has(id)) throw new ScorerError(`Prediction contains duplicate id "${id}".`)
      predictionsById.set(id, prediction.values[index] ?? '')
    }
    const targets: string[] = []
    const predictions: string[] = []
    for (let index = 0; index < truth.ids.length; index += 1) {
      const id = truth.ids[index] ?? ''
      const value = predictionsById.get(id)
      if (value === undefined) throw new ScorerError(`Prediction is missing id "${id}".`)
      targets.push(truth.values[index] ?? '')
      predictions.push(value)
    }
    return { targets, predictions }
  }

  if (truth.values.length !== prediction.values.length) {
    throw new ScorerError(
      `Prediction row count (${prediction.values.length}) does not match ground truth (${truth.values.length}).`
    )
  }
  return { targets: truth.values, predictions: prediction.values }
}

function numericValues(values: string[], label: string): number[] {
  const numbers = values.map((value) => Number(value))
  if (numbers.some((value) => !Number.isFinite(value))) {
    throw new ScorerError(`${label} values must be numeric.`)
  }
  return numbers
}

function binaryF1(targets: string[], predictions: string[], positiveLabel: string): number {
  let truePositive = 0
  let falsePositive = 0
  let falseNegative = 0
  for (let index = 0; index < targets.length; index += 1) {
    const target = targets[index] === positiveLabel
    const predicted = predictions[index] === positiveLabel
    if (target && predicted) truePositive += 1
    else if (!target && predicted) falsePositive += 1
    else if (target && !predicted) falseNegative += 1
  }
  const denominator = 2 * truePositive + falsePositive + falseNegative
  return denominator === 0 ? 0 : (2 * truePositive) / denominator
}

function splitTopLevelQasmStatements(text: string): string[] {
  const statements: string[] = []
  let current = ''
  let braceDepth = 0

  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index] ?? ''
    if (ch === '{') {
      braceDepth += 1
      current += ch
      continue
    }
    if (ch === '}') {
      if (braceDepth === 0) throw new ScorerError('QASM circuit contains unmatched closing brace.')
      braceDepth -= 1
      current += ch
      if (braceDepth === 0) {
        const trimmed = current.trim()
        if (trimmed) statements.push(trimmed)
        current = ''
      }
      continue
    }
    if (ch === ';' && braceDepth === 0) {
      const trimmed = current.trim()
      if (trimmed) statements.push(trimmed)
      current = ''
      continue
    }
    current += ch
  }

  if (braceDepth !== 0) throw new ScorerError('QASM circuit contains unclosed block.')
  if (current.trim()) {
    throw new ScorerError(`QASM statement missing semicolon: "${current.trim().slice(0, 40)}".`)
  }
  return statements
}

function parseGateCall(compact: string): { gateName: string; operandsText: string } | null {
  const nameMatch = compact.match(/^([A-Za-z_]\w*)\s*(.*)$/)
  if (!nameMatch) return null
  const gateName = nameMatch[1] ?? ''
  let rest = (nameMatch[2] ?? '').trim()

  if (rest.startsWith('(')) {
    let depth = 0
    let end = -1
    for (let index = 0; index < rest.length; index += 1) {
      const ch = rest[index] ?? ''
      if (ch === '(') depth += 1
      else if (ch === ')') {
        depth -= 1
        if (depth === 0) {
          end = index
          break
        }
      }
    }
    if (end < 0) throw new ScorerError('QASM gate parameter list has unmatched parentheses.')
    rest = rest.slice(end + 1).trim()
  }

  return { gateName, operandsText: rest }
}

function analyzeQasm(source: string): QasmStats {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  const statements = splitTopLevelQasmStatements(text)

  const registers = new Map<string, number>()
  const lastLayer = new Map<string, number>()
  let hasHeaderOrDecl = false
  let qubitCount = 0
  let gateCount = 0
  let twoQubitGateCount = 0
  let depth = 0

  for (const statement of statements) {
    const compact = statement.replace(/\s+/g, ' ')
    const lower = compact.toLowerCase()

    if (/^openqasm\s+\d+(?:\.\d+)?$/i.test(compact)) {
      hasHeaderOrDecl = true
      continue
    }
    if (/^include\s+"[^"]+"$/i.test(compact)) continue

    const qreg = compact.match(/^qreg\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/i)
    if (qreg) {
      hasHeaderOrDecl = true
      const name = qreg[1] ?? ''
      const size = Number(qreg[2])
      registers.set(name, size)
      qubitCount += size
      continue
    }

    const qubitArrayDecl = compact.match(/^qubit\s*\[\s*(\d+)\s*\]\s*([A-Za-z_]\w*)$/i)
    if (qubitArrayDecl) {
      hasHeaderOrDecl = true
      const size = Number(qubitArrayDecl[1])
      const name = qubitArrayDecl[2] ?? ''
      registers.set(name, size)
      qubitCount += size
      continue
    }

    const qubitSingleDecl = compact.match(/^qubit\s+([A-Za-z_]\w*)$/i)
    if (qubitSingleDecl) {
      hasHeaderOrDecl = true
      const name = qubitSingleDecl[1] ?? ''
      registers.set(name, 1)
      qubitCount += 1
      continue
    }

    if (/^(?:creg|cbit|bit)\b/i.test(lower)) continue
    if (/^(?:gate|opaque)\b/i.test(lower)) continue
    if (/^(?:barrier|measure|reset)\b/i.test(lower)) continue

    const parsed = parseGateCall(compact)
    if (!parsed || !parsed.operandsText) {
      throw new ScorerError(`Unrecognized QASM statement: "${compact.slice(0, 60)}".`)
    }

    const rawOperands = parsed.operandsText.split(',').map((operand) => operand.trim())
    if (rawOperands.some((operand) => !operand)) {
      throw new ScorerError(`Malformed QASM gate operands in "${compact.slice(0, 60)}".`)
    }

    const operands: string[] = []
    for (const operand of rawOperands) {
      const indexed = operand.match(/^([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/)
      if (indexed) {
        const regName = indexed[1] ?? ''
        const idx = Number(indexed[2])
        const regSize = registers.get(regName)
        if (regSize === undefined || idx >= regSize) {
          throw new ScorerError(`QASM operand "${operand}" references an undeclared or out-of-range qubit.`)
        }
        operands.push(`${regName}[${idx}]`)
        continue
      }

      const bare = operand.match(/^([A-Za-z_]\w*)$/)
      if (bare) {
        const regName = bare[1] ?? ''
        const regSize = registers.get(regName)
        if (regSize === undefined) {
          throw new ScorerError(`QASM operand "${operand}" references an undeclared register.`)
        }
        for (let index = 0; index < regSize; index += 1) {
          operands.push(`${regName}[${index}]`)
        }
        continue
      }

      throw new ScorerError(`Malformed QASM operand "${operand}".`)
    }

    const uniqueQubits = new Set(operands)
    if (operands.length >= 2 && uniqueQubits.size < operands.length) {
      throw new ScorerError('Multi-qubit gate cannot target the same qubit more than once.')
    }

    gateCount += 1
    if (uniqueQubits.size >= 2) twoQubitGateCount += 1

    let layer = 1
    for (const qubit of uniqueQubits) {
      layer = Math.max(layer, (lastLayer.get(qubit) ?? 0) + 1)
    }
    for (const qubit of uniqueQubits) lastLayer.set(qubit, layer)
    depth = Math.max(depth, layer)
  }

  if (!hasHeaderOrDecl || qubitCount <= 0) {
    throw new ScorerError('QASM circuit does not declare any qubits.')
  }
  return { qubitCount, gateCount, twoQubitGateCount, depth }
}

export function scoreSubmission(input: ScoreInput): ScoreResult {
  if (input.metric === 'gate_count') {
    const format = detectFormat(input.submission.fileName, input.config)
    if (format !== 'qasm') {
      throw new ScorerError('The gate_count metric requires a .qasm submission.')
    }
    const stats = analyzeQasm(input.submission.content)
    if (stats.gateCount === 0) {
      throw new ScorerError('QASM circuit contains no gate operations.')
    }
    const gateMetric = input.config.gate_metric === 'total' ? 'total' : 'two_qubit'
    const score = gateMetric === 'total' ? stats.gateCount : stats.twoQubitGateCount
    return {
      score,
      metrics: {
        qubit_count: stats.qubitCount,
        gate_count: stats.gateCount,
        two_qubit_gate_count: stats.twoQubitGateCount,
        depth: stats.depth,
      },
      sample_count: null,
    }
  }

  if (!input.groundTruth) {
    throw new ScorerError('A ground truth artifact is required for this metric.')
  }

  const submission = recordsFromText(
    input.submission.content,
    input.submission.fileName,
    input.config
  )
  const truth = recordsFromText(input.groundTruth.content, input.groundTruth.fileName, input.config)
  if (submission.format === 'qasm' || truth.format === 'qasm') {
    throw new ScorerError('QASM artifacts only support the gate_count metric.')
  }

  const predictionSeries = extractSeries(
    submission.records,
    input.config.id_column ?? 'id',
    input.config.prediction_column ?? 'prediction'
  )
  const truthSeries = extractSeries(
    truth.records,
    input.config.id_column ?? 'id',
    input.config.target_column ?? 'target'
  )
  const { targets, predictions } = alignSeries(truthSeries, predictionSeries)
  const sampleCount = targets.length

  if (input.metric === 'accuracy') {
    let correct = 0
    for (let index = 0; index < targets.length; index += 1) {
      if (targets[index] === predictions[index]) correct += 1
    }
    const score = round(correct / sampleCount)
    return { score, metrics: { accuracy: score }, sample_count: sampleCount }
  }

  if (input.metric === 'f1') {
    const labels = Array.from(new Set([...targets, ...predictions]))
    const configuredPositive = input.config.positive_label
    if (configuredPositive) {
      const score = round(binaryF1(targets, predictions, configuredPositive))
      return { score, metrics: { f1: score }, sample_count: sampleCount }
    }
    if (labels.every((label) => label === '0' || label === '1')) {
      const score = round(binaryF1(targets, predictions, '1'))
      return { score, metrics: { f1: score }, sample_count: sampleCount }
    }
    if (labels.every((label) => label === 'true' || label === 'false')) {
      const score = round(binaryF1(targets, predictions, 'true'))
      return { score, metrics: { f1: score }, sample_count: sampleCount }
    }
    const perLabel = labels.map((label) => binaryF1(targets, predictions, label))
    const score = round(perLabel.reduce((sum, value) => sum + value, 0) / perLabel.length)
    return {
      score,
      metrics: { f1_macro: score, label_count: labels.length },
      sample_count: sampleCount,
    }
  }

  if (input.metric === 'rmse') {
    const targetNumbers = numericValues(targets, 'Ground truth')
    const predictionNumbers = numericValues(predictions, 'Prediction')
    const squaredError = targetNumbers.reduce((sum, target, index) => {
      const difference = (predictionNumbers[index] ?? 0) - target
      return sum + difference * difference
    }, 0)
    const score = round(Math.sqrt(squaredError / sampleCount))
    return { score, metrics: { rmse: score }, sample_count: sampleCount }
  }

  if (input.metric === 'fidelity') {
    const targetNumbers = numericValues(targets, 'Ground truth')
    const predictionNumbers = numericValues(predictions, 'Prediction')
    const outOfRange = [...targetNumbers, ...predictionNumbers].some(
      (value) => value < 0 || value > 1
    )
    if (outOfRange) throw new ScorerError('Fidelity values must be between 0 and 1.')
    const meanAbsoluteError =
      targetNumbers.reduce((sum, target, index) => {
        return sum + Math.abs((predictionNumbers[index] ?? 0) - target)
      }, 0) / sampleCount
    const score = round(Math.min(1, Math.max(0, 1 - meanAbsoluteError)))
    return {
      score,
      metrics: { fidelity: score, mean_absolute_error: round(meanAbsoluteError) },
      sample_count: sampleCount,
    }
  }

  throw new ScorerError(`Unsupported metric "${input.metric}".`)
}
