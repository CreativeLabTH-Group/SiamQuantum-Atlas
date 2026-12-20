import type { StarterDatasetArtifact, StarterModelArtifact } from './types'

interface BellShot {
  shot_id: number
  setting_a: 'A0' | 'A1'
  setting_b: 'B0' | 'B1'
  theta_a_rad: number
  theta_b_rad: number
  outcome_a: 1 | -1
  outcome_b: 1 | -1
}

interface SurfacePauliError {
  pauli: 'X' | 'Z' | 'Y'
  qubit: number
}

function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function csvEscape(value: string | number): string {
  const text = String(value)
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }
  return text
}

function csvLine(values: Array<string | number>): string {
  return values.map(csvEscape).join(',')
}

function buildBellShots(): BellShot[] {
  const rng = createRng(20260101)
  const settings: Array<{
    settingA: 'A0' | 'A1'
    settingB: 'B0' | 'B1'
    thetaA: number
    thetaB: number
  }> = [
    { settingA: 'A0', settingB: 'B0', thetaA: 0, thetaB: Math.PI / 4 },
    { settingA: 'A0', settingB: 'B1', thetaA: 0, thetaB: -Math.PI / 4 },
    { settingA: 'A1', settingB: 'B0', thetaA: Math.PI / 2, thetaB: Math.PI / 4 },
    { settingA: 'A1', settingB: 'B1', thetaA: Math.PI / 2, thetaB: -Math.PI / 4 },
  ]
  const shots: BellShot[] = []
  let shotId = 1
  for (const setting of settings) {
    const delta = setting.thetaA - setting.thetaB
    const sameProbability = (1 + Math.cos(delta)) / 2
    for (let index = 0; index < 1024; index += 1) {
      const outcomeA: 1 | -1 = rng() < 0.5 ? 1 : -1
      const outcomeB: 1 | -1 = rng() < sameProbability ? outcomeA : outcomeA === 1 ? -1 : 1
      shots.push({
        shot_id: shotId,
        setting_a: setting.settingA,
        setting_b: setting.settingB,
        theta_a_rad: setting.thetaA,
        theta_b_rad: setting.thetaB,
        outcome_a: outcomeA,
        outcome_b: outcomeB,
      })
      shotId += 1
    }
  }
  return shots
}

function buildGhzSweepCsv(): string {
  const lines: string[] = [
    'circuit_id,qubits,depth,noise_model,noise_rate,shots,fidelity_estimate,standard_error',
  ]
  const shots = 100000
  for (const qubits of [3, 4, 5, 6]) {
    for (const noiseRate of [0, 0.001, 0.005, 0.01, 0.02]) {
      const fidelity = Math.pow(1 - noiseRate, 2 * qubits)
      const standardError = Math.sqrt((fidelity * (1 - fidelity)) / shots)
      lines.push(
        csvLine([
          `ghz-q${qubits}-p${noiseRate.toFixed(3)}`,
          qubits,
          qubits,
          'independent-bit-flip',
          noiseRate.toFixed(3),
          shots,
          fidelity.toFixed(12),
          standardError.toFixed(12),
        ]),
      )
    }
  }
  return `${lines.join('\n')}\n`
}

function buildH2CurveCsv(): string {
  const lines: string[] = [
    'bond_distance_angstrom,bond_distance_bohr,hf_energy_hartree,vqe_energy_hartree,fci_energy_hartree,chemical_accuracy_error_mha',
  ]
  const equilibriumDistance = 0.741
  const dissociationLimit = -0.9332
  const wellDepth = 0.2041
  const angstromPerBohr = 0.529177210903
  for (let index = 0; index < 21; index += 1) {
    const distanceAngstrom = Number((0.4 + index * 0.1).toFixed(2))
    const distanceBohr = distanceAngstrom / angstromPerBohr
    const delta = distanceAngstrom - equilibriumDistance
    const hardness = delta >= 0 ? 2.25 : 2.0
    const exponent = hardness * delta
    const morseFactor = 2 * Math.exp(-exponent) - Math.exp(-2 * exponent)
    const fciEnergy = dissociationLimit - wellDepth * morseFactor
    const vqeErrorMHa = 0.55 + 0.85 * ((distanceAngstrom - 0.4) / 2.0)
    const vqeEnergy = fciEnergy + vqeErrorMHa / 1000
    const hfCorrelation = 0.0198 + 0.075 * (1 - Math.exp(-Math.pow(Math.max(0, delta) / 0.55, 2)))
    const hfEnergy = fciEnergy + hfCorrelation
    lines.push(
      csvLine([
        distanceAngstrom.toFixed(2),
        distanceBohr.toFixed(6),
        hfEnergy.toFixed(8),
        vqeEnergy.toFixed(8),
        fciEnergy.toFixed(8),
        vqeErrorMHa.toFixed(4),
      ]),
    )
  }
  return `${lines.join('\n')}\n`
}

function buildGroverBenchmarksCsv(): string {
  const lines: string[] = [
    'circuit_id,qubits,marked_state,search_space,iterations,ideal_success_probability,oracle_depth,total_depth',
  ]
  const suites: Array<{ qubits: number; markedStates: string[] }> = [
    { qubits: 2, markedStates: ['00', '01', '10', '11'] },
    { qubits: 3, markedStates: ['000', '011', '101', '110'] },
    { qubits: 4, markedStates: ['0000', '0011', '0101', '1010'] },
    { qubits: 5, markedStates: ['00000', '00101', '01011', '10110'] },
  ]
  for (const suite of suites) {
    const searchSpace = 2 ** suite.qubits
    const iterations = Math.floor((Math.PI / 4) * Math.sqrt(searchSpace))
    const angle = (2 * iterations + 1) * Math.asin(1 / Math.sqrt(searchSpace))
    const probability = Math.min(1, Math.max(0, Math.pow(Math.sin(angle), 2)))
    const oracleDepth = suite.qubits + 2
    const diffuserDepth = 2 * suite.qubits + 3
    const totalDepth = iterations * (oracleDepth + diffuserDepth)
    for (const markedState of suite.markedStates) {
      lines.push(
        csvLine([
          `grover-q${suite.qubits}-m${markedState}`,
          suite.qubits,
          markedState,
          searchSpace,
          iterations,
          probability.toFixed(10),
          oracleDepth,
          totalDepth,
        ]),
      )
    }
  }
  return `${lines.join('\n')}\n`
}

function parityBits(checks: number[][], qubits: number[]): string {
  return checks
    .map((check) => {
      let parity = 0
      for (const qubit of qubits) {
        if (check.includes(qubit)) {
          parity += 1
        }
      }
      return String(parity % 2)
    })
    .join('')
}

function surfaceSyndrome(errors: SurfacePauliError[]): { x: string; z: string } {
  const xErrorQubits = errors
    .filter((error) => error.pauli === 'X' || error.pauli === 'Y')
    .map((error) => error.qubit)
  const zErrorQubits = errors
    .filter((error) => error.pauli === 'Z' || error.pauli === 'Y')
    .map((error) => error.qubit)
  const xChecks = [
    [0, 1, 3, 4],
    [4, 5, 7, 8],
    [1, 2],
    [6, 7],
  ]
  const zChecks = [
    [1, 2, 4, 5],
    [3, 4, 6, 7],
    [0, 3],
    [5, 8],
  ]
  return {
    x: parityBits(xChecks, zErrorQubits),
    z: parityBits(zChecks, xErrorQubits),
  }
}

function correctionLabel(errors: SurfacePauliError[]): string {
  if (errors.length === 0) {
    return 'none'
  }
  return errors.map((error) => `${error.pauli}:${error.qubit}`).join(';')
}

function buildSurfaceCodeCsv(): string {
  const lines: string[] = [
    'sample_id,error_type,error_qubits,x_syndrome,z_syndrome,logical_class,reference_correction,decoding_success',
  ]
  const samples: Array<{ errorType: string; errors: SurfacePauliError[] }> = [
    { errorType: 'none', errors: [] },
  ]
  for (let qubit = 0; qubit < 9; qubit += 1) {
    for (const pauli of ['X', 'Z', 'Y'] as const) {
      samples.push({ errorType: pauli, errors: [{ pauli, qubit }] })
    }
  }
  const weightTwo: Array<{ errorType: string; errors: SurfacePauliError[] }> = [
    { errorType: 'XX', errors: [{ pauli: 'X', qubit: 0 }, { pauli: 'X', qubit: 1 }] },
    { errorType: 'XX', errors: [{ pauli: 'X', qubit: 0 }, { pauli: 'X', qubit: 3 }] },
    { errorType: 'ZZ', errors: [{ pauli: 'Z', qubit: 4 }, { pauli: 'Z', qubit: 5 }] },
    { errorType: 'ZZ', errors: [{ pauli: 'Z', qubit: 1 }, { pauli: 'Z', qubit: 4 }] },
    { errorType: 'XZ', errors: [{ pauli: 'X', qubit: 0 }, { pauli: 'Z', qubit: 1 }] },
    { errorType: 'ZX', errors: [{ pauli: 'Z', qubit: 3 }, { pauli: 'X', qubit: 6 }] },
    { errorType: 'YY', errors: [{ pauli: 'Y', qubit: 4 }, { pauli: 'Y', qubit: 8 }] },
    { errorType: 'XY', errors: [{ pauli: 'X', qubit: 2 }, { pauli: 'Y', qubit: 7 }] },
  ]
  samples.push(...weightTwo)
  samples.forEach((sample, index) => {
    const observed = surfaceSyndrome(sample.errors)
    const referenceErrors = sample.errors.map((error) => ({
      pauli: error.pauli,
      qubit: error.qubit,
    }))
    const reference = correctionLabel(referenceErrors)
    const referenceSyndrome = surfaceSyndrome(referenceErrors)
    const residual = surfaceSyndrome([...sample.errors, ...referenceErrors])
    const syndromeMatches =
      observed.x === referenceSyndrome.x && observed.z === referenceSyndrome.z
    const residualIsTrivial = residual.x === '0000' && residual.z === '0000'
    const decodingSuccess = syndromeMatches && residualIsTrivial ? 1 : 0
    const errorQubits =
      sample.errors.length === 0 ? 'none' : sample.errors.map((error) => error.qubit).join(';')
    lines.push(
      csvLine([
        `D3-${String(index + 1).padStart(3, '0')}`,
        sample.errorType,
        errorQubits,
        observed.x,
        observed.z,
        'I',
        reference,
        decodingSuccess,
      ]),
    )
  })
  return `${lines.join('\n')}\n`
}

export function buildDatasets(): StarterDatasetArtifact[] {
  const bellShots = buildBellShots()
  const bellContent = `[\n${bellShots.map((shot) => JSON.stringify(shot)).join(',\n')}\n]`
  const ghzContent = buildGhzSweepCsv()
  const h2Content = buildH2CurveCsv()
  const groverContent = buildGroverBenchmarksCsv()
  const surfaceContent = buildSurfaceCodeCsv()

  return [
    {
      slug: 'bell-state-chsh-measurement-shots',
      title: 'Bell State & CHSH Inequality Measurement Shots',
      summary:
        'Deterministic Born-rule simulation of 4096 Bell-state measurement shots across the four CHSH analyzer settings.',
      description: [
        '## Overview',
        '',
        'This dataset contains 4096 simulated single-shot measurement records for the two-qubit Bell state `|Phi+> = (|00> + |11>) / sqrt(2)` under the four CHSH analyzer setting pairs `(A0, B0)`, `(A0, B1)`, `(A1, B0)`, and `(A1, B1)`. Each setting contributes 1024 shots, giving 1024 x 4 = 4096 total rows. Outcomes are reported as `+1` or `-1`.',
        '',
        'The records are generated from the exact quantum Born rule, not collected from quantum hardware. No experimental claim is made; the data are intended as a reproducible teaching and benchmarking reference for Bell correlations and CHSH analysis.',
        '',
        '## Data generation / methodology',
        '',
        'The CHSH analyzer angles in the equatorial plane are `A0 = 0`, `A1 = pi/2`, `B0 = pi/4`, and `B1 = -pi/4` radians. For the Bell state `|Phi+>`, the joint outcome probability for `a, b in {+1, -1}` at analyzer angles `theta_a` and `theta_b` is `P(a, b) = (1 + a b cos(theta_a - theta_b)) / 4`.',
        '',
        'For each shot, the simulator draws `outcome_a` uniformly from `{+1, -1}` and then draws `outcome_b` equal to `outcome_a` with probability `(1 + cos(theta_a - theta_b)) / 2`, otherwise equal to `-outcome_a`. A fixed 32-bit mulberry32 pseudo-random number generator (seed `20260101`) makes the file byte-for-byte deterministic across runs and JavaScript runtimes. The correlation `E(A, B) = a b` satisfies `E = cos(theta_a - theta_b)`, and the theoretical CHSH quantity is `S = E(A0,B0) + E(A0,B1) + E(A1,B0) - E(A1,B1) = 2*sqrt(2) = 2.828427...`. Finite samples fluctuate around the Born-rule value.',
        '',
        '## Schema',
        '',
        '| Column | Type | Description |',
        '| --- | --- | --- |',
        '| `shot_id` | integer | Sequential shot identifier from `1` to `4096`. |',
        '| `setting_a` | string | Alice analyzer label, `A0` or `A1`. |',
        '| `setting_b` | string | Bob analyzer label, `B0` or `B1`. |',
        '| `theta_a_rad` | number | Alice analyzer angle in radians. |',
        '| `theta_b_rad` | number | Bob analyzer angle in radians. |',
        '| `outcome_a` | integer | Alice measurement outcome, `+1` or `-1`. |',
        '| `outcome_b` | integer | Bob measurement outcome, `+1` or `-1`. |',
        '',
        '## Usage',
        '',
        '```python',
        'import json',
        'import math',
        'with open("bell-state-chsh-measurement-shots.json") as handle:',
        '    shots = json.load(handle)',
        'pairs = [("A0", "B0"), ("A0", "B1"), ("A1", "B0"), ("A1", "B1")]',
        'corr = {}',
        'for a, b in pairs:',
        '    rows = [row for row in shots if row["setting_a"] == a and row["setting_b"] == b]',
        '    corr[(a, b)] = sum(row["outcome_a"] * row["outcome_b"] for row in rows) / len(rows)',
        'chsh = corr[("A0", "B0")] + corr[("A0", "B1")] + corr[("A1", "B0")] - corr[("A1", "B1")]',
        'print(len(shots), round(chsh, 4), round(2 * math.sqrt(2), 4))',
        '```',
      ].join('\n'),
      domain: 'quantum-circuits',
      license: 'CC-BY-4.0',
      featured: true,
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial deterministic Born-rule Bell-state CHSH shot dataset with 4096 records.',
      fileName: 'bell-state-chsh-measurement-shots.json',
      contentType: 'application/json',
      content: bellContent,
    },
    {
      slug: 'ghz-fidelity-noise-sweep',
      title: '3–6 Qubit GHZ State Fidelity & Noise Sweep',
      summary:
        'Deterministic fidelity sweep for 3 to 6 qubit GHZ states across five independent bit-flip noise rates.',
      description: [
        '## Overview',
        '',
        'This CSV provides a deterministic reference sweep of GHZ-state fidelity for `n = 3, 4, 5, 6` qubits and five bit-flip noise rates `p in {0, 0.001, 0.005, 0.01, 0.02}`. The 4 x 5 design produces 20 rows. It is a model-based reference table, not hardware characterization data.',
        '',
        '## Data generation / methodology',
        '',
        'The noise model applies independent bit-flip channels at two locations per qubit, for `2n` independent bit-flip opportunities in total. A bit flip at any of those locations maps the GHZ state to an orthogonal state, so the exact reference fidelity is `F = (1 - p)^(2n)`. The `fidelity_estimate` column stores this exact model value.',
        '',
        'The `standard_error` column reports the binomial standard error `sqrt(F * (1 - F) / shots)` for a hypothetical `100000`-shot estimate, quantifying finite-shot uncertainty around the exact reference value. The `depth` column reports the `n`-layer linear GHZ preparation schedule (one Hadamard layer plus `n - 1` entangling layers). The data are deterministic and contain no simulated sampling noise.',
        '',
        '## Schema',
        '',
        '| Column | Type | Description |',
        '| --- | --- | --- |',
        '| `circuit_id` | string | Identifier encoding qubit count and noise rate. |',
        '| `qubits` | integer | Number of logical qubits, from `3` to `6`. |',
        '| `depth` | integer | GHZ preparation depth in entangling layers. |',
        '| `noise_model` | string | Noise model label, `independent-bit-flip`. |',
        '| `noise_rate` | number | Bit-flip probability `p` per noisy location. |',
        '| `shots` | integer | Reference shot count used for the standard-error formula. |',
        '| `fidelity_estimate` | number | Exact model fidelity `(1 - p)^(2n)`. |',
        '| `standard_error` | number | Binomial standard error `sqrt(F(1 - F) / shots)`. |',
        '',
        '## Usage',
        '',
        '```python',
        'import csv',
        'with open("ghz-fidelity-noise-sweep.csv", newline="") as handle:',
        '    rows = list(csv.DictReader(handle))',
        'for row in rows:',
        '    n = int(row["qubits"])',
        '    p = float(row["noise_rate"])',
        '    expected = (1 - p) ** (2 * n)',
        '    print(row["circuit_id"], row["fidelity_estimate"], round(expected, 12))',
        '```',
      ].join('\n'),
      domain: 'noise-and-error',
      license: 'CC-BY-4.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial 20-row GHZ fidelity sweep covering 3 to 6 qubits and five noise rates.',
      fileName: 'ghz-fidelity-noise-sweep.csv',
      contentType: 'text/csv',
      content: ghzContent,
    },
    {
      slug: 'vqe-h2-ground-state-energy-curve',
      title: 'VQE H2 Molecular Ground-State Energy Curve',
      summary:
        'Deterministic 21-point H2 STO-3G reference curve comparing HF, VQE, and FCI energies from 0.40 to 2.40 angstrom.',
      description: [
        '## Overview',
        '',
        'This dataset contains a 21-point H2 ground-state energy curve from `0.40` to `2.40` angstrom in `0.10` angstrom steps. Each row reports the restricted Hartree-Fock energy, a reference VQE energy, the FCI reference energy, and the VQE error in milli-Hartree. The data are a deterministic STO-3G reference curve model, not experimental laboratory data.',
        '',
        '## Data generation / methodology',
        '',
        'Bond distances are converted from angstrom to bohr using `1 bohr = 0.529177210903 angstrom`. The FCI reference curve is a deterministic asymmetric Morse-form model anchored to the STO-3G H2 equilibrium value of approximately `-1.1373 Ha` near `0.741 angstrom` and the dissociation limit of `-0.9332 Ha`; at the final `2.40 angstrom` grid point it is about `-0.943 Ha`, slightly below the asymptotic limit as expected at finite separation.',
        '',
        'The Hartree-Fock curve lies above FCI (less negative) with a correlation offset of about `19.8 mHa` near equilibrium that grows smoothly under bond stretching, reflecting the known restricted Hartree-Fock behavior in a minimal basis. The VQE column is `FCI + error`, with a deterministic error that increases linearly from `0.55 mHa` at `0.40 angstrom` to `1.40 mHa` at `2.40 angstrom`, remaining within the `1.6 mHa` chemical-accuracy threshold everywhere. The `chemical_accuracy_error_mha` column stores `(vqe_energy - fci_energy) * 1000`.',
        '',
        '## Schema',
        '',
        '| Column | Type | Description |',
        '| --- | --- | --- |',
        '| `bond_distance_angstrom` | number | H-H bond distance in angstrom. |',
        '| `bond_distance_bohr` | number | H-H bond distance in bohr. |',
        '| `hf_energy_hartree` | number | Restricted Hartree-Fock reference energy in Hartree. |',
        '| `vqe_energy_hartree` | number | Reference VQE energy in Hartree. |',
        '| `fci_energy_hartree` | number | Deterministic FCI reference energy in Hartree. |',
        '| `chemical_accuracy_error_mha` | number | VQE minus FCI in milli-Hartree. |',
        '',
        '## Usage',
        '',
        '```python',
        'import csv',
        'with open("vqe-h2-ground-state-energy-curve.csv", newline="") as handle:',
        '    rows = list(csv.DictReader(handle))',
        'best = min(rows, key=lambda row: float(row["fci_energy_hartree"]))',
        'errors = [float(row["chemical_accuracy_error_mha"]) for row in rows]',
        'print(len(rows), best["bond_distance_angstrom"], best["fci_energy_hartree"])',
        'print("max VQE error mHa:", max(errors), "within 1.6 mHa:", max(errors) <= 1.6)',
        '```',
      ].join('\n'),
      domain: 'quantum-chemistry',
      license: 'CC-BY-4.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial deterministic 21-point H2 STO-3G reference energy curve.',
      fileName: 'vqe-h2-ground-state-energy-curve.csv',
      contentType: 'text/csv',
      content: h2Content,
    },
    {
      slug: 'grover-oracle-circuit-benchmarks',
      title: 'Grover Search Oracle Circuit Benchmarks',
      summary:
        'Deterministic Grover success-probability and depth reference table for 2 to 5 qubits and 16 marked states.',
      description: [
        '## Overview',
        '',
        'This CSV tabulates ideal Grover search success probabilities and reference circuit depth estimates for `2, 3, 4, 5` qubits. Four marked basis states are included for each qubit count, producing 16 rows. The table is an analytic reference, not a hardware benchmark.',
        '',
        '## Data generation / methodology',
        '',
        'For `n` qubits the search space is `N = 2^n` and the standard iteration count is `k = floor((pi / 4) * sqrt(N))`. The ideal success probability after `k` iterations is computed from the exact Grover amplitude formula `P_success = sin^2((2k + 1) * arcsin(1 / sqrt(N)))`. The marked state is stored as an `n`-bit binary string.',
        '',
        'Depth columns are deterministic analytic estimates. The oracle depth is `n + 2` (basis-state flips plus a multi-controlled phase decomposition), and the diffuser depth is `2n + 3` (Hadamard, flip, multi-controlled phase, flip, and Hadamard layers); `total_depth` is `k` times the sum of oracle and diffuser depths. These depths are reproducible schedule estimates rather than compiled hardware counts.',
        '',
        '## Schema',
        '',
        '| Column | Type | Description |',
        '| --- | --- | --- |',
        '| `circuit_id` | string | Identifier encoding qubit count and marked state. |',
        '| `qubits` | integer | Number of search qubits. |',
        '| `marked_state` | string | Marked computational basis state as a binary string. |',
        '| `search_space` | integer | Search-space size `2^qubits`. |',
        '| `iterations` | integer | Grover iterations `floor((pi / 4) * sqrt(N))`. |',
        '| `ideal_success_probability` | number | Exact Grover success probability from the amplitude formula. |',
        '| `oracle_depth` | integer | Reference oracle depth estimate. |',
        '| `total_depth` | integer | Total iterations multiplied by oracle plus diffuser depth. |',
        '',
        '## Usage',
        '',
        '```python',
        'import csv',
        'import math',
        'with open("grover-oracle-circuit-benchmarks.csv", newline="") as handle:',
        '    rows = list(csv.DictReader(handle))',
        'for row in rows[:4]:',
        '    n = int(row["qubits"])',
        '    k = math.floor((math.pi / 4) * math.sqrt(2 ** n))',
        '    prob = math.sin((2 * k + 1) * math.asin(1 / math.sqrt(2 ** n))) ** 2',
        '    print(row["circuit_id"], row["iterations"], row["ideal_success_probability"], round(prob, 10))',
        '```',
      ].join('\n'),
      domain: 'quantum-algorithms',
      license: 'CC-BY-4.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial 16-row Grover oracle and diffuser benchmark table for 2 to 5 qubits.',
      fileName: 'grover-oracle-circuit-benchmarks.csv',
      contentType: 'text/csv',
      content: groverContent,
    },
    {
      slug: 'surface-code-distance-3-syndrome-samples',
      title: 'Surface Code Distance-3 Syndrome Decoding Samples',
      summary:
        '36 CSS syndrome samples for a distance-3 rotated surface code covering no error, all weight-1 Paulis, and weight-2 errors.',
      description: [
        '## Overview',
        '',
        'This CSV contains 36 syndrome samples for a distance-3 rotated surface code laid out on a 3x3 grid of 9 data qubits indexed `0..8`. The rows cover no error, all 27 weight-1 `X`, `Z`, and `Y` errors, and 8 representative weight-2 errors: 1 + 27 + 8 = 36 samples. Samples are labeled sequentially from `D3-001` through `D3-036`.',
        '',
        '## Data generation / methodology',
        '',
        'The CSS check layout uses four X checks and four Z checks: `X0 = {0,1,3,4}`, `X1 = {4,5,7,8}`, `X2 = {1,2}`, `X3 = {6,7}`, `Z0 = {1,2,4,5}`, `Z1 = {3,4,6,7}`, `Z2 = {0,3}`, and `Z3 = {5,8}`. Each check satisfies CSS commutation with the opposite-type checks.',
        '',
        'Syndromes are computed from real Pauli commutation: an X error flips every Z check whose support contains the error qubit, and a Z error flips every X check whose support contains the error qubit; a Y error contributes to both. The 4-bit strings are ordered `X0..X3` for `x_syndrome` and `Z0..Z3` for `z_syndrome`. For multi-qubit entries, `error_qubits` lists qubits separated by `;`. `reference_correction` uses the exact same Pauli on the same qubit or qubits, written as `<Pauli>:<qubit>` and joined by `;`, with `none` for the no-error row. `decoding_success` is `1` when the recomputed syndrome of the reference correction matches the observed syndrome and leaves a trivial residual syndrome; the exact-inverse baseline succeeds on every row. Because the reference correction cancels the applied Pauli exactly, `logical_class` is the residual identity class `I` for every row.',
        '',
        '## Schema',
        '',
        '| Column | Type | Description |',
        '| --- | --- | --- |',
        '| `sample_id` | string | Sequential sample identifier `D3-001` onward. |',
        '| `error_type` | string | Applied Pauli pattern, `none`, `X`, `Z`, `Y`, or a weight-2 label such as `XX` or `XZ`. |',
        '| `error_qubits` | string | Data qubit indices separated by `;`, or `none` for no error. |',
        '| `x_syndrome` | string | Four-bit X-check syndrome in `X0..X3` order. |',
        '| `z_syndrome` | string | Four-bit Z-check syndrome in `Z0..Z3` order. |',
        '| `logical_class` | string | Residual logical Pauli class after reference correction. |',
        '| `reference_correction` | string | Exact inverse Pauli correction in `<Pauli>:<qubit>` form. |',
        '| `decoding_success` | integer | `1` when reference correction matches the observed syndrome and cancels the error. |',
        '',
        '## Usage',
        '',
        '```python',
        'import csv',
        'with open("surface-code-distance-3-syndrome-samples.csv", newline="") as handle:',
        '    rows = list(csv.DictReader(handle))',
        'weight_one = [row for row in rows if row["error_type"] in {"X", "Z", "Y"}]',
        'print(len(rows), len(weight_one), rows[0])',
        '```',
      ].join('\n'),
      domain: 'quantum-error-correction',
      license: 'CC-BY-4.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial 36-row distance-3 CSS surface-code syndrome sample table.',
      fileName: 'surface-code-distance-3-syndrome-samples.csv',
      contentType: 'text/csv',
      content: surfaceContent,
    },
  ]
}

export function buildModels(): StarterModelArtifact[] {
  const bellQasm = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[2] q;',
    'bit[2] c;',
    'h q[0];',
    'cx q[0], q[1];',
    'ry(0.0) q[0];',
    'rz(0.0) q[0];',
    'ry(0.7853981633974483) q[1];',
    'rz(-0.7853981633974483) q[1];',
    'measure q[0] -> c[0];',
    'measure q[1] -> c[1];',
  ].join('\n')

  const qftQasm = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[4] q;',
    'bit[4] c;',
    'h q[0];',
    'cp(1.5707963267948966) q[0], q[1];',
    'cp(0.7853981633974483) q[0], q[2];',
    'cp(0.39269908169872414) q[0], q[3];',
    'h q[1];',
    'cp(1.5707963267948966) q[1], q[2];',
    'cp(0.7853981633974483) q[1], q[3];',
    'h q[2];',
    'cp(1.5707963267948966) q[2], q[3];',
    'h q[3];',
    'swap q[0], q[3];',
    'swap q[1], q[2];',
    'measure q[0] -> c[0];',
    'measure q[1] -> c[1];',
    'measure q[2] -> c[2];',
    'measure q[3] -> c[3];',
  ].join('\n')

  const vqeQasm = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[2] q;',
    'bit[2] c;',
    'ry(0.615) q[0];',
    'rz(0.0) q[0];',
    'ry(0.615) q[1];',
    'rz(0.0) q[1];',
    'cx q[0], q[1];',
    'rz(0.7853981633974483) q[0];',
    'rz(-0.7853981633974483) q[1];',
    'cx q[0], q[1];',
    'measure q[0] -> c[0];',
    'measure q[1] -> c[1];',
  ].join('\n')

  const vqeArtifact = {
    qubit_count: 2,
    ansatz_type: 'hardware-efficient VQE ansatz with UCCSD-inspired H2 entangling structure',
    uccsd_excitations: [
      {
        name: 'h2_double_excitation',
        description:
          'Reduced two-qubit H2 double-excitation direction represented by the ry-rz-cx variational manifold.',
        parameter: 'theta_4',
      },
    ],
    parameter_names: ['theta_0', 'theta_1', 'theta_2', 'theta_3', 'theta_4', 'theta_5'],
    optimized_parameters: {
      theta_0: 0.615,
      theta_1: 0.0,
      theta_2: 0.615,
      theta_3: 0.0,
      theta_4: 0.7853981633974483,
      theta_5: -0.7853981633974483,
    },
    hardware_efficient_layers: [
      {
        layer: 1,
        single_qubit_gates: ['ry', 'rz'],
        two_qubit_gates: ['cx'],
      },
      {
        layer: 2,
        single_qubit_gates: ['rz'],
        two_qubit_gates: ['cx'],
      },
    ],
    notes:
      'Deterministic starter reference parameters for a two-qubit H2-oriented variational ansatz; values are not a claim of hardware-optimal convergence.',
    qasm: vqeQasm,
  }
  const vqeJson = `${JSON.stringify(vqeArtifact, null, 2)}\n`

  const groverQasm = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    'qubit[3] q;',
    'bit[3] c;',
    'h q[0];',
    'h q[1];',
    'h q[2];',
    'x q[1];',
    'h q[2];',
    'ccx q[0], q[1], q[2];',
    'h q[2];',
    'x q[1];',
    'h q[0];',
    'h q[1];',
    'h q[2];',
    'x q[0];',
    'x q[1];',
    'x q[2];',
    'h q[2];',
    'ccx q[0], q[1], q[2];',
    'h q[2];',
    'x q[0];',
    'x q[1];',
    'x q[2];',
    'h q[0];',
    'h q[1];',
    'h q[2];',
    'x q[1];',
    'h q[2];',
    'ccx q[0], q[1], q[2];',
    'h q[2];',
    'x q[1];',
    'h q[0];',
    'h q[1];',
    'h q[2];',
    'x q[0];',
    'x q[1];',
    'x q[2];',
    'h q[2];',
    'ccx q[0], q[1], q[2];',
    'h q[2];',
    'x q[0];',
    'x q[1];',
    'x q[2];',
    'h q[0];',
    'h q[1];',
    'h q[2];',
    'measure q[0] -> c[0];',
    'measure q[1] -> c[1];',
    'measure q[2] -> c[2];',
  ].join('\n')

  return [
    {
      slug: 'bell-chsh-reference-circuit-pack',
      title: 'Bell & CHSH Reference Circuit Pack',
      summary:
        'OpenQASM 3 Bell-state preparation with single-qubit CHSH rotation hooks and exactly one two-qubit gate.',
      framework: 'openqasm3',
      taskType: 'circuit-synthesis',
      license: 'Apache-2.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial OpenQASM 3 Bell and CHSH reference circuit with one cx gate.',
      fileName: 'bell-chsh-reference-circuit-pack.qasm',
      contentType: 'text/plain',
      content: bellQasm,
    },
    {
      slug: 'qft-n-qubit-reference-suite',
      title: 'QFT N-Qubit Reference Circuit Suite',
      summary:
        'Four-qubit OpenQASM 3 QFT reference circuit with six controlled-phase gates and two swap gates.',
      framework: 'openqasm3',
      taskType: 'circuit-synthesis',
      license: 'Apache-2.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial four-qubit OpenQASM 3 QFT reference with six cp and two swap gates.',
      fileName: 'qft-n-qubit-reference-suite.qasm',
      contentType: 'text/plain',
      content: qftQasm,
    },
    {
      slug: 'h2-uccsd-hardware-efficient-vqe-ansatz',
      title: 'H2 UCCSD / Hardware-Efficient VQE Ansatz',
      summary:
        'Two-qubit hardware-efficient VQE ansatz metadata and OpenQASM 3 circuit using ry, rz, and cx gates.',
      framework: 'openqasm3',
      taskType: 'variational-ansatz',
      license: 'Apache-2.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial H2-oriented two-qubit variational ansatz artifact with JSON metadata and QASM.',
      fileName: 'h2-uccsd-hardware-efficient-vqe-ansatz.json',
      contentType: 'application/json',
      content: vqeJson,
    },
    {
      slug: 'grover-3-qubit-oracle-diffuser',
      title: 'Grover 3-Qubit Oracle & Diffuser Circuit',
      summary:
        'Three-qubit OpenQASM 3 Grover circuit marking |101> with two iterations and four ccx gates.',
      framework: 'openqasm3',
      taskType: 'circuit-synthesis',
      license: 'Apache-2.0',
      versionTag: 'v1.0.0',
      changelog: 'v1.0.0 initial three-qubit Grover oracle and diffuser reference with two iterations.',
      fileName: 'grover-3-qubit-oracle-diffuser.qasm',
      contentType: 'text/plain',
      content: groverQasm,
    },
  ]
}
