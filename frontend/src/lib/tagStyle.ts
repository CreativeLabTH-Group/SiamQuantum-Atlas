export type TagVariant =
  | 'blue'
  | 'violet'
  | 'pink'
  | 'yellow'
  | 'coral'
  | 'emerald'
  | 'danger'
  | 'neutral'

export const TAG_VARIANT_CYCLE: readonly TagVariant[] = [
  'blue',
  'violet',
  'pink',
  'yellow',
  'coral',
  'emerald',
]

const EXACT_VARIANTS: Record<string, TagVariant> = {
  qiskit: 'violet',
  pennylane: 'pink',
  cirq: 'coral',
  python: 'blue',
  qasm: 'yellow',
  openqasm: 'yellow',
  'open-qasm': 'yellow',
  typescript: 'blue',
  javascript: 'yellow',
  jupyter: 'coral',
  pytorch: 'coral',
  torch: 'coral',
  tensorflow: 'coral',
  numpy: 'blue',
  rust: 'coral',
  cpp: 'blue',
  'c++': 'blue',
  arxiv: 'coral',
  github: 'neutral',
  huggingface: 'yellow',
  medium: 'neutral',
  youtube: 'coral',
  csv: 'blue',
  tsv: 'blue',
  json: 'violet',
  jsonl: 'pink',
  parquet: 'coral',
  xlsx: 'emerald',
  txt: 'neutral',

  mit: 'emerald',
  'apache-2.0': 'yellow',
  'apache 2.0': 'yellow',
  'apache2': 'yellow',
  'cc-by-4.0': 'blue',
  'cc-by-sa-4.0': 'blue',
  'cc0-1.0': 'emerald',
  'bsd-3-clause': 'coral',
  'gpl-3.0': 'coral',
  'lgpl-3.0': 'violet',
  'mpl-2.0': 'pink',
  unlicensed: 'neutral',

  public: 'blue',
  private: 'danger',
  internal: 'violet',
  active: 'emerald',
  inactive: 'neutral',
  completed: 'emerald',
  complete: 'emerald',
  succeeded: 'emerald',
  success: 'emerald',
  failed: 'danger',
  error: 'danger',
  closed: 'danger',
  archived: 'neutral',
  draft: 'neutral',
  queued: 'yellow',
  pending: 'yellow',
  warning: 'yellow',
  approved: 'emerald',
  rejected: 'danger',
  featured: 'yellow',
  joined: 'emerald',
  published: 'emerald',
  latest: 'blue',
  version: 'blue',
  unpublished: 'neutral',

  'quantum-computing': 'violet',
  'circuit-synthesis': 'violet',
  'quantum-chemistry': 'pink',
  'quantum-machine-learning': 'pink',
  'quantum-optimization': 'coral',
  'quantum-simulation': 'blue',
  'error-correction': 'violet',
  optimization: 'coral',
  simulation: 'blue',
  regression: 'coral',
  classification: 'blue',
  clustering: 'violet',
  fidelity: 'coral',
  accuracy: 'blue',
  f1: 'violet',
  rmse: 'coral',
  'gate-count': 'yellow',
  gate_count: 'yellow',
  'gate count': 'yellow',
  ascending: 'blue',
  descending: 'coral',

  beginner: 'emerald',
  intro: 'emerald',
  intermediate: 'yellow',
  advanced: 'coral',

  dataset: 'blue',
  datasets: 'blue',
  benchmark: 'coral',
  benchmarks: 'coral',
  competition: 'coral',
  competitions: 'coral',
  model: 'pink',
  models: 'pink',
  notebook: 'pink',
  notebooks: 'pink',
  course: 'emerald',
  courses: 'emerald',
  neural: 'pink',
  neuralnetwork: 'pink',
  'neural-network': 'pink',
  vqe: 'pink',
  qaoa: 'violet',
  'machine-learning': 'pink',
  deeplearning: 'pink',
  'deep-learning': 'pink',
  supervised: 'violet',
  unsupervised: 'pink',
  reinforcement: 'coral',
}

const SUBSTRING_RULES: ReadonlyArray<[string, TagVariant]> = [
  ['qiskit', 'violet'],
  ['pennylane', 'pink'],
  ['cirq', 'coral'],
  ['python', 'blue'],
  ['qasm', 'yellow'],
  ['typescript', 'blue'],
  ['javascript', 'yellow'],
  ['pytorch', 'coral'],
  ['tensorflow', 'coral'],
  ['numpy', 'blue'],
  ['quantum-computing', 'violet'],
  ['circuit-synthesis', 'violet'],
  ['apache', 'yellow'],
  ['regression', 'coral'],
  ['fidelity', 'coral'],
  ['classification', 'blue'],
  ['beginner', 'emerald'],
  ['intermediate', 'yellow'],
  ['advanced', 'coral'],
  ['neural', 'pink'],
  ['vqe', 'pink'],
]

function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/[\s_]+/g, '-')
}

function hashTag(tag: string): number {
  let hash = 2166136261
  for (let index = 0; index < tag.length; index += 1) {
    hash ^= tag.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function getTagVariant(tag: string): TagVariant {
  const raw = tag.trim().toLowerCase()
  const key = normalizeTag(tag)
  if (!key) return 'neutral'
  if (EXACT_VARIANTS[key]) return EXACT_VARIANTS[key]
  if (EXACT_VARIANTS[raw]) return EXACT_VARIANTS[raw]
  for (const [needle, variant] of SUBSTRING_RULES) {
    if (key.includes(needle)) return variant
  }
  return TAG_VARIANT_CYCLE[hashTag(key) % TAG_VARIANT_CYCLE.length]
}
