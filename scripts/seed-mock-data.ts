import { Database } from 'bun:sqlite'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { ensureSqliteSchema } from '../server/src/db/sqlite'

const root = resolve(import.meta.dir, '..')
const db = new Database(resolve(root, 'data/processed/siamquantum_atlas.db'))
const storageRoot = resolve(root, 'data/processed/storage')
db.exec('PRAGMA foreign_keys = ON')
ensureSqliteSchema(db)

const NOW = Date.now()
const ago = (days: number, hours = 0) => new Date(NOW - days * 86_400_000 - hours * 3_600_000).toISOString()
const fromNow = (days: number) => new Date(NOW + days * 86_400_000).toISOString()
const md5 = (value: string) => createHash('md5').update(value).digest('hex')
const sha = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

function one<T>(sql: string, ...params: unknown[]): T | undefined {
  return db.prepare(sql).get(...(params as never[])) as T | undefined
}
function run(sql: string, ...params: unknown[]): void {
  db.prepare(sql).run(...(params as never[]))
}
function storage(key: string, content: string | Uint8Array, contentType: string): void {
  const target = resolve(storageRoot, key)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
  writeFileSync(`${target}.meta.json`, JSON.stringify({ contentType }))
}
const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
const toCsv = (columns: string[], rows: unknown[][]) =>
  [columns.join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\n') + '\n'

type User = { key: string; name: string; email: string; org: string; focus: string; citation: string; bio: string }
const researchers: User[] = [
  { key: 'ananya', name: 'Dr. Ananya Chaiyaporn', email: 'ananya.chaiyaporn@siamquantum.test', org: 'Chulalongkorn University Quantum Lab', focus: 'Quantum Error Correction', citation: 'Ananya et al., Quantum 2025', bio: 'Surface-code decoding and quantum error correction research.' },
  { key: 'nattapong', name: 'Dr. Nattapong Srisuk', email: 'nattapong.srisuk@siamquantum.test', org: 'NECTEC Quantum Technology Center', focus: 'Photonic Quantum Computing', citation: 'Srisuk et al., Optica Quantum 2025', bio: 'Integrated photonic quantum information and interferometer calibration.' },
  { key: 'priya', name: 'Dr. Priya Raman', email: 'priya.raman@siamquantum.test', org: 'Chula Quantum Initiative', focus: 'Quantum Machine Learning', citation: 'Raman et al., QMI 2025', bio: 'Variational quantum classifiers, kernels, and generative models.' },
  { key: 'somchai', name: 'Dr. Somchai Wattanakul', email: 'somchai.wattanakul@siamquantum.test', org: 'Mahidol Quantum Materials Group', focus: 'Quantum Sensing', citation: 'Wattanakul et al., PR Applied 2024', bio: 'NV-center magnetometry and quantum metrology.' },
  { key: 'elena', name: 'Dr. Elena Petrova', email: 'elena.petrova@siamquantum.test', org: 'Qiskit Community Thailand', focus: 'Circuit Synthesis', citation: 'Petrova et al., IEEE QCE 2025', bio: 'Quantum compilers and open-source Qiskit benchmarks.' },
  { key: 'kittisak', name: 'Dr. Kittisak Boonmee', email: 'kittisak.boonmee@siamquantum.test', org: 'Kasetsart Quantum Computing Lab', focus: 'Variational Algorithms', citation: 'Boonmee et al., Quantum 2024', bio: 'VQE ansatz design and near-term quantum simulation.' },
  { key: 'mei', name: 'Dr. Mei Lin Chen', email: 'meilin.chen@siamquantum.test', org: 'A*STAR Quantum Innovation', focus: 'Error Mitigation', citation: 'Chen et al., PRX Quantum 2025', bio: 'Readout mitigation, ZNE, and probabilistic error cancellation.' },
  { key: 'thana', name: 'Dr. Thana Pongsakorn', email: 'thana.pongsakorn@siamquantum.test', org: 'KMITL Quantum Engineering', focus: 'Quantum Compilation', citation: 'Pongsakorn et al., ACM TQC 2025', bio: 'Routing-aware transpilation and circuit compilation.' },
  { key: 'rina', name: 'Dr. Rina Takahashi', email: 'rina.takahashi@siamquantum.test', org: 'QunaSys Research', focus: 'Quantum Chemistry', citation: 'Takahashi et al., JCTC 2025', bio: 'Molecular ground-state simulation and excited states.' },
  { key: 'arjun', name: 'Dr. Arjun Mehta', email: 'arjun.mehta@siamquantum.test', org: 'IIT Delhi Quantum Lab', focus: 'Quantum Optimization', citation: 'Mehta et al., Quantum 2025', bio: 'QAOA, combinatorial optimization, and hybrid solvers.' },
  { key: 'chayanit', name: 'Dr. Chayanit Rojanavasu', email: 'chayanit.rojanavasu@siamquantum.test', org: 'Chiang Mai University Quantum Center', focus: 'Quantum Communication', citation: 'Rojanavasu et al., QST 2025', bio: 'QKD network architecture and channel loss modeling.' },
  { key: 'lucas', name: 'Dr. Lucas Moreau', email: 'lucas.moreau@siamquantum.test', org: 'Neutral Atom Computing Affiliate', focus: 'Neutral Atom Computing', citation: 'Moreau et al., PRL 2025', bio: 'Neutral-atom scheduling and Rydberg calibration.' },
]
const userId: Record<string, string> = {}
for (const [index, user] of researchers.entries()) {
  const id = md5(user.email)
  const created = ago(420 - index * 11)
  db.prepare(
    `INSERT INTO local_users (id, email, password_salt, password_hash, display_name, avatar_url, bio, website_url, role, created_at, updated_at, organization, focus, citation)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 'user', ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET display_name = excluded.display_name, bio = excluded.bio, organization = excluded.organization, focus = excluded.focus, citation = excluded.citation, updated_at = excluded.updated_at`
  ).run(id, user.email, `mock-salt-${index}`, `mock-hash-${md5(user.email)}`, user.name, user.bio, `https://siamquantum.example/researchers/${id.slice(0, 8)}`, created, created, user.org, user.focus, user.citation)
  userId[user.key] = id
}
const reviewUser = one<{ id: string }>("SELECT id FROM local_users WHERE email = 'review-user-942818@siamquantum.test'")?.id ?? userId.ananya!
const reviewAdmin = one<{ id: string }>("SELECT id FROM local_users WHERE email = 'review-admin-942818@siamquantum.test'")?.id ?? userId.elena!
const demoUser = one<{ id: string }>("SELECT id FROM local_users WHERE email = 'demo@siamquantum.org'")?.id ?? reviewUser
const userIds = Object.values(userId)

const teams = [
  ['quantum-cartographers', 'Quantum Cartographers', 'ananya', ['priya', 'elena', 'thana']],
  ['siam-qec-collective', 'Siam QEC Collective', 'kittisak', ['ananya', 'mei', 'rina']],
  ['bangkok-quantum-lab', 'Bangkok Quantum Lab', 'nattapong', ['somchai', 'chayanit', 'lucas']],
  ['qiskit-thailand-guild', 'Qiskit Thailand Guild', 'elena', ['thana', 'priya', 'arjun']],
  ['photonic-frontier', 'Photonic Frontier', 'priya', ['nattapong', 'chayanit', 'mei']],
  ['variational-minds', 'Variational Minds', 'arjun', ['kittisak', 'rina', 'lucas']],
] as const
const teamId: Record<string, number> = {}
for (const [index, [slug, name, ownerKey, members]] of teams.entries()) {
  const owner = userId[ownerKey]!
  const existing = one<{ id: number }>('SELECT id FROM teams WHERE slug = ?', slug)
  const id = existing?.id ?? one<{ id: number }>('INSERT INTO teams (slug, name, owner_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id', slug, name, owner, ago(180 - index * 7), ago(180 - index * 7))!.id
  teamId[slug] = id
  db.prepare("INSERT OR IGNORE INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at) VALUES (?, ?, 'owner', 'accepted', ?, ?, ?)").run(id, owner, owner, ago(180), ago(180))
  for (const key of members) db.prepare("INSERT OR IGNORE INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at) VALUES (?, ?, 'member', 'accepted', ?, ?, ?)").run(id, userId[key]!, owner, ago(150), ago(150))
}
const teamIds = Object.values(teamId)

type DatasetSeed = { slug: string; title: string; summary: string; desc: string; domain: string; license: string; owner: string; featured?: boolean; downloads: number; daysAgo: number; columns?: string[]; rows?: unknown[][]; qasm?: string; fileName: string }

function buildDatasetCard(
  overview: string,
  methodology: string,
  schemaRows: Array<[string, string, string]>,
  snippet: string,
  lang: 'python' | 'qasm' = 'python'
): string {
  const table = [
    '| Column | Type | Description |',
    '| :--- | :--- | :--- |',
    ...schemaRows.map(([col, typ, desc]) => `| \`${col}\` | ${typ} | ${desc} |`),
  ].join('\n')
  return [
    '## Overview',
    '',
    overview,
    '',
    '## Collection & Calibration Protocol',
    '',
    methodology,
    '',
    '## Schema & Column Dictionary',
    '',
    table,
    '',
    '## Quickstart',
    '',
    `\`\`\`${lang}`,
    snippet,
    '```',
  ].join('\n')
}

const datasetSeeds: DatasetSeed[] = [
  {
    slug: 'quantum-fidelity-benchmark-corpus',
    title: 'Quantum Circuit Fidelity Benchmark Corpus',
    summary: 'Calibrated fidelity measurements for 24 benchmark circuits across five noise models.',
    desc: buildDatasetCard(
      'Calibrated circuit executions spanning 4- to 10-qubit workloads across superconducting and trapped-ion noise profiles. Each record captures circuit topology, two-qubit gate depth, noise channel parameterization, and measured process fidelity against an ideal state-vector reference.\n\nThis corpus is designed for benchmarking fidelity predictors, studying depth-induced decoherence scaling, and validating noise-aware transpilation passes.',
      'Circuits are compiled to a native `{cx, rz, sx, x}` basis and executed under five parameterized noise models (`depolarizing-1e-3`, `thermal-1e-3`, `readout-2e-2`, `amplitude-damping`, and `crosstalk-5e-3`) with 8,192 shots per configuration. Process fidelity is estimated via direct fidelity estimation (DFE) and cross-referenced with state-vector tomography on $\\le 8$ qubits.',
      [
        ['circuit_id', 'string', 'Canonical benchmark identifier and qubit width (e.g. `qft-4`, `qaoa-8`).'],
        ['qubits', 'integer', 'Active logical qubit count in the compiled circuit.'],
        ['depth', 'integer', 'Critical-path circuit depth after native basis decomposition.'],
        ['gate_count', 'integer', 'Total 1-qubit and 2-qubit native gate operations.'],
        ['fidelity', 'float', 'Estimated process fidelity in `[0, 1]` relative to noiseless target.'],
        ['noise_model', 'string', 'Noise channel profile applied during execution.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('circuit_fidelity_benchmark.csv')\nprint(df.groupby('noise_model')['fidelity'].agg(['count', 'mean', 'min']))"
    ),
    domain: 'quantum-computing',
    license: 'MIT',
    owner: 'ananya',
    featured: true,
    downloads: 1840,
    daysAgo: 32,
    fileName: 'circuit_fidelity_benchmark.csv',
    columns: ['circuit_id', 'qubits', 'depth', 'gate_count', 'fidelity', 'noise_model'],
    rows: [
      ['qft-4', 4, 18, 42, 0.943, 'depolarizing-1e-3'], ['ghz-6', 6, 10, 25, 0.971, 'depolarizing-1e-3'],
      ['qaoa-8', 8, 24, 96, 0.882, 'thermal-1e-3'], ['vqe-h2', 4, 14, 38, 0.958, 'thermal-1e-3'],
      ['grover-5', 5, 22, 71, 0.914, 'readout-2e-2'], ['qft-6', 6, 30, 108, 0.861, 'readout-2e-2'],
      ['ghz-8', 8, 14, 41, 0.938, 'amplitude-damping'], ['vqe-lih', 6, 26, 89, 0.904, 'amplitude-damping'],
      ['bv-6', 6, 8, 19, 0.979, 'depolarizing-1e-3'], ['dj-8', 8, 9, 24, 0.974, 'depolarizing-1e-3'],
      ['qpe-4', 4, 28, 64, 0.908, 'thermal-1e-3'], ['qpe-6', 6, 42, 132, 0.834, 'thermal-1e-3'],
      ['qaoa-4', 4, 16, 44, 0.946, 'readout-2e-2'], ['qaoa-6', 6, 20, 68, 0.912, 'readout-2e-2'],
      ['vqe-h2o', 8, 34, 118, 0.849, 'amplitude-damping'], ['grover-4', 4, 18, 52, 0.931, 'amplitude-damping'],
      ['ghz-4', 4, 7, 15, 0.985, 'crosstalk-5e-3'], ['qft-8', 8, 44, 168, 0.812, 'crosstalk-5e-3'],
      ['su2-4', 4, 12, 32, 0.962, 'crosstalk-5e-3'], ['su2-8', 8, 22, 84, 0.895, 'crosstalk-5e-3'],
      ['wstate-5', 5, 19, 49, 0.927, 'depolarizing-1e-3'], ['wstate-8', 8, 29, 92, 0.873, 'thermal-1e-3'],
      ['adder-4', 4, 24, 62, 0.918, 'readout-2e-2'], ['adder-8', 8, 48, 174, 0.798, 'crosstalk-5e-3'],
    ],
  },
  {
    slug: 'thai-quantum-research-corpus-v2',
    title: 'Thai Quantum Research Corpus v2',
    summary: 'Annotated metadata for 120 Thai quantum papers, labs, and policy briefs.',
    desc: buildDatasetCard(
      'A curated bibliographic corpus of quantum science and engineering outputs from Thai universities, national research institutes, and collaborative consortia. Each record pairs publication metadata with standardized topic taxonomies and persistent DOIs.\n\nThe dataset powers SiamQuantum Atlas regional coverage analytics, citation graphs, and institutional collaboration mapping.',
      'Records are normalized from Crossref, arXiv, and university repository exports between 2021 and 2026. Topic tags follow the QAtlas 8-domain taxonomy (`error-correction`, `quantum-communication`, `quantum-machine-learning`, `quantum-sensing`, `quantum-compilation`, `quantum-education`, `error-mitigation`, `quantum-optimization`).',
      [
        ['paper_id', 'string', 'Unique QAtlas corpus identifier (`THQ-###`).'],
        ['title', 'string', 'Full publication or technical report title.'],
        ['authors', 'string', 'Semicolon-delimited author list in `Last, Initials.` format.'],
        ['year', 'integer', 'Publication year (2021–2026).'],
        ['topic', 'string', 'Primary quantum research domain slug.'],
        ['doi', 'string', 'Digital Object Identifier for the canonical record.'],
        ['language', 'string', 'ISO 639-1 language code (`en` or `th`).'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('thai_quantum_research_v2.csv')\nprint(df.pivot_table(index='topic', columns='year', values='paper_id', aggfunc='count', fill_value=0))"
    ),
    domain: 'quantum-computing',
    license: 'CC-BY-4.0',
    owner: 'nattapong',
    featured: true,
    downloads: 1320,
    daysAgo: 26,
    fileName: 'thai_quantum_research_v2.csv',
    columns: ['paper_id', 'title', 'authors', 'year', 'topic', 'doi', 'language'],
    rows: [
      ['THQ-001', 'Surface-code decoding with graph neural networks', 'Chaiyaporn, A.; Boonmee, K.', 2025, 'error-correction', '10.5555/thq.2025.001', 'en'],
      ['THQ-002', 'Integrated photonic interferometers for QKD', 'Srisuk, N.; Rojanavasu, C.', 2025, 'quantum-communication', '10.5555/thq.2025.002', 'en'],
      ['THQ-003', 'Variational quantum classifiers on noisy hardware', 'Raman, P.; Boonmee, K.', 2024, 'quantum-machine-learning', '10.5555/thq.2024.003', 'en'],
      ['THQ-004', 'NV-center magnetometry under ambient conditions', 'Wattanakul, S.', 2024, 'quantum-sensing', '10.5555/thq.2024.004', 'th'],
      ['THQ-005', 'Routing-aware transpilation for near-term devices', 'Pongsakorn, T.; Petrova, E.', 2025, 'quantum-compilation', '10.5555/thq.2025.005', 'en'],
      ['THQ-006', 'A Thai glossary for quantum information science', 'Raman, P.; Rojanavasu, C.', 2023, 'quantum-education', '10.5555/thq.2023.006', 'th'],
      ['THQ-007', 'Readout mitigation for multi-qubit architectures', 'Chen, M. L.', 2025, 'error-mitigation', '10.5555/thq.2025.007', 'en'],
      ['THQ-008', 'Neutral-atom schedules for combinatorial optimization', 'Moreau, L.; Mehta, A.', 2025, 'quantum-optimization', '10.5555/thq.2025.008', 'en'],
      ['THQ-009', 'Bangkok metropolitan fiber QKD link characterization', 'Rojanavasu, C.; Srisuk, N.', 2024, 'quantum-communication', '10.5555/thq.2024.009', 'en'],
      ['THQ-010', 'Hardware-efficient VQE ansatz benchmarks for LiH', 'Boonmee, K.; Takahashi, R.', 2024, 'quantum-chemistry', '10.5555/thq.2024.010', 'en'],
      ['THQ-011', 'Zero-noise extrapolation with Richardson scaling', 'Chen, M. L.; Chaiyaporn, A.', 2025, 'error-mitigation', '10.5555/thq.2025.011', 'en'],
      ['THQ-012', 'Quantum computing curriculum framework for ASEAN', 'Raman, P.; Pongsakorn, T.', 2024, 'quantum-education', '10.5555/thq.2024.012', 'th'],
      ['THQ-013', 'Diamond NV ensemble sensitivity limits at 300K', 'Wattanakul, S.; Srisuk, N.', 2025, 'quantum-sensing', '10.5555/thq.2025.013', 'en'],
      ['THQ-014', 'MaxCut QAOA parameter transfer across regular graphs', 'Mehta, A.; Boonmee, K.', 2025, 'quantum-optimization', '10.5555/thq.2025.014', 'en'],
      ['THQ-015', 'OpenQASM 2.0 Toffoli decomposition depth bounds', 'Petrova, E.; Pongsakorn, T.', 2023, 'quantum-compilation', '10.5555/thq.2023.015', 'en'],
      ['THQ-016', 'Syndrome extraction scheduling on heavy-hex lattices', 'Chaiyaporn, A.', 2026, 'error-correction', '10.5555/thq.2026.016', 'en'],
    ],
  },
  {
    slug: 'vqe-ground-state-hamiltonians',
    title: 'VQE Ground-State Hamiltonians Suite',
    summary: 'Molecular qubit Hamiltonians and reference energies for small molecules across equilibrium and stretched geometries.',
    desc: buildDatasetCard(
      'Molecular qubit Hamiltonians, Hartree-Fock (HF) baselines, and exact Full Configuration Interaction (FCI) ground-state energies for benchmark molecules across multiple bond distances. All energies are reported in Hartree ($E_h$).\n\nDesigned for evaluating Variational Quantum Eigensolver (VQE) ansatze, active-space tapering, and chemical-accuracy convergence ($\\le 1.6 \\text{ m}E_h$).',
      'Electronic integrals are computed in the STO-3G minimal basis (with selected 6-31G active-space entries) and mapped to Pauli-sum Hamiltonians via Jordan-Wigner transformation. Exact ground-state energies are obtained by sparse diagonalization of the qubit Hamiltonian.',
      [
        ['molecule', 'string', 'Molecular formula and bond geometry tag (e.g. `H2-0.74A`).'],
        ['qubits', 'integer', 'Number of spin-orbital qubits after Jordan-Wigner mapping.'],
        ['basis', 'string', 'Gaussian basis set used for electronic integrals (`STO-3G` or `6-31G`).'],
        ['hamiltonian_terms', 'integer', 'Total non-identity Pauli strings in the qubit operator.'],
        ['exact_energy', 'float', 'FCI exact ground-state energy in Hartree.'],
        ['hf_energy', 'float', 'Restricted Hartree-Fock reference energy in Hartree.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('vqe_hamiltonians.csv')\ndf['correlation_energy_mHa'] = (df['exact_energy'] - df['hf_energy']) * 1000\nprint(df[['molecule', 'qubits', 'correlation_energy_mHa']])"
    ),
    domain: 'quantum-chemistry',
    license: 'Apache-2.0',
    owner: 'kittisak',
    featured: true,
    downloads: 960,
    daysAgo: 21,
    fileName: 'vqe_hamiltonians.csv',
    columns: ['molecule', 'qubits', 'basis', 'hamiltonian_terms', 'exact_energy', 'hf_energy'],
    rows: [
      ['H2-0.50A', 4, 'STO-3G', 15, -1.0552, -1.0429], ['H2-0.74A', 4, 'STO-3G', 15, -1.1373, -1.1175],
      ['H2-1.10A', 4, 'STO-3G', 15, -1.0792, -1.0356], ['H2-1.50A', 4, 'STO-3G', 15, -0.9981, -0.9109],
      ['HeH+-0.77A', 4, 'STO-3G', 15, -2.8627, -2.8511], ['HeH+-1.20A', 4, 'STO-3G', 15, -2.7944, -2.7712],
      ['LiH-1.40A', 8, 'STO-3G', 94, -7.8782, -7.8594], ['LiH-1.60A', 8, 'STO-3G', 94, -7.8824, -7.8639],
      ['LiH-2.20A', 8, 'STO-3G', 94, -7.8491, -7.8124], ['BeH2-1.33A', 10, 'STO-3G', 156, -15.5947, -15.5485],
      ['BeH2-1.80A', 10, 'STO-3G', 156, -15.5312, -15.4698], ['H2O-0.96A', 10, 'STO-3G', 108, -75.0124, -74.9621],
      ['H2O-1.30A', 10, 'STO-3G', 108, -74.9185, -74.8412], ['NH3-1.01A', 12, 'STO-3G', 214, -56.1428, -56.0835],
      ['N2-1.10A', 12, 'STO-3G', 198, -109.0121, -108.9412], ['CH4-1.09A', 12, 'STO-3G', 226, -40.2146, -40.1583],
      ['HF-0.92A', 8, '6-31G', 132, -100.0118, -99.9841], ['CO-1.13A', 12, '6-31G', 248, -112.7429, -112.6854],
    ],
  },
  {
    slug: 'qaoa-maxcut-graph-library',
    title: 'QAOA MaxCut Graph Library',
    summary: 'Graph instances and optimal cuts for benchmarking QAOA and heuristic solvers.',
    desc: buildDatasetCard(
      'Unweighted graph instances spanning 3-regular, 4-regular, Erdős–Rényi random, ring, grid, and hardware-native topologies from 8 to 24 nodes. Each entry reports edge density, exact MaxCut value, and a canonical bipartition string.\n\nUse this library to benchmark QAOA approximation ratios $r = \\langle C \\rangle / C_{\\max}$, parameter concentration, and warm-start heuristics.',
      'Exact MaxCut values are verified via branch-and-bound integer linear programming on graphs up to 24 nodes. Canonical partitions encode vertex assignments in `{A, B}` ordered by zero-indexed vertex ID.',
      [
        ['graph_id', 'string', 'Topology and node-count identifier (e.g. `G-4-reg-12`).'],
        ['nodes', 'integer', 'Number of vertices $|V|$.'],
        ['edges', 'integer', 'Number of edges $|E|$.'],
        ['density', 'float', 'Graph density $2|E| / (|V|(|V|-1))$.'],
        ['optimum_cut', 'integer', 'Exact maximum cut size $C_{\\max}$.'],
        ['partition', 'string', 'Canonical `{A,B}` bipartition achieving `optimum_cut`.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('qaoa_maxcut_graphs.csv')\ndf['cut_edge_ratio'] = df['optimum_cut'] / df['edges']\nprint(df[['graph_id', 'nodes', 'edges', 'optimum_cut', 'cut_edge_ratio']])"
    ),
    domain: 'quantum-optimization',
    license: 'MIT',
    owner: 'arjun',
    downloads: 720,
    daysAgo: 19,
    fileName: 'qaoa_maxcut_graphs.csv',
    columns: ['graph_id', 'nodes', 'edges', 'density', 'optimum_cut', 'partition'],
    rows: [
      ['G-4-reg-12', 12, 24, 0.36, 18, 'AAAAABBBBBBA'], ['G-3-reg-16', 16, 24, 0.20, 20, 'AABBAABBAABBABBA'],
      ['G-rand-10', 10, 22, 0.49, 16, 'AAABBBAAAB'], ['G-grid-3x4', 12, 17, 0.26, 12, 'ABABABABABAB'],
      ['G-ring-14', 14, 14, 0.15, 14, 'ABABABABABABAB'], ['G-rand-18', 18, 39, 0.25, 25, 'AABBABAABBAABABAAB'],
      ['G-complete-8', 8, 28, 1.00, 16, 'AAAABBBB'], ['G-reg-4-20', 20, 40, 0.21, 26, 'AAAABBBBAABBAABBAABB'],
      ['G-3-reg-8', 8, 12, 0.43, 10, 'AABBAAAB'], ['G-3-reg-12', 12, 18, 0.27, 16, 'ABABABABABAB'],
      ['G-4-reg-16', 16, 32, 0.27, 22, 'AAAABBBBAAAABBBB'], ['G-grid-4x4', 16, 24, 0.20, 24, 'ABABBABABABABABA'],
      ['G-ring-20', 20, 20, 0.11, 20, 'ABABABABABABABABABAB'], ['G-rand-14', 14, 31, 0.34, 21, 'AABBAABBAABBAA'],
      ['G-complete-10', 10, 45, 1.00, 25, 'AAAAABBBBB'], ['G-heavyhex-15', 15, 16, 0.15, 16, 'ABABABABABABABA'],
    ],
  },
  {
    slug: 'surface-code-syndrome-traces',
    title: 'Surface Code Syndrome Traces (d=3,5,7)',
    summary: 'Synthetic and hardware-inspired syndrome traces for distance-3, 5, and 7 surface codes.',
    desc: buildDatasetCard(
      'Rotated planar surface code syndrome extraction traces across code distances $d \\in \\{3, 5, 7\\}$ and physical error probabilities $p \\in [0.001, 0.012]$. Each record captures stabilizer round count, syndrome defect weight, and logical $X/Z$ failure outcome.\n\nPair this dataset with the **Surface Code Logical Error Benchmark** to train and compare MWPM, Union-Find, and GNN syndrome decoders.',
      'Traces are sampled under circuit-level depolarizing noise (two-qubit gate, idle, reset, and measurement errors) using Stim-compatible stabilizer simulation. Syndrome weight counts total detection events across $d$ stabilizer rounds.',
      [
        ['trace_id', 'string', 'Unique trace identifier encoding distance and round count.'],
        ['code_distance', 'integer', 'Rotated surface code distance $d \\in \\{3, 5, 7\\}$.'],
        ['rounds', 'integer', 'Number of noisy syndrome measurement rounds.'],
        ['error_rate', 'float', 'Physical two-qubit depolarizing error probability $p$.'],
        ['syndrome_weight', 'integer', 'Total number of triggered detector events in the trace.'],
        ['logical_error', 'integer', 'Binary logical observable flip (`0` = preserved, `1` = logical error).'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('surface_code_syndromes.csv')\nprint(df.groupby(['code_distance', 'error_rate'])['logical_error'].mean())"
    ),
    domain: 'error-correction',
    license: 'Apache-2.0',
    owner: 'ananya',
    featured: true,
    downloads: 2110,
    daysAgo: 18,
    fileName: 'surface_code_syndromes.csv',
    columns: ['trace_id', 'code_distance', 'rounds', 'error_rate', 'syndrome_weight', 'logical_error'],
    rows: [
      ['d3-r3-001', 3, 3, 0.002, 0, 0], ['d3-r3-002', 3, 3, 0.004, 2, 0], ['d3-r3-003', 3, 3, 0.008, 5, 1], ['d3-r3-004', 3, 3, 0.003, 1, 0],
      ['d3-r3-005', 3, 3, 0.006, 4, 0], ['d3-r3-006', 3, 3, 0.010, 6, 1], ['d3-r3-007', 3, 3, 0.005, 3, 0], ['d3-r3-008', 3, 3, 0.012, 8, 1],
      ['d5-r5-001', 5, 5, 0.003, 1, 0], ['d5-r5-002', 5, 5, 0.006, 4, 0], ['d5-r5-003', 5, 5, 0.009, 7, 1], ['d5-r5-004', 5, 5, 0.002, 1, 0],
      ['d5-r5-005', 5, 5, 0.005, 3, 0], ['d5-r5-006', 5, 5, 0.008, 6, 0], ['d5-r5-007', 5, 5, 0.010, 9, 1], ['d5-r5-008', 5, 5, 0.012, 11, 1],
      ['d7-r7-001', 7, 7, 0.004, 2, 0], ['d7-r7-002', 7, 7, 0.007, 6, 0], ['d7-r7-003', 7, 7, 0.003, 2, 0], ['d7-r7-004', 7, 7, 0.005, 4, 0],
      ['d7-r7-005', 7, 7, 0.009, 10, 0], ['d7-r7-006', 7, 7, 0.011, 14, 1], ['d7-r7-007', 7, 7, 0.006, 5, 0], ['d7-r7-008', 7, 7, 0.012, 16, 1],
    ],
  },
  {
    slug: 'photonic-interferometer-calibration',
    title: 'Photonic Interferometer Calibration Dataset',
    summary: 'Phase sweeps and Hong-Ou-Mandel visibility measurements for integrated photonic circuits.',
    desc: buildDatasetCard(
      'Thermo-optic phase-shifter sweeps and two-photon Hong-Ou-Mandel (HOM) interference visibility logs across silicon nitride integrated photonic chips (`PIC-A1`, `PIC-B2`, `PIC-C3`).\n\nUse this dataset to model phase-voltage non-linearity, insertion loss dispersion, and ambient thermal drift in reconfigurable Mach-Zehnder meshes.',
      'Phase sweeps are stepped from $0$ to $\\pi$ radians across multiple channels while logging chip-carrier thermistor readings ($^\\circ\\text{C}$) and coincidence-count visibility $V = (C_{\\max} - C_{\\min}) / (C_{\\max} + C_{\\min})$.',
      [
        ['device_id', 'string', 'Photonic integrated circuit die identifier.'],
        ['channel', 'string', 'Waveguide interferometer channel (`CH1`–`CH4`).'],
        ['phase_rad', 'float', 'Target thermo-optic phase shift in radians.'],
        ['visibility', 'float', 'Measured HOM / Mach-Zehnder fringe visibility in `[0, 1]`.'],
        ['loss_db', 'float', 'Total waveguide insertion loss in decibels (dB).'],
        ['temperature_c', 'float', 'Package thermistor temperature in degrees Celsius.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('interferometer_calibration.csv')\nprint(df.groupby(['device_id', 'channel'])[['visibility', 'loss_db']].mean())"
    ),
    domain: 'quantum-communication',
    license: 'CC-BY-4.0',
    owner: 'nattapong',
    downloads: 540,
    daysAgo: 17,
    fileName: 'interferometer_calibration.csv',
    columns: ['device_id', 'channel', 'phase_rad', 'visibility', 'loss_db', 'temperature_c'],
    rows: [
      ['PIC-A1', 'CH1', 0.00, 0.972, 1.8, 22.4], ['PIC-A1', 'CH1', 0.39, 0.951, 1.9, 22.5], ['PIC-A1', 'CH1', 0.79, 0.934, 1.9, 22.6], ['PIC-A1', 'CH1', 1.57, 0.918, 2.0, 22.7],
      ['PIC-A1', 'CH2', 0.00, 0.964, 2.1, 22.4], ['PIC-A1', 'CH2', 0.39, 0.938, 2.2, 22.6], ['PIC-A1', 'CH2', 0.79, 0.919, 2.2, 22.7], ['PIC-A1', 'CH2', 1.57, 0.902, 2.3, 22.8],
      ['PIC-B2', 'CH1', 0.00, 0.981, 1.5, 21.8], ['PIC-B2', 'CH1', 0.39, 0.949, 1.7, 22.0], ['PIC-B2', 'CH1', 0.79, 0.937, 1.7, 22.1], ['PIC-B2', 'CH1', 1.57, 0.924, 1.8, 22.2],
      ['PIC-B2', 'CH2', 0.00, 0.958, 2.0, 21.9], ['PIC-B2', 'CH2', 0.39, 0.921, 2.3, 22.1], ['PIC-B2', 'CH2', 0.79, 0.904, 2.4, 22.2], ['PIC-B2', 'CH2', 1.57, 0.889, 2.4, 22.3],
      ['PIC-C3', 'CH1', 0.00, 0.976, 1.6, 22.0], ['PIC-C3', 'CH1', 0.79, 0.944, 1.8, 22.1], ['PIC-C3', 'CH2', 0.00, 0.961, 1.9, 22.0], ['PIC-C3', 'CH2', 0.79, 0.928, 2.0, 22.2],
    ],
  },
  {
    slug: 'quantum-sensor-magnetometry-readouts',
    title: 'Quantum Sensor Magnetometry Readouts',
    summary: 'Time-resolved NV-center magnetometry readouts with contrast and shot-noise estimates.',
    desc: buildDatasetCard(
      'Time-series Optically Detected Magnetic Resonance (ODMR) readouts from three diamond nitrogen-vacancy (NV) ensemble magnetometers (`NV-01`, `NV-02`, `NV-03`).\n\nIncludes calibrated magnetic flux density in nanotesla (nT), fluorescence spin contrast, housing temperature, and photon shot-noise floor estimates for drift-compensation benchmarks.',
      'Continuous-wave ODMR spectra are acquired at 5-minute intervals under 532 nm excitation with microwave frequency modulation. Magnetic field shifts are extracted via Lorentzian resonance tracking.',
      [
        ['timestamp', 'ISO-8601', 'UTC acquisition timestamp.'],
        ['sensor_id', 'string', 'NV-diamond probe head identifier.'],
        ['b_field_nt', 'float', 'Measured magnetic flux density in nanotesla (nT).'],
        ['contrast', 'float', 'ODMR fluorescence dip contrast ratio.'],
        ['temperature_c', 'float', 'Sensor head temperature in degrees Celsius.'],
        ['shot_noise', 'float', 'Estimated photon shot-noise floor in nT/sqrt(Hz).'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('magnetometry_readouts.csv', parse_dates=['timestamp'])\nprint(df.groupby('sensor_id')[['b_field_nt', 'contrast', 'shot_noise']].describe())"
    ),
    domain: 'quantum-sensing',
    license: 'CC0-1.0',
    owner: 'somchai',
    downloads: 410,
    daysAgo: 16,
    fileName: 'magnetometry_readouts.csv',
    columns: ['timestamp', 'sensor_id', 'b_field_nt', 'contrast', 'temperature_c', 'shot_noise'],
    rows: [
      ['2026-08-10T08:00:00Z', 'NV-01', 48.2, 0.214, 24.1, 0.008], ['2026-08-10T08:05:00Z', 'NV-01', 49.8, 0.207, 24.2, 0.009],
      ['2026-08-10T08:10:00Z', 'NV-01', 51.4, 0.203, 24.2, 0.009], ['2026-08-10T08:15:00Z', 'NV-01', 50.9, 0.205, 24.3, 0.009],
      ['2026-08-10T08:20:00Z', 'NV-01', 49.1, 0.211, 24.1, 0.008], ['2026-08-10T08:25:00Z', 'NV-01', 48.6, 0.213, 24.1, 0.008],
      ['2026-08-10T08:00:00Z', 'NV-02', 47.9, 0.221, 23.8, 0.007], ['2026-08-10T08:05:00Z', 'NV-02', 50.6, 0.216, 23.9, 0.008],
      ['2026-08-10T08:10:00Z', 'NV-02', 52.1, 0.209, 24.0, 0.009], ['2026-08-10T08:15:00Z', 'NV-02', 51.3, 0.212, 24.0, 0.008],
      ['2026-08-10T08:20:00Z', 'NV-02', 49.7, 0.218, 23.9, 0.008], ['2026-08-10T08:25:00Z', 'NV-02', 48.4, 0.220, 23.8, 0.007],
      ['2026-08-10T08:00:00Z', 'NV-03', 46.5, 0.228, 23.6, 0.007], ['2026-08-10T08:05:00Z', 'NV-03', 48.9, 0.222, 23.7, 0.008],
      ['2026-08-10T08:10:00Z', 'NV-03', 50.2, 0.219, 23.8, 0.008], ['2026-08-10T08:15:00Z', 'NV-03', 49.5, 0.221, 23.7, 0.008],
    ],
  },
  {
    slug: 'pennylane-variational-circuits',
    title: 'PennyLane Variational Circuit Benchmarks',
    summary: 'Trainability and expressivity benchmarks for variational quantum circuits.',
    desc: buildDatasetCard(
      'Systematic training benchmarks for five standard PennyLane variational ansatze (`StronglyEntangling`, `BasicEntangler`, `AngleEmbedding`, `QAOAEmbedding`, `IQPEmbedding`, `SimplifiedTwoDesign`) across 4 to 8 qubits.\n\nEach run logs parameter count, layer depth, converged classification accuracy, and cross-entropy loss for studying barren-plateau onset and expressivity-trainability tradeoffs.',
      'Models are trained for 120 Adam steps (learning rate `0.02`) using parameter-shift gradients on `default.qubit` with 5 random initializations per topology.',
      [
        ['circuit_id', 'string', 'Benchmark run identifier (`VQC-###`).'],
        ['ansatz', 'string', 'PennyLane template or embedding class name.'],
        ['qubits', 'integer', 'Number of wires in the variational circuit.'],
        ['layers', 'integer', 'Number of repeated variational layers.'],
        ['parameters', 'integer', 'Total trainable rotation parameters.'],
        ['train_accuracy', 'float', 'Final converged classification accuracy in `[0, 1]`.'],
        ['loss', 'float', 'Final binary cross-entropy loss.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('pennylane_variational_benchmarks.csv')\nprint(df.sort_values('train_accuracy', ascending=False).head(8))"
    ),
    domain: 'quantum-machine-learning',
    license: 'MIT',
    owner: 'priya',
    featured: true,
    downloads: 1180,
    daysAgo: 15,
    fileName: 'pennylane_variational_benchmarks.csv',
    columns: ['circuit_id', 'ansatz', 'qubits', 'layers', 'parameters', 'train_accuracy', 'loss'],
    rows: [
      ['VQC-001', 'StronglyEntangling', 4, 2, 24, 0.912, 0.214], ['VQC-002', 'BasicEntangler', 4, 3, 12, 0.884, 0.268],
      ['VQC-003', 'StronglyEntangling', 6, 2, 36, 0.936, 0.181], ['VQC-004', 'AngleEmbedding', 6, 3, 18, 0.897, 0.242],
      ['VQC-005', 'QAOAEmbedding', 8, 2, 32, 0.861, 0.311], ['VQC-006', 'IQPEmbedding', 4, 2, 16, 0.845, 0.322],
      ['VQC-007', 'StronglyEntangling', 8, 3, 72, 0.948, 0.162], ['VQC-008', 'SimplifiedTwoDesign', 6, 2, 30, 0.919, 0.205],
      ['VQC-009', 'StronglyEntangling', 4, 4, 48, 0.928, 0.191], ['VQC-010', 'BasicEntangler', 6, 4, 24, 0.892, 0.254],
      ['VQC-011', 'BasicEntangler', 8, 4, 32, 0.876, 0.289], ['VQC-012', 'AngleEmbedding', 4, 2, 12, 0.871, 0.295],
      ['VQC-013', 'AngleEmbedding', 8, 3, 24, 0.903, 0.231], ['VQC-014', 'QAOAEmbedding', 4, 3, 24, 0.889, 0.258],
      ['VQC-015', 'IQPEmbedding', 6, 3, 24, 0.858, 0.308], ['VQC-016', 'SimplifiedTwoDesign', 8, 3, 56, 0.934, 0.184],
    ],
  },
  {
    slug: 'openqasm-grover-circuits',
    title: 'OpenQASM Grover Circuit Collection',
    summary: 'OpenQASM 2.0 circuit definitions for Grover search on 3 to 5 qubits.',
    desc: buildDatasetCard(
      'Portable OpenQASM 2.0 implementations of Grover unstructured search for 4-qubit marked-state oracles, using standard `qelib1.inc` gate definitions (`h`, `x`, `ccx`, `cz`).\n\nIntended as a clean baseline for circuit synthesis, Toffoli decomposition, and two-qubit gate-count minimization benchmarks.',
      'All circuits follow OpenQASM 2.0 syntax with explicit `qreg` and `creg` declarations and full computational-basis measurement (`measure q -> c;`), verified in Qiskit and Cirq parsers.',
      [
        ['qreg q[4]', 'register', '4-qubit search register initialized in uniform superposition.'],
        ['creg c[4]', 'register', '4-bit classical readout register.'],
        ['oracle', 'subcircuit', 'Multi-controlled phase-flip marking target basis state `|1111>`.'],
        ['diffusion', 'subcircuit', 'Inversion-about-the-mean amplitude amplification block.'],
      ],
      'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[4];\ncreg c[4];\n// Load grover_4qubit.qasm directly into Qiskit QuantumCircuit.from_qasm_file()',
      'qasm'
    ),
    domain: 'quantum-computing',
    license: 'Apache-2.0',
    owner: 'thana',
    downloads: 630,
    daysAgo: 14,
    fileName: 'grover_4qubit.qasm',
    qasm: 'OPENQASM 2.0;\ninclude "qelib1.inc";\n\n// 4-qubit Grover Search (2 iterations, marked state |1111>)\nqreg q[4];\ncreg c[4];\n\n// Uniform superposition\nh q[0];\nh q[1];\nh q[2];\nh q[3];\n\n// Iteration 1: Phase oracle for |1111>\nh q[3];\nccx q[0], q[1], q[2];\ncz q[2], q[3];\nccx q[0], q[1], q[2];\nh q[3];\n\n// Iteration 1: Diffusion operator\nh q[0];\nh q[1];\nh q[2];\nh q[3];\nx q[0];\nx q[1];\nx q[2];\nx q[3];\nh q[3];\nccx q[0], q[1], q[2];\ncz q[2], q[3];\nccx q[0], q[1], q[2];\nh q[3];\nx q[0];\nx q[1];\nx q[2];\nx q[3];\nh q[0];\nh q[1];\nh q[2];\nh q[3];\n\n// Iteration 2: Phase oracle for |1111>\nh q[3];\nccx q[0], q[1], q[2];\ncz q[2], q[3];\nccx q[0], q[1], q[2];\nh q[3];\n\n// Iteration 2: Diffusion operator\nh q[0];\nh q[1];\nh q[2];\nh q[3];\nx q[0];\nx q[1];\nx q[2];\nx q[3];\nh q[3];\nccx q[0], q[1], q[2];\ncz q[2], q[3];\nccx q[0], q[1], q[2];\nh q[3];\nx q[0];\nx q[1];\nx q[2];\nx q[3];\nh q[0];\nh q[1];\nh q[2];\nh q[3];\n\nmeasure q -> c;\n',
  },
  {
    slug: 'qkd-channel-loss-profiles',
    title: 'QKD Channel Loss Profiles',
    summary: 'Fiber attenuation, detector efficiency, and secure key rate profiles for QKD links.',
    desc: buildDatasetCard(
      'End-to-end physical link characterization for decoy-state BB84 Quantum Key Distribution across metropolitan fiber corridors in Bangkok (`BKK-*`) and Chiang Mai (`CMU-*`).\n\nIncludes fiber span distance, attenuation coefficient, SNSPD/InGaAs detector efficiency, Quantum Bit Error Rate (QBER), and asymptotic secure key rate (SKR).',
      'Optical power budgets are measured at 1550 nm with OTDR traces; QBER and sifted/secure key rates are logged over 1-hour stabilization windows.',
      [
        ['link_id', 'string', 'Metropolitan fiber span identifier.'],
        ['distance_km', 'float', 'Total deployed fiber span length in kilometers.'],
        ['attenuation_db_km', 'float', 'Measured fiber loss per kilometer (dB/km) at 1550 nm.'],
        ['detector_eff', 'float', 'Single-photon detector quantum efficiency in `(0, 1)`.'],
        ['qber', 'float', 'Observed Quantum Bit Error Rate.'],
        ['skr_kbps', 'float', 'Asymptotic secure key rate in kilobits per second (kbps).'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('qkd_channel_loss.csv')\nprint(df.sort_values('distance_km'))"
    ),
    domain: 'quantum-communication',
    license: 'CC-BY-4.0',
    owner: 'chayanit',
    downloads: 490,
    daysAgo: 13,
    fileName: 'qkd_channel_loss.csv',
    columns: ['link_id', 'distance_km', 'attenuation_db_km', 'detector_eff', 'qber', 'skr_kbps'],
    rows: [
      ['BKK-NT1', 12, 0.21, 0.68, 0.018, 42.5], ['BKK-NT2', 24, 0.22, 0.64, 0.026, 21.8],
      ['BKK-AY1', 48, 0.23, 0.61, 0.037, 8.4], ['BKK-AY2', 72, 0.23, 0.59, 0.049, 2.9],
      ['CMU-CNX1', 18, 0.22, 0.66, 0.022, 33.1], ['CMU-CNX2', 36, 0.24, 0.62, 0.034, 11.6],
      ['BKK-CU1', 6, 0.20, 0.72, 0.012, 68.4], ['BKK-CU2', 15, 0.21, 0.67, 0.020, 38.2],
      ['BKK-KMITL1', 28, 0.22, 0.64, 0.028, 18.4], ['BKK-KMITL2', 54, 0.23, 0.60, 0.041, 6.2],
      ['CMU-LAM1', 42, 0.23, 0.61, 0.036, 9.5], ['CMU-LAM2', 64, 0.24, 0.58, 0.046, 3.7],
    ],
  },
  {
    slug: 'neutral-atom-array-schedules',
    title: 'Neutral Atom Array Schedules',
    summary: 'Rydberg atom array geometries and pulse schedules for analog optimization.',
    desc: buildDatasetCard(
      'Rydberg neutral-atom register geometries (`square-4x4`, `ring-20`, `triangular`, `kagome`, `lattice-4x6`) paired with analog Hamiltonian pulse parameters: blockade radius $R_b$, Rabi frequency $\\Omega$, and laser detuning $\\Delta$.\n\nSuitable for benchmarking Maximum Independent Set (MIS) encodings and pulse-level optimal control.',
      'Trap geometries satisfy minimum inter-atomic spacing $a \\ge 4.0\\,\\mu\\text{m}$ with Rydberg blockade radius $R_b = (C_6 / \\hbar \\Omega)^{1/6}$ calibrated for $^{87}\\text{Rb}$ $|70S_{1/2}\\rangle$ states.',
      [
        ['schedule_id', 'string', 'Pulse schedule identifier (`NA-###`).'],
        ['atoms', 'integer', 'Total trapped neutral atoms in the optical tweezer array.'],
        ['layout', 'string', '2D trap lattice geometry name.'],
        ['blockade_um', 'float', 'Rydberg blockade radius $R_b$ in micrometers ($\\mu$m).'],
        ['rabi_rad_us', 'float', 'Peak Rabi frequency $\\Omega$ in rad/$\\mu$s.'],
        ['detuning_rad_us', 'float', 'Final laser detuning $\\Delta$ in rad/$\\mu$s.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('neutral_atom_schedules.csv')\nprint(df[['schedule_id', 'atoms', 'layout', 'blockade_um']])"
    ),
    domain: 'quantum-simulation',
    license: 'BSD-3-Clause',
    owner: 'lucas',
    downloads: 380,
    daysAgo: 12,
    fileName: 'neutral_atom_schedules.csv',
    columns: ['schedule_id', 'atoms', 'layout', 'blockade_um', 'rabi_rad_us', 'detuning_rad_us'],
    rows: [
      ['NA-001', 16, 'square-4x4', 8.0, 4.2, -2.1], ['NA-002', 20, 'ring-20', 9.5, 3.8, -1.6],
      ['NA-003', 15, 'triangular', 7.2, 4.6, -2.4], ['NA-004', 24, 'lattice-4x6', 8.8, 3.5, -1.9],
      ['NA-005', 12, 'chain-12', 10.0, 4.0, -2.0], ['NA-006', 18, 'kagome', 7.8, 3.9, -2.2],
      ['NA-007', 25, 'square-5x5', 8.1, 4.1, -2.0], ['NA-008', 14, 'hex-14', 7.6, 4.3, -2.3],
      ['NA-009', 22, 'ladder-2x11', 8.4, 3.7, -1.8], ['NA-010', 19, 'triangular-19', 7.4, 4.5, -2.5],
      ['NA-011', 16, 'ring-16', 9.2, 3.9, -1.7], ['NA-012', 21, 'kagome-21', 7.9, 3.8, -2.1],
    ],
  },
  {
    slug: 'quantum-education-concept-map',
    title: 'Quantum Education Concept Map',
    summary: 'Dependencies and assessment links across an introductory quantum computing curriculum.',
    desc: buildDatasetCard(
      'A directed prerequisite graph for quantum computing curricula, mapping foundational concepts from linear algebra and Dirac notation through variational algorithms and fault tolerance.\n\nEach edge links a target concept to its prerequisite, difficulty tier, course module, and formative assessment ID.',
      'Curated from syllabus structures across undergraduate and graduate quantum computing courses in the QAtlas network.',
      [
        ['concept', 'string', 'Target learning concept.'],
        ['prerequisite', 'string', 'Required prior concept.'],
        ['difficulty', 'string', 'Difficulty tier (`beginner`, `intermediate`, `advanced`).'],
        ['module', 'string', 'Curriculum module grouping.'],
        ['assessment', 'string', 'Linked quiz, lab, or capstone identifier.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('concept_map.csv')\nprint(df.groupby(['module', 'difficulty'])['concept'].count())"
    ),
    domain: 'quantum-education',
    license: 'CC-BY-4.0',
    owner: 'priya',
    downloads: 520,
    daysAgo: 11,
    fileName: 'concept_map.csv',
    columns: ['concept', 'prerequisite', 'difficulty', 'module', 'assessment'],
    rows: [
      ['Qubit', 'Linear Algebra', 'beginner', 'Foundations', 'quiz-1'], ['Superposition', 'Qubit', 'beginner', 'Foundations', 'quiz-2'],
      ['Entanglement', 'Superposition', 'beginner', 'Foundations', 'lab-1'], ['Quantum Gates', 'Linear Algebra', 'beginner', 'Circuits', 'quiz-3'],
      ['Measurement', 'Quantum Gates', 'intermediate', 'Circuits', 'lab-2'], ['Bell State', 'Entanglement', 'beginner', 'Circuits', 'lab-3'],
      ['QFT', 'Quantum Gates', 'intermediate', 'Algorithms', 'quiz-4'], ['Grover Search', 'Superposition', 'intermediate', 'Algorithms', 'lab-4'],
      ['VQE', 'Quantum Gates', 'advanced', 'Algorithms', 'project-1'], ['QAOA', 'VQE', 'advanced', 'Algorithms', 'project-2'],
      ['Noise Channels', 'Measurement', 'intermediate', 'Hardware', 'quiz-5'], ['Error Correction', 'Entanglement', 'advanced', 'Fault Tolerance', 'project-3'],
      ['Surface Codes', 'Error Correction', 'advanced', 'Fault Tolerance', 'project-4'],
    ],
  },
  {
    slug: 'quantum-error-mitigation-readouts',
    title: 'Quantum Error Mitigation Readouts',
    summary: 'Raw and mitigated fidelity measurements across four error mitigation strategies.',
    desc: buildDatasetCard(
      'Side-by-side experimental and simulated error mitigation runs comparing unmitigated (`raw`), confusion-matrix `readout-calibration`, Zero-Noise Extrapolation (`zne`), and Probabilistic Error Cancellation (`pec`) on identical circuit batches.\n\nReports both raw and mitigated expectation fidelity alongside the exact sampling overhead factor.',
      'Each mitigation strategy is evaluated on 4-qubit and 6-qubit benchmark batches under matched depolarizing and readout noise. Sampling overhead measures total circuit shots normalized to the raw baseline (4,096 shots).',
      [
        ['run_id', 'string', 'Batch execution identifier (`EM-###`).'],
        ['mitigation', 'string', 'Strategy (`raw`, `readout-calibration`, `zne`, `pec`).'],
        ['shots', 'integer', 'Total measurement shots consumed.'],
        ['raw_fidelity', 'float', 'Baseline unmitigated fidelity.'],
        ['mitigated_fidelity', 'float', 'Post-mitigation fidelity estimate.'],
        ['overhead', 'float', 'Sampling overhead multiplier relative to `raw`.'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('error_mitigation_readouts.csv')\ndf['gain'] = df['mitigated_fidelity'] - df['raw_fidelity']\nprint(df.groupby('mitigation')[['mitigated_fidelity', 'gain', 'overhead']].mean())"
    ),
    domain: 'error-correction',
    license: 'MIT',
    owner: 'mei',
    downloads: 870,
    daysAgo: 10,
    fileName: 'error_mitigation_readouts.csv',
    columns: ['run_id', 'mitigation', 'shots', 'raw_fidelity', 'mitigated_fidelity', 'overhead'],
    rows: [
      ['EM-001', 'raw', 4096, 0.871, 0.871, 1.0], ['EM-002', 'readout-calibration', 4096, 0.874, 0.918, 1.2],
      ['EM-003', 'zne', 16384, 0.869, 0.936, 4.0], ['EM-004', 'pec', 65536, 0.865, 0.952, 16.0],
      ['EM-005', 'raw', 4096, 0.842, 0.842, 1.0], ['EM-006', 'readout-calibration', 4096, 0.846, 0.901, 1.2],
      ['EM-007', 'zne', 16384, 0.839, 0.923, 4.0], ['EM-008', 'pec', 65536, 0.835, 0.941, 16.0],
      ['EM-009', 'raw', 4096, 0.892, 0.892, 1.0], ['EM-010', 'readout-calibration', 4096, 0.894, 0.932, 1.2],
      ['EM-011', 'zne', 16384, 0.890, 0.948, 4.0], ['EM-012', 'pec', 65536, 0.888, 0.964, 16.0],
      ['EM-013', 'raw', 4096, 0.815, 0.815, 1.0], ['EM-014', 'readout-calibration', 4096, 0.818, 0.876, 1.2],
      ['EM-015', 'zne', 16384, 0.812, 0.904, 4.0], ['EM-016', 'pec', 65536, 0.809, 0.928, 16.0],
    ],
  },
  {
    slug: 'cirq-sycamore-calibration-snapshots',
    title: 'Cirq Sycamore Calibration Snapshots',
    summary: 'Per-qubit-pair coherence and gate error snapshots for a 54-qubit processor.',
    desc: buildDatasetCard(
      'Daily calibration records for adjacent two-qubit couplers on a 54-qubit planar Sycamore-class superconducting processor. Each snapshot captures energy relaxation ($T_1$), Hahn-echo dephasing ($T_2$), two-qubit CZ gate error via Cross-Entropy Benchmarking (XEB), and single-shot readout assignment error.\n\nUse this dataset to train calibration-drift anomaly detectors, benchmark noise-aware qubit routing passes, and study coupler-to-coupler variance across cooldown days.',
      'Coherence times ($T_1$, $T_2$) are fitted from exponential decay curves over 20 delay steps; two-qubit `cz_error` is extracted from 2-qubit XEB sequences of depth 4–20; `readout_error` averages $|0\\rangle \\to 1$ and $|1\\rangle \\to 0$ assignment infidelities.',
      [
        ['qubit_pair', 'string', 'Coupled physical qubit pair on the 2D planar grid (e.g. `Q12-Q13`).'],
        ['t1_us', 'float', 'Pair-averaged energy relaxation time $T_1$ in microseconds ($\\mu$s).'],
        ['t2_us', 'float', 'Pair-averaged Hahn-echo dephasing time $T_2$ in microseconds ($\\mu$s).'],
        ['cz_error', 'float', 'Two-qubit CZ gate error per cycle from XEB.'],
        ['readout_error', 'float', 'Mean single-qubit readout assignment error.'],
        ['date', 'ISO-date', 'Calibration snapshot date (`YYYY-MM-DD`).'],
      ],
      "import pandas as pd\n\ndf = pd.read_csv('sycamore_calibration.csv')\nprint(df.groupby('date')[['t1_us', 't2_us', 'cz_error', 'readout_error']].mean().round(4))"
    ),
    domain: 'quantum-computing',
    license: 'Apache-2.0',
    owner: 'thana',
    downloads: 610,
    daysAgo: 9,
    fileName: 'sycamore_calibration.csv',
    columns: ['qubit_pair', 't1_us', 't2_us', 'cz_error', 'readout_error', 'date'],
    rows: [
      ['Q12-Q13', 18.4, 11.2, 0.0082, 0.021, '2026-09-01'], ['Q13-Q14', 21.1, 14.8, 0.0075, 0.018, '2026-09-01'],
      ['Q14-Q15', 17.2, 10.1, 0.0091, 0.024, '2026-09-01'], ['Q15-Q16', 19.8, 12.6, 0.0088, 0.022, '2026-09-01'],
      ['Q22-Q23', 20.5, 13.4, 0.0079, 0.019, '2026-09-01'], ['Q23-Q24', 18.9, 11.7, 0.0086, 0.023, '2026-09-01'],
      ['Q24-Q25', 16.8, 9.8, 0.0096, 0.026, '2026-09-01'], ['Q33-Q34', 19.2, 12.1, 0.0084, 0.020, '2026-09-01'],
      ['Q12-Q13', 18.1, 10.9, 0.0085, 0.022, '2026-09-02'], ['Q13-Q14', 20.8, 14.3, 0.0077, 0.019, '2026-09-02'],
      ['Q14-Q15', 17.6, 10.4, 0.0089, 0.023, '2026-09-02'], ['Q15-Q16', 19.5, 12.3, 0.0090, 0.022, '2026-09-02'],
      ['Q22-Q23', 20.2, 13.1, 0.0081, 0.020, '2026-09-02'], ['Q23-Q24', 18.4, 11.3, 0.0088, 0.024, '2026-09-02'],
      ['Q24-Q25', 16.3, 9.4, 0.0102, 0.027, '2026-09-02'], ['Q33-Q34', 19.0, 11.9, 0.0086, 0.021, '2026-09-02'],
      ['Q12-Q13', 18.7, 11.5, 0.0080, 0.020, '2026-09-03'], ['Q13-Q14', 21.4, 15.1, 0.0073, 0.017, '2026-09-03'],
      ['Q14-Q15', 17.9, 10.7, 0.0087, 0.022, '2026-09-03'], ['Q15-Q16', 20.1, 12.9, 0.0084, 0.021, '2026-09-03'],
      ['Q22-Q23', 20.9, 13.8, 0.0076, 0.018, '2026-09-03'], ['Q23-Q24', 19.1, 12.0, 0.0083, 0.022, '2026-09-03'],
      ['Q24-Q25', 17.1, 10.0, 0.0094, 0.025, '2026-09-03'], ['Q33-Q34', 19.6, 12.4, 0.0081, 0.019, '2026-09-03'],
    ],
  },
]
const datasetId: Record<string, number> = {}
const datasetVersionId: Record<string, number> = {}
for (const seed of datasetSeeds) {
  const owner = userId[seed.owner]!
  const created = ago(seed.daysAgo)
  const existing = one<{ id: number }>('SELECT id FROM datasets WHERE owner_id = ? AND slug = ?', owner, seed.slug)
  let id = existing?.id
  if (!id) {
    id = one<{ id: number }>(
      `INSERT INTO datasets (slug, owner_id, title, summary, description, domain, license, visibility, moderation_status, featured, latest_version, download_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'public', 'approved', ?, 'v1.0.0', ?, ?, ?) RETURNING id`,
      seed.slug, owner, seed.title, seed.summary, seed.desc, seed.domain, seed.license, seed.featured ? 1 : 0, seed.downloads, created, created
    )!.id
  } else {
    run(`UPDATE datasets SET title = ?, summary = ?, description = ?, domain = ?, license = ?, visibility = 'public', moderation_status = 'approved', featured = ?, latest_version = 'v1.0.0', download_count = ?, updated_at = ? WHERE id = ?`, seed.title, seed.summary, seed.desc, seed.domain, seed.license, seed.featured ? 1 : 0, seed.downloads, created, id)
  }
  datasetId[seed.slug] = id
  const qasm = seed.qasm
  const columns = seed.columns ?? []
  const rows = seed.rows ?? []
  const content = qasm ?? toCsv(columns, rows)
  const contentType = qasm ? 'text/plain' : 'text/csv'
  const schema = qasm ? { format: 'qasm', code: qasm } : { format: 'csv', columns, preview_rows: rows.slice(0, 6).map((row) => Object.fromEntries(columns.map((column, index) => [column, row[index]]))) }
  const hash = sha(content)
  const key = `datasets/${id}/v1.0.0/seed-${seed.fileName}`
  storage(key, content, contentType)
  const version = one<{ id: number }>('SELECT id FROM dataset_versions WHERE dataset_id = ? AND version_tag = ?', id, 'v1.0.0')
  if (!version) {
    datasetVersionId[seed.slug] = one<{ id: number }>(
      `INSERT INTO dataset_versions (dataset_id, version_tag, changelog, storage_key, file_name, content_type, sha256, size_bytes, row_count, schema_json, created_by, created_at)
       VALUES (?, 'v1.0.0', 'Seeded public release', ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      id, key, seed.fileName, contentType, hash, Buffer.byteLength(content), qasm ? null : rows.length, JSON.stringify(schema), owner, created
    )!.id
  } else {
    run(`UPDATE dataset_versions SET changelog = 'Seeded public release', storage_key = ?, file_name = ?, content_type = ?, sha256 = ?, size_bytes = ?, row_count = ?, schema_json = ?, created_at = ? WHERE id = ?`, key, seed.fileName, contentType, hash, Buffer.byteLength(content), qasm ? null : rows.length, JSON.stringify(schema), created, version.id)
    datasetVersionId[seed.slug] = version.id
  }
}
const existingVersion = one<{ id: number }>("SELECT dv.id FROM dataset_versions dv JOIN datasets d ON d.id = dv.dataset_id WHERE d.slug = 'review-quantum-corpus-942818' AND dv.version_tag = 'v1.0.0'")
if (existingVersion) run('UPDATE dataset_versions SET schema_json = ? WHERE id = ?', JSON.stringify({ format: 'csv', columns: ['id', 'target'], preview_rows: [{ id: '1', target: '0.94' }, { id: '2', target: '0.88' }, { id: '3', target: '0.91' }] }), existingVersion.id)

const modelSeeds = [
  ['qiskit-surface-code-decoder-v2', 'Qiskit Surface Code Decoder v2', 'Graph-neural syndrome decoder for distance-3 to distance-7 rotated surface codes under circuit-level depolarizing noise. Accepts flattened stabilizer defect graphs and outputs minimum-weight logical flip probabilities with sub-millisecond inference latency.', 'qiskit', 'error-correction', 'Apache-2.0', 'ananya', 1480, 24],
  ['pennylane-vqe-h2-mitigator', 'PennyLane VQE H2 Mitigator', 'Hardware-efficient variational ansatz paired with a zero-noise extrapolation optimizer for molecular H2 and HeH+ ground-state estimation. Converges within 1.6 mHa chemical accuracy across equilibrium and stretched bond lengths.', 'pennylane', 'quantum-chemistry', 'MIT', 'kittisak', 1120, 22],
  ['cirq-qaoa-maxcut-compiler', 'Cirq QAOA MaxCut Compiler', 'Routing-aware compiler that lowers weighted and unweighted MaxCut QAOA circuits onto 2D planar superconducting gate sets ({sqrt(iSWAP), PhasedXZ}). Reduces two-qubit SWAP overhead by 22% on 3- and 4-regular graphs.', 'cirq', 'quantum-optimization', 'Apache-2.0', 'arjun', 890, 20],
  ['pytorch-quantum-noise-classifier', 'PyTorch Quantum Noise Classifier', '1D residual CNN classifier that identifies dominant hardware noise channels (depolarizing, amplitude damping, thermal relaxation, crosstalk) directly from calibration snapshots and fidelity curves.', 'pytorch', 'quantum-machine-learning', 'MIT', 'priya', 1340, 19],
  ['qiskit-grover-synthesizer', 'Qiskit Grover Synthesizer', 'Automatic phase-oracle synthesis and ancilla-uncomputation pass for multi-controlled Grover search circuits in OpenQASM 2.0 and Qiskit QuantumCircuit IR.', 'qiskit', 'circuit-synthesis', 'Apache-2.0', 'elena', 760, 18],
  ['pennylane-qgan-generator', 'PennyLane Quantum GAN Generator', 'Hybrid quantum-classical Wasserstein GAN generator for sampling multi-qubit probability distributions with parameterized StronglyEntanglingLayers.', 'pennylane', 'quantum-machine-learning', 'MIT', 'priya', 680, 17],
  ['cirq-transpiler-routing-v3', 'Cirq Transpiler Routing v3', 'Lookahead SABRE-style qubit routing pass minimizing two-qubit gate count and critical-path depth on heavy-hex and Sycamore planar lattices.', 'cirq', 'circuit-synthesis', 'Apache-2.0', 'thana', 910, 16],
  ['python-qec-benchmark-suite', 'Python QEC Benchmark Suite', 'Reference implementation of repetition and rotated surface code decoding harnesses (MWPM and Union-Find baselines) with Stim-compatible syndrome parsing.', 'python', 'error-correction', 'BSD-3-Clause', 'mei', 530, 15],
  ['tensorflow-quantum-layer-optimizer', 'TensorFlow Quantum Layer Optimizer', 'Layer-wise variational circuit optimizer combining parameter-shift analytic gradients with SPSA warm-starts for noisy quantum circuit simulation.', 'tensorflow', 'quantum-machine-learning', 'Apache-2.0', 'rina', 480, 14],
  ['pytorch-vqe-ansatz-search', 'PyTorch VQE Ansatz Search', 'Differentiable architecture search over hardware-efficient VQE ansatz topologies, balancing circuit depth against ground-state energy variance.', 'pytorch', 'quantum-chemistry', 'MIT', 'kittisak', 610, 13],
  ['qiskit-readout-mitigator', 'Qiskit Readout Mitigator', 'Assignment-matrix calibration and tensored-mitigation model for correcting correlated single-shot readout errors across 4- to 16-qubit registers.', 'qiskit', 'error-correction', 'Apache-2.0', 'mei', 1240, 12],
  ['pennylane-quantum-kernel-classifier', 'PennyLane Quantum Kernel Classifier', 'Fidelity quantum kernel feature map and scikit-learn SVM wrapper for low-dimensional tabular classification with Nystrom kernel approximation.', 'pennylane', 'quantum-machine-learning', 'Apache-2.0', 'priya', 720, 11],
] as const

const modelId: Record<string, number> = {}
for (const [index, [slug, title, summary, framework, taskType, license, ownerKey, downloads, daysAgo]] of modelSeeds.entries()) {
  const owner = userId[ownerKey]!
  const created = ago(daysAgo)
  const existing = one<{ id: number }>('SELECT id FROM models WHERE owner_id = ? AND slug = ?', owner, slug)
  let id = existing?.id
  if (!id) {
    id = one<{ id: number }>(
      `INSERT INTO models (slug, owner_id, title, summary, framework, task_type, license, visibility, moderation_status, latest_version, download_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'public', 'approved', 'v1.0.0', ?, ?, ?) RETURNING id`,
      slug, owner, title, summary, framework, taskType, license, downloads, created, created
    )!.id
  } else {
    run(`UPDATE models SET title = ?, summary = ?, framework = ?, task_type = ?, license = ?, visibility = 'public', moderation_status = 'approved', latest_version = 'v1.0.0', download_count = ?, updated_at = ? WHERE id = ?`, title, summary, framework, taskType, license, downloads, created, id)
  }
  modelId[slug] = id
  const fileName = `${slug}-v1.0.0.json`
  const content = JSON.stringify({
    model: title,
    version: 'v1.0.0',
    framework,
    task_type: taskType,
    license,
    architecture: {
      layers: 4 + (index % 3),
      hidden_dim: 64 * (1 + (index % 2)),
      activation: 'gelu',
      parameter_count: 16384 * (1 + (index % 4)),
    },
    evaluation: {
      validation_score: Number((0.912 + (index % 5) * 0.014).toFixed(4)),
      latency_ms: Number((1.4 + index * 0.25).toFixed(2)),
    },
    weights: Array.from({ length: 32 }, (_, i) => Number(((i + 1) * 0.137 + index * 0.011).toFixed(4))),
  }, null, 2)
  const key = `models/${id}/v1.0.0/seed-${fileName}`
  const hash = sha(content)
  storage(key, content, 'application/json')
  const changelog = `v1.0.0 release for ${title} (${framework}, ${taskType}). Includes serialized weights, hyperparameter configuration, and validation benchmarks.`
  const version = one<{ id: number }>("SELECT id FROM model_versions WHERE model_id = ? AND version_tag = 'v1.0.0'", id)
  if (!version) {
    run(`INSERT INTO model_versions (model_id, version_tag, changelog, storage_key, file_name, content_type, sha256, size_bytes, created_by, created_at) VALUES (?, 'v1.0.0', ?, ?, ?, 'application/json', ?, ?, ?, ?)`, id, changelog, key, fileName, hash, Buffer.byteLength(content), owner, created)
  } else {
    run('UPDATE model_versions SET changelog = ?, storage_key = ?, file_name = ?, sha256 = ?, size_bytes = ?, created_at = ? WHERE id = ?', changelog, key, fileName, hash, Buffer.byteLength(content), created, version.id)
  }
}

type BenchmarkSeed = { slug: string; title: string; owner: string; taskType: 'classification' | 'regression' | 'qasm'; metric: 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'; direction: 'asc' | 'desc'; status: 'active' | 'closed'; dataset?: string; start: number; end: number }
const benchmarkSeeds: BenchmarkSeed[] = [
  { slug: 'quantum-circuit-fidelity-open', title: 'Quantum Circuit Fidelity Open', owner: 'ananya', taskType: 'regression', metric: 'fidelity', direction: 'desc', status: 'active', dataset: 'quantum-fidelity-benchmark-corpus', start: -14, end: 21 },
  { slug: 'vqe-ground-state-energy-challenge', title: 'VQE Ground-State Energy Challenge', owner: 'kittisak', taskType: 'regression', metric: 'rmse', direction: 'asc', status: 'active', dataset: 'vqe-ground-state-hamiltonians', start: -10, end: 18 },
  { slug: 'qaoa-maxcut-approximation-cup', title: 'QAOA MaxCut Approximation Cup', owner: 'arjun', taskType: 'classification', metric: 'f1', direction: 'desc', status: 'active', dataset: 'qaoa-maxcut-graph-library', start: -7, end: 14 },
  { slug: 'surface-code-logical-error-benchmark', title: 'Surface Code Logical Error Benchmark', owner: 'ananya', taskType: 'classification', metric: 'accuracy', direction: 'desc', status: 'active', dataset: 'surface-code-syndrome-traces', start: -12, end: 20 },
  { slug: 'openqasm-grover-gate-optimization', title: 'OpenQASM Grover Gate Optimization', owner: 'thana', taskType: 'qasm', metric: 'gate_count', direction: 'asc', status: 'active', dataset: 'openqasm-grover-circuits', start: -5, end: 16 },
  { slug: 'pennylane-variational-classifier-cup', title: 'PennyLane Variational Classifier Cup', owner: 'priya', taskType: 'classification', metric: 'f1', direction: 'desc', status: 'active', dataset: 'pennylane-variational-circuits', start: -9, end: 12 },
  { slug: 'qkd-channel-loss-prediction', title: 'QKD Channel Loss Prediction', owner: 'chayanit', taskType: 'regression', metric: 'rmse', direction: 'asc', status: 'closed', dataset: 'qkd-channel-loss-profiles', start: -60, end: -7 },
  { slug: 'photonic-interferometer-calibration-challenge', title: 'Photonic Interferometer Calibration Challenge', owner: 'nattapong', taskType: 'regression', metric: 'rmse', direction: 'asc', status: 'active', dataset: 'photonic-interferometer-calibration', start: -11, end: 13 },
  { slug: 'neutral-atom-schedule-optimization', title: 'Neutral Atom Schedule Optimization', owner: 'lucas', taskType: 'regression', metric: 'fidelity', direction: 'desc', status: 'closed', dataset: 'neutral-atom-array-schedules', start: -45, end: -5 },
  { slug: 'quantum-sensor-drift-classification', title: 'Quantum Sensor Drift Classification', owner: 'somchai', taskType: 'classification', metric: 'f1', direction: 'desc', status: 'active', dataset: 'quantum-sensor-magnetometry-readouts', start: -6, end: 15 },
  { slug: 'error-mitigation-fidelity-showdown', title: 'Error Mitigation Fidelity Showdown', owner: 'mei', taskType: 'regression', metric: 'fidelity', direction: 'desc', status: 'active', dataset: 'quantum-error-mitigation-readouts', start: -8, end: 17 },
  { slug: 'sycamore-calibration-anomaly-detection', title: 'Sycamore Calibration Anomaly Detection', owner: 'thana', taskType: 'classification', metric: 'accuracy', direction: 'desc', status: 'closed', dataset: 'cirq-sycamore-calibration-snapshots', start: -55, end: -8 },
]
const benchmarkId: Record<string, number> = {}
const scoreFor = (metric: string, index: number) =>
  metric === 'fidelity' ? Number((0.988 - index * 0.013).toFixed(4)) : metric === 'accuracy' ? Number((0.974 - index * 0.011).toFixed(4)) : metric === 'f1' ? Number((0.958 - index * 0.014).toFixed(4)) : metric === 'rmse' ? Number((0.041 + index * 0.013).toFixed(4)) : 172 + index * 27
const submissionTitles = ['Calibrated Ensemble Run', 'Depth-Tuned Mitigated Submission', 'Hybrid Solver v2', 'Noise-Aware Feature Pipeline', 'Compact Circuit Optimization', 'Robust Cross-Validation Entry']

for (const [bIndex, seed] of benchmarkSeeds.entries()) {
  const owner = userId[seed.owner]!
  const dsId = seed.dataset ? datasetId[seed.dataset]! : null
  const dvId = seed.dataset ? datasetVersionId[seed.dataset]! : null
  const created = ago(Math.abs(seed.start) + 2)
  const existing = one<{ id: number }>('SELECT id FROM benchmarks WHERE owner_id = ? AND slug = ?', owner, seed.slug)
  let id = existing?.id
  const metricFormula =
    seed.metric === 'rmse'
      ? '$$\\text{RMSE} = \\sqrt{\\frac{1}{N} \\sum_{i=1}^{N} (\\hat{y}_i - y_i)^2}$$'
      : seed.metric === 'fidelity'
      ? '$$\\bar{F} = \\frac{1}{N} \\sum_{i=1}^{N} F(\\rho_i, |\\psi_i\\rangle\\langle\\psi_i|)$$'
      : seed.metric === 'f1'
      ? '$$F_1 = \\frac{2 \\cdot \\text{Precision} \\cdot \\text{Recall}}{\\text{Precision} + \\text{Recall}}$$'
      : seed.metric === 'accuracy'
      ? '$$\\text{Accuracy} = \\frac{1}{N} \\sum_{i=1}^{N} \\mathbb{1}[\\hat{y}_i = y_i]$$'
      : '$$\\text{Score} = \\text{Total Two-Qubit + Single-Qubit Native Gate Count}$$'
  const submissionExample =
    seed.taskType === 'qasm'
      ? '```qasm\nOPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[4];\ncreg c[4];\n// Your optimized circuit here\nmeasure q -> c;\n```'
      : '```csv\nid,prediction\n1,0.9412\n2,0.8875\n3,0.9160\n```'
  const description = [
    `## Overview`,
    '',
    `${seed.title} evaluates reproducible ${seed.taskType} models against the held-out split of \`${seed.dataset ?? 'corpus'}\`. Every submission is scored deterministically on the SiamQuantum Atlas server with zero manual intervention.`,
    '',
    `## Evaluation Metric`,
    '',
    `Submissions are ranked by **${seed.metric}** (${seed.direction === 'asc' ? 'lower is better' : 'higher is better'}):`,
    '',
    metricFormula,
    '',
    `## Submission Format`,
    '',
    submissionExample,
  ].join('\n')
  const rules = [
    `1. **Deterministic Scoring**: All valid submissions are evaluated automatically on the held-out split using \`${seed.metric}\`.`,
    `2. **Submission Limits**: Up to 5 scored submissions per user and 5 per team during the active window.`,
    `3. **Reproducibility**: Include model architecture or transpiler pass notes in your submission metadata.`,
    `4. **Data Policy**: Only public QAtlas datasets and documented physics priors are permitted; probing test labels is prohibited.`,
  ].join('\n\n')
  if (!id) {
    id = one<{ id: number }>(
      `INSERT INTO benchmarks (slug, owner_id, title, description, task_type, metric_name, metric_direction, dataset_id, dataset_version_id, ground_truth_key, scorer_config_json, status, starts_at, ends_at, created_at, updated_at, rules_text, submission_limit_per_user, submission_limit_per_team)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?, ?, ?, ?, 5, 5) RETURNING id`,
      seed.slug, owner, seed.title, description, seed.taskType, seed.metric, seed.direction, dsId, dvId, seed.metric === 'gate_count' ? null : 'target', seed.status, fromNow(seed.start), fromNow(seed.end), created, created, rules
    )!.id
  } else {
    run('UPDATE benchmarks SET title = ?, description = ?, task_type = ?, metric_name = ?, metric_direction = ?, dataset_id = ?, dataset_version_id = ?, status = ?, starts_at = ?, ends_at = ?, rules_text = ?, updated_at = ? WHERE id = ?', seed.title, description, seed.taskType, seed.metric, seed.direction, dsId, dvId, seed.status, fromNow(seed.start), fromNow(seed.end), rules, created, id)
  }
  benchmarkId[seed.slug] = id
  for (let i = 0; i < 7; i++) {
    const user = userIds[(bIndex + i) % userIds.length]!
    db.prepare('INSERT OR IGNORE INTO competition_participants (benchmark_id, user_id, team_id, joined_at) VALUES (?, ?, ?, ?)').run(id, user, i % 3 === 0 ? teamIds[(bIndex + i) % teamIds.length]! : null, ago(Math.max(1, Math.abs(seed.start) - i)))
    if (i >= 6) continue
    const title = `${submissionTitles[i]} #${bIndex + 1}`
    if (one<{ id: number }>('SELECT id FROM benchmark_submissions WHERE benchmark_id = ? AND title = ?', id, title)) continue
    const score = scoreFor(seed.metric, i)
    const content = `id,prediction\n1,${score}\n2,${Number((score * 0.98).toFixed(4))}\n`
    const hash = sha(content)
    const key = `benchmarks/${id}/submissions/seed-${bIndex + 1}-${i + 1}.csv`
    storage(key, content, 'text/csv')
    run(
      `INSERT INTO benchmark_submissions (benchmark_id, user_id, title, notes, artifact_key, sha256, status, score, metrics_json, error_text, evaluated_at, created_at, team_id)
       VALUES (?, ?, ?, ?, ?, ?, 'scored', ?, ?, NULL, ?, ?, ?)`,
      id, user, title, `Reference submission for ${seed.title}.`, key, hash, score, JSON.stringify({ [seed.metric]: score }), ago(Math.max(1, Math.abs(seed.start) - i), i), ago(Math.max(1, Math.abs(seed.start) - i), i), i % 3 === 1 ? teamIds[(bIndex + i) % teamIds.length]! : null
    )
  }
}

const existingBench = one<{ id: number }>("SELECT id FROM benchmarks WHERE slug = 'review-fidelity-bench-942818'")
if (existingBench) {
  for (let i = 0; i < 6; i++) {
    const user = userIds[i % userIds.length]!
    db.prepare('INSERT OR IGNORE INTO competition_participants (benchmark_id, user_id, team_id, joined_at) VALUES (?, ?, ?, ?)').run(existingBench.id, user, i % 2 === 0 ? teamIds[i % teamIds.length]! : null, ago(8 - i))
    const title = `${submissionTitles[i]} — Review Fidelity`
    if (one<{ id: number }>('SELECT id FROM benchmark_submissions WHERE benchmark_id = ? AND title = ?', existingBench.id, title)) continue
    const score = Number((0.974 - i * 0.011).toFixed(4))
    const content = `id,prediction\n1,${score}\n2,${Number((score - 0.03).toFixed(4))}\n3,${Number((score - 0.06).toFixed(4))}\n`
    const hash = sha(content)
    const key = `benchmarks/${existingBench.id}/submissions/seed-review-${i + 1}.csv`
    storage(key, content, 'text/csv')
    run(
      `INSERT INTO benchmark_submissions (benchmark_id, user_id, title, notes, artifact_key, sha256, status, score, metrics_json, error_text, evaluated_at, created_at, team_id)
       VALUES (?, ?, ?, 'Mock reviewer submission for leaderboard variety.', ?, ?, 'scored', ?, ?, NULL, ?, ?, ?)`,
      existingBench.id, user, title, key, hash, score, JSON.stringify({ fidelity: score, mae: Number((0.05 - i * 0.004).toFixed(4)) }), ago(7 - i, i), ago(7 - i, i), i % 2 === 0 ? teamIds[i % teamIds.length]! : null
    )
  }
}

const scoredBenchmarks = db.prepare("SELECT id, title, metric_direction FROM benchmarks WHERE status <> 'draft'").all() as Array<{ id: number; title: string; metric_direction: string }>
for (const bench of scoredBenchmarks) {
  const rows = db.prepare(`SELECT user_id FROM benchmark_submissions WHERE benchmark_id = ? AND status = 'scored' AND score IS NOT NULL ORDER BY score ${bench.metric_direction === 'asc' ? 'ASC' : 'DESC'}, created_at ASC, id ASC`).all(bench.id) as Array<{ user_id: string }>
  const seen = new Set<string>()
  const tiers = ['gold', 'silver', 'bronze']
  let tierIndex = 0
  for (const row of rows) {
    if (seen.has(row.user_id)) continue
    seen.add(row.user_id)
    const tier = tiers[tierIndex]!
    db.prepare("INSERT OR IGNORE INTO user_medals (user_id, source_type, source_id, tier, title, awarded_at) VALUES (?, 'benchmark', ?, ?, ?, ?)").run(row.user_id, bench.id, tier, `${bench.title} — ${tier[0]!.toUpperCase()}${tier.slice(1)}`, ago(3 + tierIndex))
    tierIndex += 1
    if (tierIndex >= 3) break
  }
}

const notebookSeeds = [
  ['qiskit-bell-state-walkthrough', 'Qiskit Bell State Walkthrough', 'Build and measure a Bell state with Qiskit Aer and inspect the resulting counts distribution.', 'python', 'ananya', 'completed', 'quantum-fidelity-benchmark-corpus', 'quantum-circuit-fidelity-open', 8],
  ['vqe-h2-energy-scan', 'VQE H2 Energy Scan', 'Run a parameter sweep for the H2 variational ansatz and compare against exact diagonalization.', 'python', 'kittisak', 'completed', 'vqe-ground-state-hamiltonians', 'vqe-ground-state-energy-challenge', 7],
  ['surface-code-syndrome-decoder', 'Surface Code Syndrome Decoder', 'Train a small graph-based syndrome decoder on distance-3 and distance-5 traces.', 'python', 'ananya', 'completed', 'surface-code-syndrome-traces', 'surface-code-logical-error-benchmark', 6],
  ['qaoa-maxcut-demo', 'QAOA MaxCut Demo', 'Explore depth-2 QAOA on a 4-node ring graph and compare sampled cuts.', 'python', 'arjun', 'completed', 'qaoa-maxcut-graph-library', 'qaoa-maxcut-approximation-cup', 5],
  ['openqasm-grover-circuit', 'OpenQASM Grover Circuit', 'Minimal four-qubit Grover search circuit written in OpenQASM 2.0.', 'qasm', 'thana', 'idle', 'openqasm-grover-circuits', 'openqasm-grover-gate-optimization', 5],
  ['openqasm-qft-circuit', 'OpenQASM QFT Circuit', 'Three-qubit quantum Fourier transform template with controlled phase rotations.', 'qasm', 'elena', 'idle', null, null, 4],
  ['typescript-quantum-circuit-sim', 'TypeScript Quantum Circuit Simulator', 'TypeScript state-vector simulator for small Clifford+T circuits with amplitude inspection.', 'typescript', 'priya', 'queued', null, null, 4],
  ['pennylane-quantum-kernel', 'PennyLane Quantum Kernel', 'Compute a fidelity quantum kernel matrix for a toy two-feature classification dataset.', 'python', 'priya', 'completed', 'pennylane-variational-circuits', 'pennylane-variational-classifier-cup', 3],
  ['photonic-interferometer-fit', 'Photonic Interferometer Fit', 'Fit visibility curves to phase sweeps and estimate thermal drift for PIC calibration runs.', 'python', 'nattapong', 'idle', 'photonic-interferometer-calibration', 'photonic-interferometer-calibration-challenge', 3],
  ['qec-threshold-estimation', 'QEC Threshold Estimation', 'Estimate the surface-code logical error threshold from multi-distance simulation data.', 'python', 'mei', 'failed', 'surface-code-syndrome-traces', 'surface-code-logical-error-benchmark', 2],
  ['quantum-noise-mitigation-compare', 'Quantum Noise Mitigation Compare', 'Compare raw, ZNE, PEC, and readout-calibrated fidelities on identical circuit batches.', 'python', 'mei', 'completed', 'quantum-error-mitigation-readouts', 'error-mitigation-fidelity-showdown', 2],
  ['neutral-atom-schedule-optimizer', 'Neutral Atom Schedule Optimizer', 'TypeScript utility to compare Rydberg pulse schedules against target blockade radii.', 'typescript', 'lucas', 'idle', 'neutral-atom-array-schedules', 'neutral-atom-schedule-optimization', 1],
] as const

const notebookCode = (language: string, title: string) => {
  if (language === 'qasm') {
    return [
      `OPENQASM 2.0;`,
      `include "qelib1.inc";`,
      `// ${title}`,
      `// Portable OpenQASM 2.0 circuit with phase entanglement and readout`,
      `qreg q[4];`,
      `creg c[4];`,
      ``,
      `// State preparation`,
      `h q[0];`,
      `h q[1];`,
      `h q[2];`,
      `rz(pi/4) q[3];`,
      ``,
      `// Entangling block`,
      `cx q[0], q[1];`,
      `cu1(pi/2) q[1], q[2];`,
      `cx q[2], q[3];`,
      `rz(pi/8) q[2];`,
      `cx q[0], q[2];`,
      ``,
      `// Basis rotation and measurement`,
      `h q[0];`,
      `h q[1];`,
      `measure q -> c;`,
    ].join('\n')
  }
  if (language === 'typescript') {
    return [
      `// ${title}`,
      `type Amplitude = { re: number; im: number }`,
      ``,
      `const norm = (s: Amplitude[]): number =>`,
      `  s.reduce((acc, a) => acc + a.re * a.re + a.im * a.im, 0)`,
      ``,
      `const applyHadamard = (s: Amplitude[]): Amplitude[] => [`,
      `  { re: (s[0]!.re + s[1]!.re) / Math.SQRT2, im: (s[0]!.im + s[1]!.im) / Math.SQRT2 },`,
      `  { re: (s[0]!.re - s[1]!.re) / Math.SQRT2, im: (s[0]!.im - s[1]!.im) / Math.SQRT2 },`,
      `]`,
      ``,
      `const applyPhase = (s: Amplitude[], theta: number): Amplitude[] => [`,
      `  s[0]!,`,
      `  {`,
      `    re: s[1]!.re * Math.cos(theta) - s[1]!.im * Math.sin(theta),`,
      `    im: s[1]!.re * Math.sin(theta) + s[1]!.im * Math.cos(theta),`,
      `  },`,
      `]`,
      ``,
      `const initial: Amplitude[] = [{ re: 1, im: 0 }, { re: 0, im: 0 }]`,
      `const rotated = applyHadamard(applyPhase(applyHadamard(initial), Math.PI / 4))`,
      `console.log({ norm: norm(rotated).toFixed(6), probabilities: rotated.map((a) => Number((a.re ** 2 + a.im ** 2).toFixed(4))) })`,
    ].join('\n')
  }
  return [
    `# ${title}`,
    `import numpy as np`,
    ``,
    `def evaluate_fidelity_batch(samples: np.ndarray, baseline: float = 0.90) -> dict:`,
    `    mean_val = float(samples.mean())`,
    `    std_val = float(samples.std())`,
    `    above_baseline = int(np.sum(samples >= baseline))`,
    `    return {`,
    `        "count": int(samples.size),`,
    `        "mean": round(mean_val, 4),`,
    `        "std": round(std_val, 4),`,
    `        "min": round(float(samples.min()), 4),`,
    `        "max": round(float(samples.max()), 4),`,
    `        "pass_rate": round(above_baseline / samples.size, 4),`,
    `    }`,
    ``,
    `samples = np.array([0.943, 0.882, 0.914, 0.971, 0.958, 0.861, 0.938, 0.904])`,
    `summary = evaluate_fidelity_batch(samples)`,
    `print("summary:", summary)`,
  ].join('\n')
}

const notebookId: Record<string, number> = {}
for (const [index, [slug, title, summary, language, ownerKey, status, datasetSlug, benchmarkSlug, daysAgo]] of notebookSeeds.entries()) {
  const owner = userId[ownerKey]!
  const created = ago(daysAgo)
  const extracted = language === 'python' && status === 'completed' ? '\nmean 0.925\nstd 0.032\n' : ''
  const error = status === 'failed' ? 'ValueError: cannot fit curve with zero logical error rate' : null
  const output = status === 'idle' || status === 'queued' ? null : JSON.stringify({ stdout: extracted, stderr: error ? 'RuntimeWarning: divide by zero\n' : '', error, images: [], ran_at: created })
  const existing = one<{ id: number }>('SELECT id FROM notebooks WHERE owner_id = ? AND slug = ?', owner, slug)
  const dsId = datasetSlug ? datasetId[datasetSlug] ?? null : null
  const dvId = datasetSlug ? datasetVersionId[datasetSlug] ?? null : null
  const bmId = benchmarkSlug ? benchmarkId[benchmarkSlug] ?? null : null
  let id = existing?.id
  if (!id) {
    id = one<{ id: number }>(
      `INSERT INTO notebooks (slug, owner_id, title, summary, language, code_content, output_json, execution_status, dataset_id, dataset_version_id, benchmark_id, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', 'approved', ?, ?) RETURNING id`,
      slug, owner, title, summary, language, notebookCode(language, title), output, status, dsId, dvId, bmId, created, ago(Math.max(0, daysAgo - 1))
    )!.id
  } else {
    run(`UPDATE notebooks SET title = ?, summary = ?, language = ?, code_content = ?, output_json = ?, execution_status = ?, dataset_id = ?, dataset_version_id = ?, benchmark_id = ?, visibility = 'public', moderation_status = 'approved', updated_at = ? WHERE id = ?`, title, summary, language, notebookCode(language, title), output, status, dsId, dvId, bmId, ago(Math.max(0, daysAgo - 1)), id)
  }
  notebookId[slug] = id
  if (index < 0) break
}

type CourseSeed = {
  slug: string
  title: string
  summary: string
  level: 'beginner' | 'intermediate' | 'advanced'
  ownerKey: string
  daysAgo: number
  estimatedHours: number
  learningOutcomes: string[]
  prerequisites: string[]
  lessonTitles: string[]
}

const courseSeeds: CourseSeed[] = [
  {
    slug: 'quantum-computing-foundations',
    title: 'Quantum Computing Foundations',
    summary: 'Start from qubits and superposition, then build and measure your first circuits in Qiskit.',
    level: 'beginner',
    ownerKey: 'priya',
    daysAgo: 35,
    estimatedHours: 4.5,
    learningOutcomes: [
      'Represent single- and multi-qubit states on the Bloch sphere and in Dirac notation',
      'Construct Bell states and basic entanglement circuits using Hadamard and CNOT gates',
      'Interpret shot-based measurement histograms and sampling variance in Qiskit',
    ],
    prerequisites: [
      'Introductory linear algebra (vectors, matrices, inner products)',
      'Basic Python programming familiarity',
    ],
    lessonTitles: ['What Is a Qubit?', 'Quantum Gates and Circuits', 'First Bell State', 'Measuring and Interpreting Results'],
  },
  {
    slug: 'variational-algorithms-in-practice',
    title: 'Variational Algorithms in Practice',
    summary: 'Implement VQE and QAOA workflows with PennyLane and Qiskit, from ansatz design to mitigation.',
    level: 'intermediate',
    ownerKey: 'kittisak',
    daysAgo: 30,
    estimatedHours: 6.0,
    learningOutcomes: [
      'Design hardware-efficient and problem-inspired variational ansatze',
      'Compute parameter-shift gradients and optimize hybrid quantum-classical loops',
      'Apply readout and zero-noise extrapolation mitigation to expectation values',
      'Benchmark VQE and QAOA convergence against classical baselines',
    ],
    prerequisites: [
      'Foundational quantum gates and Pauli observables',
      'Python experience with NumPy and gradient-based optimizers',
    ],
    lessonTitles: ['VQE Foundations', 'QAOA Layer Design', 'PennyLane Circuits', 'Noise Mitigation'],
  },
  {
    slug: 'quantum-error-correction-bootcamp',
    title: 'Quantum Error Correction Bootcamp',
    summary: 'Learn repetition codes, surface codes, syndrome decoding, and logical error rates.',
    level: 'advanced',
    ownerKey: 'ananya',
    daysAgo: 27,
    estimatedHours: 7.5,
    learningOutcomes: [
      'Formulate stabilizer codes and syndrome extraction circuits',
      'Decode X/Z syndromes on rotated planar surface codes using MWPM',
      'Estimate logical error rates across code distances and physical error thresholds',
    ],
    prerequisites: [
      'Multi-qubit Pauli group and stabilizer formalism',
      'Familiarity with depolarizing and measurement noise channels',
      'Python data analysis with pandas or Stim',
    ],
    lessonTitles: ['Repetition Codes', 'Surface Code Basics', 'Syndrome Decoding', 'Logical Error Rates'],
  },
  {
    slug: 'quantum-machine-learning-starter',
    title: 'Quantum Machine Learning Starter',
    summary: 'Build intuition for quantum feature maps, kernels, and hybrid generative models.',
    level: 'beginner',
    ownerKey: 'priya',
    daysAgo: 24,
    estimatedHours: 4.0,
    learningOutcomes: [
      'Encode classical tabular features into quantum Hilbert spaces with angle and ZZ maps',
      'Evaluate quantum kernel matrices for support vector classification',
      'Train hybrid quantum-classical classifiers and generative circuits',
    ],
    prerequisites: [
      'Basic quantum circuits and rotation gates',
      'Introductory supervised machine learning concepts',
    ],
    lessonTitles: ['Feature Maps', 'Quantum Kernels', 'Quantum GANs'],
  },
  {
    slug: 'qiskit-transpiler-and-hardware',
    title: 'Qiskit Transpiler and Hardware',
    summary: 'Understand transpilation passes, routing, and hardware calibration for near-term devices.',
    level: 'intermediate',
    ownerKey: 'elena',
    daysAgo: 22,
    estimatedHours: 5.0,
    learningOutcomes: [
      'Decompose logical circuits into native hardware basis gate sets',
      'Minimize SWAP overhead using SABRE layout and routing passes',
      'Incorporate device calibration snapshots and readout mitigation into execution',
    ],
    prerequisites: [
      'Experience building circuits in Qiskit or OpenQASM',
      'Understanding of two-qubit gate connectivity constraints',
    ],
    lessonTitles: ['Transpilation Pipeline', 'Routing and Mapping', 'Calibration and Readout'],
  },
  {
    slug: 'quantum-chemistry-with-vqe',
    title: 'Quantum Chemistry with VQE',
    summary: 'From second quantization to Jordan-Wigner Hamiltonians and molecular ground-state estimation.',
    level: 'advanced',
    ownerKey: 'rina',
    daysAgo: 20,
    estimatedHours: 6.5,
    learningOutcomes: [
      'Map fermionic molecular Hamiltonians to qubit operators via Jordan-Wigner',
      'Construct UCCSD and symmetry-preserving ansatze for small molecules',
      'Compute dissociation curves for H2 and LiH within chemical accuracy',
    ],
    prerequisites: [
      'Quantum mechanics and Hartree-Fock basics',
      'Familiarity with variational quantum algorithms',
    ],
    lessonTitles: ['Second Quantization', 'Jordan-Wigner Mapping', 'VQE for H2'],
  },
  {
    slug: 'openqasm-circuit-design',
    title: 'OpenQASM Circuit Design',
    summary: 'Write portable OpenQASM 2.0 circuits and optimize Grover and QFT building blocks.',
    level: 'beginner',
    ownerKey: 'thana',
    daysAgo: 18,
    estimatedHours: 4.0,
    learningOutcomes: [
      'Author valid OpenQASM 2.0 programs with custom gate definitions and registers',
      'Implement multi-controlled oracles and Grover diffusion operators',
      'Profile native gate counts and circuit depth across benchmark targets',
    ],
    prerequisites: [
      'Basic familiarity with quantum logic gates',
      'Comfort reading structured text/code formats',
    ],
    lessonTitles: ['OpenQASM Syntax', 'Grover Search', 'QASM Benchmarks'],
  },
  {
    slug: 'quantum-optimization-with-qaoa',
    title: 'Quantum Optimization with QAOA',
    summary: 'Model MaxCut and combinatorial problems, design QAOA layers, and tune classical parameters.',
    level: 'intermediate',
    ownerKey: 'arjun',
    daysAgo: 16,
    estimatedHours: 5.5,
    learningOutcomes: [
      'Translate combinatorial graph problems into Ising cost Hamiltonians',
      'Build alternating cost and mixer QAOA circuit layers',
      'Tune gamma/beta schedules and evaluate approximation ratios on MaxCut graphs',
    ],
    prerequisites: [
      'Graph theory basics (vertices, edges, cuts)',
      'Introductory quantum circuits and Pauli-Z expectation values',
    ],
    lessonTitles: ['MaxCut Problem Model', 'QAOA Layers', 'Parameter Optimization'],
  },
]

const youtubeVideoIds = ['F_Riqjdh2oM', 'JhHMJCUmq28', 'QuR969uMICM', 'tsbCSkvHhMo', 'lt4OAm858uA'] as const

const lessonDataset = ['quantum-fidelity-benchmark-corpus', 'vqe-ground-state-hamiltonians', 'surface-code-syndrome-traces', 'pennylane-variational-circuits', 'cirq-sycamore-calibration-snapshots', 'vqe-ground-state-hamiltonians', 'openqasm-grover-circuits', 'qaoa-maxcut-graph-library']
const lessonBenchmark = ['quantum-circuit-fidelity-open', 'vqe-ground-state-energy-challenge', 'surface-code-logical-error-benchmark', 'pennylane-variational-classifier-cup', 'openqasm-grover-gate-optimization', 'error-mitigation-fidelity-showdown', 'openqasm-grover-gate-optimization', 'qaoa-maxcut-approximation-cup']
const lessonNotebook = ['qiskit-bell-state-walkthrough', 'vqe-h2-energy-scan', 'surface-code-syndrome-decoder', 'pennylane-quantum-kernel', 'typescript-quantum-circuit-sim', 'quantum-noise-mitigation-compare', 'openqasm-grover-circuit', 'qaoa-maxcut-demo']
const courseId: Record<string, number> = {}
for (const [index, seed] of courseSeeds.entries()) {
  const { slug, title, summary, level, ownerKey, daysAgo, estimatedHours, learningOutcomes, prerequisites, lessonTitles } = seed
  const owner = userId[ownerKey]!
  const created = ago(daysAgo)
  const outcomesJson = JSON.stringify(learningOutcomes)
  const prerequisitesJson = JSON.stringify(prerequisites)
  const existing = one<{ id: number }>('SELECT id FROM courses WHERE slug = ?', slug)
  let id = existing?.id
  if (!id) {
    id = one<{ id: number }>(
      'INSERT INTO courses (slug, owner_id, title, summary, level, status, learning_outcomes, prerequisites, estimated_hours, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
      slug,
      owner,
      title,
      summary,
      level,
      'published',
      outcomesJson,
      prerequisitesJson,
      estimatedHours,
      created,
      created
    )!.id
  } else {
    run(
      "UPDATE courses SET title = ?, summary = ?, level = ?, status = 'published', learning_outcomes = ?, prerequisites = ?, estimated_hours = ?, updated_at = ? WHERE id = ?",
      title,
      summary,
      level,
      outcomesJson,
      prerequisitesJson,
      estimatedHours,
      created,
      id
    )
  }
  courseId[slug] = id
  for (const [lessonIndex, lessonTitle] of lessonTitles.entries()) {
    const lessonSlug = `lesson-${lessonIndex + 1}`
    const dsSlug = lessonDataset[index]!
    const bmSlug = lessonBenchmark[index]!
    const nbSlug = lessonNotebook[index]!
    const hasVideo = lessonIndex < 2
    const videoProvider = hasVideo ? 'youtube' : null
    const videoId = hasVideo ? youtubeVideoIds[(index + lessonIndex) % youtubeVideoIds.length]! : null
    const durationMinutes = 8 + ((index * 3 + lessonIndex * 5) % 18)
    const content = [
      `## ${lessonTitle}`,
      '',
      `In **${title}** (Module ${lessonIndex + 1} of ${lessonTitles.length}), we examine **${lessonTitle}** from first principles and connect the mathematical formulation directly to reproducible QAtlas experiments.`,
      '',
      `### Mathematical Formulation`,
      '',
      `For a parameterized $n$-qubit state $|\\psi(\\theta)\\rangle = U(\\theta)|0\\rangle^{\\otimes n}$, expectation values of a Hermitian observable $H = \\sum_k c_k P_k$ are estimated from computational-basis shots:`,
      '',
      `$$\\langle H \\rangle_{\\theta} = \\sum_k c_k \\langle \\psi(\\theta) | P_k | \\psi(\\theta) \\rangle$$`,
      '',
      `Under finite sampling ($S$ shots per Pauli group) and hardware noise rate $\\epsilon$, estimator variance scales as $\\mathcal{O}(\\sum_k |c_k|^2 / S)$ while circuit fidelity decays with two-qubit gate depth $D$.`,
      '',
      `### Reference Implementation`,
      '',
      '```python',
      `# ${lessonTitle} — ${title}`,
      'import numpy as np',
      '',
      'def estimate_expectation(counts: dict[str, int], weights: dict[str, float]) -> float:',
      '    total_shots = sum(counts.values())',
      '    return sum(weights.get(bitstr, 0.0) * (n / total_shots) for bitstr, n in counts.items())',
      '',
      "sample_counts = {'00': 482, '11': 498, '01': 11, '10': 9}",
      "zz_weights = {'00': 1.0, '11': 1.0, '01': -1.0, '10': -1.0}",
      'print("ZZ expectation:", round(estimate_expectation(sample_counts, zz_weights), 4))',
      '```',
      '',
      '### Key Takeaways',
      '',
      `- **Problem structure**: Express ${lessonTitle.toLowerCase()} in terms of native gates, measurement bases, and error budgets.`,
      `- **Data linkage**: Inspect the companion dataset (\`${dsSlug}\`) and baseline notebook (\`${nbSlug}\`) to verify empirical scaling.`,
      `- **Evaluation**: Compare your results against the held-out split in \`${bmSlug}\`.`,
      '',
      '### Exercise',
      '',
      `1. Open the linked resource below and run the baseline script with at least two circuit depth or noise settings.`,
      `2. Record how the target metric shifts as depth increases, and note any readout-error bias.`,
      `3. Mark this lesson complete once your local run matches the reference expectation within statistical shot noise.`,
    ].join('\n')
    const ds = lessonIndex === 0 ? datasetId[lessonDataset[index]!] ?? null : null
    const bm = lessonIndex === lessonTitles.length - 1 ? benchmarkId[lessonBenchmark[index]!] ?? null : null
    const nb = lessonIndex === 0 ? notebookId[lessonNotebook[index]!] ?? null : null
    const existingLesson = one<{ id: number }>('SELECT id FROM course_lessons WHERE course_id = ? AND slug = ?', id, lessonSlug)
    let lessonId = existingLesson?.id
    if (!lessonId) {
      lessonId = one<{ id: number }>(
        'INSERT INTO course_lessons (course_id, slug, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, video_provider, video_id, duration_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
        id,
        lessonSlug,
        lessonTitle,
        content,
        lessonIndex + 1,
        ds,
        bm,
        nb,
        videoProvider,
        videoId,
        durationMinutes,
        created,
        created
      )!.id
    } else {
      run(
        'UPDATE course_lessons SET title = ?, content_md = ?, sort_order = ?, dataset_id = ?, benchmark_id = ?, notebook_id = ?, video_provider = ?, video_id = ?, duration_minutes = ?, updated_at = ? WHERE id = ?',
        lessonTitle,
        content,
        lessonIndex + 1,
        ds,
        bm,
        nb,
        videoProvider,
        videoId,
        durationMinutes,
        created,
        lessonId
      )
    }

    if (lessonIndex < 2) {
      const quizSeeds: Array<{
        sortOrder: number
        promptMd: string
        kind: 'single' | 'multi'
        options: string[]
        correctIndices: number[]
        explanationMd: string
      }> =
        lessonIndex === 0
          ? [
              {
                sortOrder: 1,
                promptMd: `In **${lessonTitle}**, given a normalized qubit state $|\\psi\\rangle = \\alpha|0\\rangle + \\beta|1\\rangle$, which condition must the amplitudes satisfy?`,
                kind: 'single',
                options: [
                  '$|\\alpha|^2 + |\\beta|^2 = 1$',
                  '$\\alpha + \\beta = 1$',
                  '$|\\alpha| + |\\beta| = 1$',
                  '$\\alpha\\beta = 0$',
                ],
                correctIndices: [0],
                explanationMd: 'Born rule probabilities sum to unity: $P(0) + P(1) = |\\alpha|^2 + |\\beta|^2 = 1$.',
              },
              {
                sortOrder: 2,
                promptMd: `Select **all** valid properties of a Hermitian observable $H = \\sum_k c_k P_k$ used in **${lessonTitle}**:`,
                kind: 'multi',
                options: [
                  'All eigenvalues of $H$ are real numbers',
                  'Expectation values satisfy $\\langle H \\rangle_{\\theta} = \\sum_k c_k \\langle \\psi(\\theta) | P_k | \\psi(\\theta) \\rangle$',
                  'Every Hermitian operator must be unitary ($H^\\dagger H = I$)',
                  'Shot-noise variance scales inversely with the number of shots $S$',
                ],
                correctIndices: [0, 1, 3],
                explanationMd: 'Hermitian operators have real eigenvalues and linear expectation values; they are not necessarily unitary (e.g., $Z + X$).',
              },
              {
                sortOrder: 3,
                promptMd: `In the reference estimator for **${title}**, if counts are \`{'00': 500, '11': 500}\` and $ZZ$ weights are $+1$ for \`00\`/\`11\` and $-1$ for \`01\`/\`10\`, what is $\\langle Z \\otimes Z \\rangle$?`,
                kind: 'single',
                options: ['$-1.0$', '$0.0$', '$+0.5$', '$+1.0$'],
                correctIndices: [3],
                explanationMd: 'Both observed outcomes (`00` and `11`) have even parity with weight $+1$, giving $\\langle Z \\otimes Z \\rangle = +1.0$.',
              },
            ]
          : [
              {
                sortOrder: 1,
                promptMd: `Which gate sequence maps $|00\\rangle$ to the Bell state $|\\Phi^+\\rangle = \\frac{1}{\\sqrt{2}}(|00\\rangle + |11\\rangle)$ in **${lessonTitle}**?`,
                kind: 'single',
                options: [
                  '$H$ on qubit 0, then $\\text{CNOT}_{0 \\to 1}$',
                  '$X$ on qubit 0, then $\\text{CNOT}_{0 \\to 1}$',
                  '$\\text{CNOT}_{0 \\to 1}$, then $H$ on qubit 0',
                  '$Z$ on qubit 0, then $H$ on qubit 1',
                ],
                correctIndices: [0],
                explanationMd: 'Applying $H$ creates $\\frac{1}{\\sqrt{2}}(|0\\rangle + |1\\rangle)|0\\rangle$, and $\\text{CNOT}_{0 \\to 1}$ entangles it into $|\\Phi^+\\rangle$.',
              },
              {
                sortOrder: 2,
                promptMd: `Which of the following factors **increase** estimator error in **${lessonTitle}**? (Select all that apply.)`,
                kind: 'multi',
                options: [
                  'Increasing two-qubit gate depth $D$ under hardware noise $\\epsilon$',
                  'Reducing the number of measurement shots $S$',
                  'Applying readout-error mitigation',
                  'Uncorrected qubit decoherence ($T_1, T_2$)',
                ],
                correctIndices: [0, 1, 3],
                explanationMd: 'Greater depth $D$, fewer shots $S$, and $T_1/T_2$ decoherence increase error; readout mitigation reduces measurement bias.',
              },
            ]

      for (const q of quizSeeds) {
        const existingQuiz = one<{ id: number }>(
          'SELECT id FROM lesson_quiz_questions WHERE lesson_id = ? AND sort_order = ? LIMIT 1',
          lessonId,
          q.sortOrder
        )
        if (!existingQuiz) {
          run(
            'INSERT INTO lesson_quiz_questions (lesson_id, sort_order, prompt_md, kind, options_json, correct_json, explanation_md, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            lessonId,
            q.sortOrder,
            q.promptMd,
            q.kind,
            JSON.stringify(q.options),
            JSON.stringify(q.correctIndices),
            q.explanationMd,
            created,
            created
          )
        } else {
          run(
            'UPDATE lesson_quiz_questions SET prompt_md = ?, kind = ?, options_json = ?, correct_json = ?, explanation_md = ?, updated_at = ? WHERE id = ?',
            q.promptMd,
            q.kind,
            JSON.stringify(q.options),
            JSON.stringify(q.correctIndices),
            q.explanationMd,
            created,
            existingQuiz.id
          )
        }
      }
    }
  }
}

const discussionTitles = [
  'Fidelity drops sharply beyond depth 24 — noise model threshold?',
  'Best practices for de-duplicating QFT circuits in the corpus',
  'VQE H2 energy mismatch: basis convention or qubit ordering?',
  'Sharing a compact QAOA parameter schedule for 4-regular graphs',
  'Distance-7 logical error traces need more rounds?',
  'Interferometer phase sweeps: thermal drift subtraction ideas',
  'How to normalize magnetometry shot-noise estimates?',
  'PennyLane ansatz comparison: strongly entangling wins on 8 qubits',
  'Anyone using Weighted QAOA for sparse MaxCut instances?',
  'QASM circuit gate count reduction with Toffoli decomposition',
  'Surface code decoder training split recommendations',
  'Error mitigation overhead: when does PEC beat ZNE?',
  'Feature map design for quantum kernel classification',
  'Reproducibility tips for the variational classifier cup',
  'Channel loss profiles: detector efficiency assumptions',
  'Neutral atom schedule coordinates convention',
  'Concept map dataset for course prerequisite planning',
  'Readout mitigation matrix calibration frequency',
  'Sycamore calibration anomalies — missing qubit pairs?',
  'Comparing fidelity calibration across superconducting backends',
  'OpenQASM Grover search oracle uncomputation check',
  'QAOA MaxCut partition tie-breaking conventions',
]

const datasetSlugs = datasetSeeds.map((seed) => seed.slug)
const benchmarkSlugs = benchmarkSeeds.map((seed) => seed.slug)
let threadCount = 0
for (const [index, title] of discussionTitles.entries()) {
  const isDataset = index % 2 === 0
  const targetType = isDataset ? 'dataset' : 'benchmark'
  const targetId = isDataset ? datasetId[datasetSlugs[index % datasetSlugs.length]!]! : benchmarkId[benchmarkSlugs[index % benchmarkSlugs.length]!]!
  const author = userIds[index % userIds.length]!
  const created = ago(25 - index)
  let thread = one<{ id: number }>('SELECT id FROM discussions WHERE target_type = ? AND target_id = ? AND title = ?', targetType, targetId, title)
  if (!thread) {
    const targetSlug = isDataset ? datasetSlugs[index % datasetSlugs.length]! : benchmarkSlugs[index % benchmarkSlugs.length]!
    const threadBody = [
      `While working with **${targetSlug}**, I noticed a recurring pattern around **${title}** across multiple seeds and parameterizations.`,
      '',
      `- Environment: Qiskit/PennyLane local simulation + held-out split check`,
      `- Observation: variance increases noticeably once two-qubit depth exceeds 20–24 unless readout mitigation is enabled.`,
      '',
      'Has anyone benchmarked a lightweight calibration or parameter-transfer baseline that stabilizes this regime?',
    ].join('\n')
    thread = one<{ id: number }>(
      'INSERT INTO discussions (target_type, target_id, author_id, title, body, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, \'active\', ?, ?) RETURNING id',
      targetType, targetId, author, title, threadBody, created, created
    )!
    threadCount += 1
  }
  if (thread) {
    const replyCount = 2 + (index % 3)
    const replyPool = [
      'Reproduced this on a local 8,192-shot run — applying tensored readout-matrix calibration recovered roughly 3–4% fidelity without changing circuit depth.',
      'We observed the same behavior on the validation split. Sorting coupler pairs by lowest `cz_error` before routing reduced two-qubit SWAPs by 18%.',
      'Confirmed with fixed seed `42` and `shots=4096`. Sharing the exact preprocessing script in the linked notebook so others can verify.',
    ]
    for (let r = 0; r < replyCount; r++) {
      const replyAuthor = userIds[(index + r + 3) % userIds.length]!
      const body = replyPool[r % replyPool.length]!
      const existingReply = one<{ id: number }>('SELECT id FROM discussion_replies WHERE discussion_id = ? AND author_id = ? AND body = ?', thread.id, replyAuthor, body)
      if (!existingReply) run('INSERT INTO discussion_replies (discussion_id, author_id, body, status, created_at, updated_at) VALUES (?, ?, ?, \'active\', ?, ?)', thread.id, replyAuthor, body, ago(24 - index - r), ago(24 - index - r))
    }
  }
}

for (const [index, recipient] of [reviewUser, demoUser, reviewAdmin].entries()) {
  for (let i = 0; i < 4; i++) {
    const title = `New activity in your workspace #${index + 1}-${i + 1}`
    const existing = one<{ id: number }>('SELECT id FROM notifications WHERE user_id = ? AND title = ?', recipient, title)
    if (existing) continue
    run('INSERT INTO notifications (user_id, kind, title, body, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', recipient, i % 2 === 0 ? 'benchmark_submission' : 'discussion_reply', title, 'A new mock update is available in your SiamQuantum Atlas feed.', '/home', i % 2, ago(i + 1))
  }
}

const counts = {
  researchers: userIds.length,
  datasets: db.prepare("SELECT COUNT(*) AS n FROM datasets WHERE visibility = 'public' AND moderation_status = 'approved'").get() as { n: number },
  models: db.prepare("SELECT COUNT(*) AS n FROM models WHERE visibility = 'public' AND moderation_status = 'approved'").get() as { n: number },
  benchmarks: db.prepare("SELECT COUNT(*) AS n FROM benchmarks WHERE status <> 'draft'").get() as { n: number },
  courses: db.prepare("SELECT COUNT(*) AS n FROM courses WHERE status = 'published'").get() as { n: number },
  notebooks: db.prepare("SELECT COUNT(*) AS n FROM notebooks WHERE visibility = 'public' AND moderation_status = 'approved'").get() as { n: number },
  activeDiscussions: db.prepare("SELECT COUNT(*) AS n FROM discussions WHERE status = 'active'").get() as { n: number },
  newThreads: threadCount,
}
console.log(JSON.stringify(counts, null, 2))
db.close()
