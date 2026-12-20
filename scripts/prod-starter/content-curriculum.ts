import type {
  StarterCourse,
  StarterDiscussion,
  StarterLesson,
  StarterNotebook,
  StarterQuizQuestion,
} from './types'

function q(
  sortOrder: number,
  promptMd: string,
  kind: 'single' | 'multi',
  options: string[],
  correctIndices: number[],
  explanationMd: string,
): StarterQuizQuestion {
  return { sortOrder, promptMd, kind, options, correctIndices, explanationMd }
}

function lesson(input: StarterLesson): StarterLesson {
  return input
}

function buildBellNotebook(): StarterNotebook {
  return {
    slug: 'bell-chsh-starter-notebook',
    title: 'Bell State & CHSH Verification Notebook',
    summary:
      'Load the Bell-state shot dataset, compute all four CHSH correlators and S, and compare the empirical value with the quantum bound 2*sqrt(2).',
    language: 'python',
    datasetSlug: 'bell-state-chsh-measurement-shots',
    benchmarkSlug: null,
    linkedModelSlugs: ['bell-chsh-reference-circuit-pack'],
    codeContent: String.raw`# %% [markdown]
# # Bell State & CHSH Verification Notebook
#
# This notebook uses the public Bell-state measurement-shot dataset and compares the
# empirical CHSH combination S with the Tsirelson bound 2*sqrt(2) = 2.828427...
#
# Linked reference circuit model: bell-chsh-reference-circuit-pack
# Linked dataset: bell-state-chsh-measurement-shots

# %%
import json
import math
import urllib.request

ARTIFACT_URL = "https://qatlas.creativelabth.com/api/datasets/bell-state-chsh-measurement-shots/versions/v1.0.0/download"
LOCAL_FILE = "bell-state-chsh-measurement-shots.json"


def load_shots():
    try:
        with urllib.request.urlopen(ARTIFACT_URL, timeout=20) as response:
            return json.loads(response.read().decode("utf-8"))
    except Exception:
        with open(LOCAL_FILE, "r", encoding="utf-8") as handle:
            return json.load(handle)


shots = load_shots()
print("loaded shots:", len(shots))

# %%
pairs = [("A0", "B0"), ("A0", "B1"), ("A1", "B0"), ("A1", "B1")]
correlations = {}
for setting_a, setting_b in pairs:
    rows = [
        row
        for row in shots
        if row["setting_a"] == setting_a and row["setting_b"] == setting_b
    ]
    correlations[(setting_a, setting_b)] = sum(
        row["outcome_a"] * row["outcome_b"] for row in rows
    ) / len(rows)

for pair in pairs:
    print(pair, round(correlations[pair], 6))

# %%
chsh = (
    correlations[("A0", "B0")]
    + correlations[("A0", "B1")]
    + correlations[("A1", "B0")]
    - correlations[("A1", "B1")]
)
tsirelson = 2 * math.sqrt(2)
classical_bound = 2.0
print("empirical CHSH S:", round(chsh, 6))
print("Tsirelson bound:", round(tsirelson, 6))
print("classical bound:", classical_bound)
print("exceeds classical bound:", abs(chsh) > classical_bound)
print("within statistical distance of 2*sqrt(2):", abs(abs(chsh) - tsirelson) < 0.1)
`,
  }
}

function buildGhzQftNotebook(): StarterNotebook {
  return {
    slug: 'ghz-qft-circuit-starter-notebook',
    title: 'GHZ Noise Sweep & QFT Circuit Notebook',
    summary:
      'Analyze the GHZ fidelity noise sweep against the independent bit-flip model and inspect two-qubit gate counts in the 4-qubit QFT OpenQASM 3 reference.',
    language: 'python',
    datasetSlug: 'ghz-fidelity-noise-sweep',
    benchmarkSlug: 'openqasm-circuit-depth-cnot-optimization-benchmark',
    linkedModelSlugs: ['qft-n-qubit-reference-suite'],
    codeContent: String.raw`# %% [markdown]
# # GHZ Noise Sweep & QFT Circuit Notebook
#
# This notebook checks the deterministic GHZ fidelity sweep against F = (1 - p)^(2n)
# and counts the two-qubit gates in the four-qubit QFT OpenQASM 3 reference model.
#
# Linked model: qft-n-qubit-reference-suite
# Linked benchmark: openqasm-circuit-depth-cnot-optimization-benchmark

# %%
import csv
import io
import urllib.request

DATASET_URL = "https://qatlas.creativelabth.com/api/datasets/ghz-fidelity-noise-sweep/versions/v1.0.0/download"
DATASET_LOCAL = "ghz-fidelity-noise-sweep.csv"
MODEL_URL = "https://qatlas.creativelabth.com/api/models/qft-n-qubit-reference-suite/versions/v1.0.0/download"
MODEL_LOCAL = "qft-n-qubit-reference-suite.qasm"


def load_text(url, local_path):
    try:
        with urllib.request.urlopen(url, timeout=20) as response:
            return response.read().decode("utf-8")
    except Exception:
        with open(local_path, "r", encoding="utf-8") as handle:
            return handle.read()


rows = list(csv.DictReader(io.StringIO(load_text(DATASET_URL, DATASET_LOCAL))))
print("rows:", len(rows))

# %%
max_error = 0.0
for row in rows:
    n = int(row["qubits"])
    p = float(row["noise_rate"])
    expected = (1 - p) ** (2 * n)
    observed = float(row["fidelity_estimate"])
    max_error = max(max_error, abs(observed - expected))
    if abs(observed - expected) > 1e-9:
        print("mismatch:", row["circuit_id"], observed, expected)

lowest = min(rows, key=lambda row: float(row["fidelity_estimate"]))
print("max model error:", max_error)
print("lowest fidelity:", lowest["circuit_id"], lowest["fidelity_estimate"])

# %%
qasm = load_text(MODEL_URL, MODEL_LOCAL)
gate_lines = []
for raw_line in qasm.splitlines():
    line = raw_line.strip().rstrip(";")
    if not line or line.startswith("//") or line.startswith("OPENQASM") or line.startswith("include"):
        continue
    if line.startswith(("qubit", "bit", "creg", "measure", "barrier", "reset")):
        continue
    gate_lines.append(line)

cp_gates = [line for line in gate_lines if line.startswith("cp(")]
swap_gates = [line for line in gate_lines if line.startswith("swap ")]
two_qubit_gates = cp_gates + swap_gates
print("cp gates:", len(cp_gates))
print("swap gates:", len(swap_gates))
print("two-qubit gate count:", len(two_qubit_gates))
print("matches benchmark reference 8:", len(two_qubit_gates) == 8)
`,
  }
}

function buildVqeNotebook(): StarterNotebook {
  return {
    slug: 'vqe-h2-chemical-accuracy-starter-notebook',
    title: 'VQE H2 Chemical Accuracy Notebook',
    summary:
      'Load the H2 STO-3G reference energy curve, locate the equilibrium minimum, verify chemical accuracy in milli-Hartree, and inspect the VQE ansatz metadata.',
    language: 'python',
    datasetSlug: 'vqe-h2-ground-state-energy-curve',
    benchmarkSlug: 'vqe-h2-chemical-accuracy-benchmark',
    linkedModelSlugs: ['h2-uccsd-hardware-efficient-vqe-ansatz'],
    codeContent: String.raw`# %% [markdown]
# # VQE H2 Chemical Accuracy Notebook
#
# This notebook checks the 21-point H2 STO-3G reference curve, finds the equilibrium
# minimum, and verifies that the VQE reference error stays within 1.6 mHa (chemical accuracy).
#
# Linked model: h2-uccsd-hardware-efficient-vqe-ansatz
# Linked benchmark: vqe-h2-chemical-accuracy-benchmark

# %%
import csv
import io
import json
import urllib.request

DATASET_URL = "https://qatlas.creativelabth.com/api/datasets/vqe-h2-ground-state-energy-curve/versions/v1.0.0/download"
DATASET_LOCAL = "vqe-h2-ground-state-energy-curve.csv"
MODEL_URL = "https://qatlas.creativelabth.com/api/models/h2-uccsd-hardware-efficient-vqe-ansatz/versions/v1.0.0/download"
MODEL_LOCAL = "h2-uccsd-hardware-efficient-vqe-ansatz.json"


def load_text(url, local_path):
    try:
        with urllib.request.urlopen(url, timeout=20) as response:
            return response.read().decode("utf-8")
    except Exception:
        with open(local_path, "r", encoding="utf-8") as handle:
            return handle.read()


rows = list(csv.DictReader(io.StringIO(load_text(DATASET_URL, DATASET_LOCAL))))
print("rows:", len(rows))

# %%
for row in rows:
    row["bond_distance_angstrom"] = float(row["bond_distance_angstrom"])
    row["hf_energy_hartree"] = float(row["hf_energy_hartree"])
    row["vqe_energy_hartree"] = float(row["vqe_energy_hartree"])
    row["fci_energy_hartree"] = float(row["fci_energy_hartree"])
    row["chemical_accuracy_error_mha"] = float(row["chemical_accuracy_error_mha"])

equilibrium = min(rows, key=lambda row: row["fci_energy_hartree"])
max_error = max(row["chemical_accuracy_error_mha"] for row in rows)
hf_above_fci = all(row["hf_energy_hartree"] >= row["fci_energy_hartree"] for row in rows)
vqe_above_fci = all(row["vqe_energy_hartree"] >= row["fci_energy_hartree"] for row in rows)

print("equilibrium guess (A):", equilibrium["bond_distance_angstrom"])
print("minimum FCI energy (Ha):", equilibrium["fci_energy_hartree"])
print("max VQE error (mHa):", max_error)
print("chemical accuracy <= 1.6 mHa:", max_error <= 1.6)
print("HF >= FCI everywhere:", hf_above_fci)
print("VQE >= FCI everywhere:", vqe_above_fci)

# %%
ansatz = json.loads(load_text(MODEL_URL, MODEL_LOCAL))
print("ansatz qubits:", ansatz["qubit_count"])
print("ansatz type:", ansatz["ansatz_type"])
print("layers:", len(ansatz["hardware_efficient_layers"]))
print("parameter count:", len(ansatz["parameter_names"]))
print("embedded QASM header:", ansatz["qasm"].splitlines()[0])
`,
  }
}

function buildGroverNotebook(): StarterNotebook {
  return {
    slug: 'grover-3-qubit-starter-notebook',
    title: 'Grover 3-Qubit Oracle & Diffuser Notebook',
    summary:
      'Recompute ideal Grover success probabilities for 2-5 qubits, inspect the 3-qubit marked-|101> Oracle and diffuser QASM, and verify its multi-qubit gate count.',
    language: 'python',
    datasetSlug: 'grover-oracle-circuit-benchmarks',
    benchmarkSlug: 'openqasm-circuit-depth-cnot-optimization-benchmark',
    linkedModelSlugs: ['grover-3-qubit-oracle-diffuser'],
    codeContent: String.raw`# %% [markdown]
# # Grover 3-Qubit Oracle & Diffuser Notebook
#
# This notebook recomputes ideal Grover success probabilities from the exact
# amplitude formula and inspects the OpenQASM 3 three-qubit oracle and diffuser.
#
# Linked model: grover-3-qubit-oracle-diffuser
# Linked benchmark: openqasm-circuit-depth-cnot-optimization-benchmark

# %%
import csv
import io
import math
import urllib.request

DATASET_URL = "https://qatlas.creativelabth.com/api/datasets/grover-oracle-circuit-benchmarks/versions/v1.0.0/download"
DATASET_LOCAL = "grover-oracle-circuit-benchmarks.csv"
MODEL_URL = "https://qatlas.creativelabth.com/api/models/grover-3-qubit-oracle-diffuser/versions/v1.0.0/download"
MODEL_LOCAL = "grover-3-qubit-oracle-diffuser.qasm"


def load_text(url, local_path):
    try:
        with urllib.request.urlopen(url, timeout=20) as response:
            return response.read().decode("utf-8")
    except Exception:
        with open(local_path, "r", encoding="utf-8") as handle:
            return handle.read()


rows = list(csv.DictReader(io.StringIO(load_text(DATASET_URL, DATASET_LOCAL))))
print("rows:", len(rows))
print("qubit counts:", sorted({int(row["qubits"]) for row in rows}))

# %%
for row in rows:
    n = int(row["qubits"])
    search_space = 2 ** n
    iterations = math.floor((math.pi / 4) * math.sqrt(search_space))
    angle = (2 * iterations + 1) * math.asin(1 / math.sqrt(search_space))
    expected = math.sin(angle) ** 2
    observed = float(row["ideal_success_probability"])
    if abs(expected - observed) > 1e-9:
        print("mismatch:", row["circuit_id"], observed, expected)
print("success probability formula verified")

# %%
qasm = load_text(MODEL_URL, MODEL_LOCAL)
multi_qubit_lines = []
for raw_line in qasm.splitlines():
    line = raw_line.strip().rstrip(";")
    if line.startswith(("ccx ", "cx ", "cp(", "swap ")):
        multi_qubit_lines.append(line)
print("quasm header:", qasm.splitlines()[0])
print("multi-qubit gates:", len(multi_qubit_lines))
print("ccx gates:", sum(1 for line in multi_qubit_lines if line.startswith("ccx ")))
print("expected ccx gates for 2 iterations:", 4)
`,
  }
}

export function buildNotebooks(): StarterNotebook[] {
  return [
    buildBellNotebook(),
    buildGhzQftNotebook(),
    buildVqeNotebook(),
    buildGroverNotebook(),
  ]
}

export function buildCourses(): StarterCourse[] {
  const quantumCircuits: StarterCourse = {
    slug: 'quantum-circuits-openqasm-3-foundations',
    title: 'Quantum Circuits & OpenQASM 3 Foundations',
    summary:
      'Build quantum-circuit fluency from qubits and Bell states through GHZ, QFT, and Grover search using OpenQASM 3 and reproducible starter datasets.',
    level: 'beginner',
    estimatedHours: 4.5,
    learningOutcomes: [
      'Represent single- and two-qubit states and explain entanglement measurement correlations',
      'Read and write OpenQASM 3 programs with h, x, cx, cp, swap, and ccx gates',
      'Compute CHSH correlations, GHZ fidelity under noise, and ideal Grover success probabilities',
    ],
    prerequisites: [
      'High-school algebra and basic probability',
      'No prior quantum hardware access required',
    ],
    lessons: [
      lesson({
        slug: 'bell-states-chsh-openqasm3',
        title: 'Bell States, CHSH, and OpenQASM 3',
        sortOrder: 1,
        durationMinutes: 35,
        datasetSlug: 'bell-state-chsh-measurement-shots',
        notebookSlug: 'bell-chsh-starter-notebook',
        benchmarkSlug: null,
        contentMd: String.raw`## Objectives

- Construct the Bell state |Phi+> = (|00> + |11>) / sqrt(2) with a Hadamard and a CNOT.
- Compute CHSH correlations E(A, B) from analyzer angles and shot records.
- Explain why the quantum CHSH value can reach 2*sqrt(2) while local hidden-variable models stop at 2.

## Core Concepts

A single qubit state is |psi> = alpha|0> + beta|1> with |alpha|^2 + |beta|^2 = 1. The Hadamard gate H maps |0> to (|0> + |1>)/sqrt(2), and CNOT entangles two qubits so that basis measurements are perfectly correlated in the same direction.

For a Bell state |Phi+> measured along equatorial analyzer angles theta_a and theta_b, the correlation is E(theta_a, theta_b) = cos(theta_a - theta_b). The CHSH combination uses A0 = 0, A1 = pi/2, B0 = pi/4, and B1 = -pi/4:

S = E(A0, B0) + E(A0, B1) + E(A1, B0) - E(A1, B1) = 2*sqrt(2) = 2.828427...

In OpenQASM 3 the Bell preparation plus readout looks like this:

---
OPENQASM 3.0;
include "stdgates.inc";
qubit[2] q;
bit[2] c;
h q[0];
cx q[0], q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];
---

## Worked Example

Open the linked dataset bell-state-chsh-measurement-shots and the notebook bell-chsh-starter-notebook. Group the 4096 shots by setting pair, average outcome_a * outcome_b in each group to estimate E(A, B), then form S. The reference circuit pack bell-chsh-reference-circuit-pack contains the corresponding OpenQASM 3 gates and rotation hooks.

## Exercise

1. Verify that each setting pair contributes 1024 shots.
2. Compute the four sample correlations and report S rounded to four decimals.
3. Explain whether finite-shot fluctuations are compatible with the Born-rule value 2*sqrt(2).`,
        quizQuestions: [
          q(
            1,
            'Which gate sequence prepares |Phi+> = (|00> + |11>)/sqrt(2) from |00>?',
            'single',
            [
              'H on qubit 0, then CNOT from qubit 0 to qubit 1',
              'X on qubit 0, then CNOT from qubit 0 to qubit 1',
              'CNOT from qubit 0 to qubit 1, then H on qubit 0',
              'Z on qubit 0, then H on qubit 1',
            ],
            [0],
            'H creates (|0> + |1>)|0>/sqrt(2) and CNOT entangles the qubits into (|00> + |11>)/sqrt(2).',
          ),
          q(
            2,
            'For the Bell state |Phi+>, what is the correlation E(theta_a, theta_b) = <A(theta_a) B(theta_b)>?',
            'single',
            ['sin(theta_a - theta_b)', 'cos(theta_a - theta_b)', '0 for every angle pair', '1 for every angle pair'],
            [1],
            'In the equatorial plane the two-qubit Bell correlation depends only on the angle difference and equals cos(theta_a - theta_b).',
          ),
          q(
            3,
            'Select all statements that are true for the CHSH inequality with the angles A0=0, A1=pi/2, B0=pi/4, B1=-pi/4.',
            'multi',
            [
              'The quantum prediction for S is 2*sqrt(2).',
              'Any local hidden-variable model satisfies |S| <= 2.',
              'The quantum prediction for S is bounded by 1.',
              'E(A1, B1) = cos(3*pi/4) = -1/sqrt(2) for |Phi+>.',
            ],
            [0, 1, 3],
            'The quantum maximum 2*sqrt(2) violates the local bound 2, while |S| <= 1 is not a CHSH bound; E(A1,B1)=cos(pi/2 + pi/4)=-1/sqrt(2).',
          ),
        ],
      }),
      lesson({
        slug: 'ghz-qft-circuits-openqasm3',
        title: 'GHZ States, Noise Sweeps, and the QFT Circuit',
        sortOrder: 2,
        durationMinutes: 45,
        datasetSlug: 'ghz-fidelity-noise-sweep',
        notebookSlug: 'ghz-qft-circuit-starter-notebook',
        benchmarkSlug: null,
        contentMd: String.raw`## Objectives

- Build an n-qubit GHZ state with a Hadamard and a linear chain of CNOT gates.
- Quantify how independent bit-flip noise reduces GHZ fidelity.
- Read an OpenQASM 3 quantum Fourier transform and count its two-qubit gates.

## Core Concepts

The GHZ state |GHZ_n> = (|0...0> + |1...1>)/sqrt(2) is prepared by applying H to qubit 0 and then a chain of CNOT gates from qubit 0 or from neighbor to neighbor. If each of the n qubits experiences independent bit-flip noise at p over two opportunities, the probability that no orthogonal bit-flip error occurs is (1 - p)^(2n); this is the reference fidelity model used in the GHZ sweep dataset.

The quantum Fourier transform on n qubits applies Hadamards and controlled-phase rotations cp(pi / 2^(j-i)) followed by bit-reversal swaps. For four qubits there are six controlled-phase pairs and two swaps, for eight two-qubit gates in the reference OpenQASM 3 file.

---
h q[0];
cp(pi/2) q[0], q[1];
cp(pi/4) q[0], q[2];
cp(pi/8) q[0], q[3];
...
swap q[0], q[3];
swap q[1], q[2];
---

## Worked Example

Load ghz-fidelity-noise-sweep and check that every row matches (1 - p)^(2n) for n in {3,4,5,6} and p in {0, 0.001, 0.005, 0.01, 0.02}. Then open qft-n-qubit-reference-suite and count cp and swap instructions. The linked notebook ghz-qft-circuit-starter-notebook performs both checks in Python.

## Exercise

1. Compute the lowest fidelity row in the sweep and identify its qubit count and noise rate.
2. Explain why the same p reduces fidelity faster for larger n.
3. Verify that the four-qubit QFT reference has six cp gates and two swap gates.`,
        quizQuestions: [
          q(
            1,
            'For the independent bit-flip model with two noisy opportunities per qubit, which expression gives GHZ fidelity?',
            'single',
            ['(1 - p)^n', '(1 - p)^(2n)', '(1 - 2p)^n', '1 - 2np'],
            [1],
            'Each of the 2n independent opportunities must avoid a flip, so the survival probability is (1 - p)^(2n).',
          ),
          q(
            2,
            'In the four-qubit QFT reference OpenQASM 3 circuit, how many controlled-phase cp gates and swap gates are used?',
            'single',
            ['4 cp gates and 4 swap gates', '6 cp gates and 2 swap gates', '8 cp gates and 0 swap gates', '3 cp gates and 3 swap gates'],
            [1],
            'All unordered pairs i < j among four qubits give C(4,2)=6 controlled phases; bit reversal needs 2 swaps.',
          ),
          q(
            3,
            'Which effects appear when noise rate p increases in the GHZ fidelity sweep?',
            'multi',
            [
              'The exact model fidelity (1 - p)^(2n) decreases.',
              'The fidelity decreases more strongly for larger qubit counts n.',
              'The fidelity is independent of n for fixed p.',
              'At p = 0 the model fidelity equals 1.',
            ],
            [0, 1, 3],
            'The exponent 2n makes decay stronger for more qubits, and p=0 leaves the state unchanged with fidelity 1.',
          ),
        ],
      }),
      lesson({
        slug: 'grover-search-openqasm3',
        title: 'Grover Search Oracle and Diffuser in OpenQASM 3',
        sortOrder: 3,
        durationMinutes: 40,
        datasetSlug: 'grover-oracle-circuit-benchmarks',
        notebookSlug: 'grover-3-qubit-starter-notebook',
        benchmarkSlug: 'openqasm-circuit-depth-cnot-optimization-benchmark',
        contentMd: String.raw`## Objectives

- Explain the Grover oracle phase flip and diffuser reflection.
- Compute the optimal iteration count floor((pi/4)*sqrt(N)).
- Implement a three-qubit marked-state oracle with ccx gates in OpenQASM 3.

## Core Concepts

Grover search starts with the uniform superposition |s> = H^(tensor n)|0...0>. The oracle maps the marked state |m> to -|m>, and the diffuser reflects about |s>. After k iterations the amplitude of the marked state is sin((2k + 1) * arcsin(1/sqrt(N))), so its success probability is the square of that amplitude.

For N = 2^n the standard iteration count is k = floor((pi/4)*sqrt(N)). For three qubits, N=8 and k=2. Marking |101> flips qubit 1 to turn the marked pattern into |111>, applies a controlled-controlled-Z phase via H-ccx-H around the target, and undoes the flip.

---
x q[1];
h q[2];
ccx q[0], q[1], q[2];
h q[2];
x q[1];
---

## Worked Example

Open grover-oracle-circuit-benchmarks and compare each row with the analytic formula. For three qubits, repeat oracle and diffuser for k=2 iterations. In the official model grover-3-qubit-oracle-diffuser each iteration contains two ccx gates, one for the oracle and one for the diffuser, so the two-iteration circuit has four multi-qubit gates. The notebook grover-3-qubit-starter-notebook verifies both the probability table and the QASM gate count.

## Exercise

1. Compute the success probability for n=3, k=2 and confirm it exceeds 0.94.
2. Count ccx gates in the reference three-qubit circuit and compare with the benchmark task target.
3. Explain how an optimizer could reduce two-qubit gate count while preserving the marked-state phase.`,
        quizQuestions: [
          q(
            1,
            'How many standard Grover iterations are used for a three-qubit search space N = 8?',
            'single',
            ['1', '2', '3', '4'],
            [1],
            'k = floor((pi/4)*sqrt(8)) = floor(2.221...) = 2.',
          ),
          q(
            2,
            'What does the Grover diffuser do to the state amplitudes?',
            'single',
            [
              'It reflects amplitudes about the uniform superposition |s>.',
              'It measures every qubit in the computational basis.',
              'It applies only single-qubit X gates without interference.',
              'It resets all qubits to |0>.',
            ],
            [0],
            'The diffuser performs the inversion-about-the-mean reflection that amplifies the marked-state amplitude.',
          ),
          q(
            3,
            'Select all true statements about the marked-|101> three-qubit oracle used in the reference circuit.',
            'multi',
            [
              'It maps |101> to -|101> while leaving other computational basis states unchanged.',
              'It can be implemented using X gates around an H-ccx-H phase construction.',
              'The marked state is |000> without any gates.',
              'The reference two-iteration circuit contains four ccx gates in total.',
            ],
            [0, 1, 3],
            'The X-conjugated H-ccx-H flips the phase only of |101>; each iteration uses one oracle ccx and one diffuser ccx, for four total.',
          ),
        ],
      }),
    ],
  }

  const variational: StarterCourse = {
    slug: 'variational-quantum-algorithms-vqe-qaoa',
    title: 'Variational Quantum Algorithms (VQE & QAOA)',
    summary:
      'Understand the variational principle, parameterized hardware-efficient ansatze, the H2 energy curve, chemical accuracy, and QAOA optimization loops.',
    level: 'intermediate',
    estimatedHours: 5,
    learningOutcomes: [
      'Formulate VQE as a parameterized state optimization with an expectation-value cost',
      'Interpret H2 STO-3G energy curves and the 1.6 mHa chemical-accuracy threshold',
      'Describe QAOA layers, cost-hamiltonian phases, mixer layers, and variational optimization',
    ],
    prerequisites: [
      'Quantum Circuits & OpenQASM 3 Foundations or equivalent familiarity with qubits and gates',
      'Basic linear algebra and derivatives',
    ],
    lessons: [
      lesson({
        slug: 'variational-principle-vqe-ansatz',
        title: 'Variational Principle and Hardware-Efficient Ansatze',
        sortOrder: 1,
        durationMinutes: 45,
        datasetSlug: 'vqe-h2-ground-state-energy-curve',
        notebookSlug: 'vqe-h2-chemical-accuracy-starter-notebook',
        benchmarkSlug: null,
        contentMd: String.raw`## Objectives

- State the Rayleigh-Ritz variational principle for a Hamiltonian H.
- Explain how a parameterized circuit |psi(theta)> = U(theta)|0...0> defines a VQE objective.
- Relate ansatz expressivity and depth to near-term hardware constraints.

## Core Concepts

For any normalized state |psi(theta)> and Hermitian Hamiltonian H, the expectation energy satisfies

E(theta) = <psi(theta)|H|psi(theta)> >= E_ground.

A VQE optimization adjusts classical parameters theta to reduce E(theta). Expectation values are evaluated by preparing the state on a quantum processor or simulator, rotating measurement bases for each Pauli term, and combining sampled expectation values on a classical optimizer.

A hardware-efficient ansatz uses native single-qubit rotations (for example ry and rz) interleaved with entangling cx gates. The UCCSD ansatz starts from a Hartree-Fock reference and applies parameterized excitation operators; small molecules such as H2 admit compact two-qubit reductions.

For a two-qubit ansatz a typical layer is:

---
ry(theta_0) q[0];
rz(theta_1) q[0];
ry(theta_2) q[1];
rz(theta_3) q[1];
cx q[0], q[1];
rz(theta_4) q[0];
rz(theta_5) q[1];
cx q[0], q[1];
---

## Worked Example

Inspect the linked model h2-uccsd-hardware-efficient-vqe-ansatz, which stores optimized reference parameters and an embedded OpenQASM 3 ansatz. Then open the dataset vqe-h2-ground-state-energy-curve and compare its HF, VQE, and FCI columns. Notice that HF >= FCI and VQE >= FCI at every bond distance, consistent with the variational principle.

## Exercise

1. Write the VQE objective in terms of Pauli expectation values for a two-qubit Hamiltonian.
2. Explain why adding entangling layers can lower the minimum attainable energy but may increase noise sensitivity.
3. Identify which parameters in the reference ansatz control single-qubit rotations versus entanglement structure.`,
        quizQuestions: [
          q(
            1,
            'Which inequality must hold for the expectation value E(theta) of a Hermitian Hamiltonian in a normalized trial state?',
            'single',
            ['E(theta) <= E_ground always', 'E(theta) >= E_ground', 'E(theta) = E_ground for every ansatz', 'E(theta) must equal 0'],
            [1],
            'The Rayleigh-Ritz variational principle says the expectation value of H in any normalized state is at least the ground-state energy.',
          ),
          q(
            2,
            'Which gate set is characteristic of a hardware-efficient VQE ansatz layer?',
            'single',
            [
              'Single-qubit rotations such as ry and rz interleaved with entangling cx gates',
              'Only classical data-loader gates with no parameters',
              'Only measurement operations without gates',
              'Only SWAP gates on disconnected qubits',
            ],
            [0],
            'Hardware-efficient ansatze combine native parameterized single-qubit rotations with entangling two-qubit gates.',
          ),
          q(
            3,
            'Select all correct statements about the H2 reference curve dataset.',
            'multi',
            [
              'The Hartree-Fock energy is at or above the FCI energy at every bond distance.',
              'The VQE reference energy is at or above the FCI energy at every bond distance.',
              'The chemical accuracy threshold is 1.6 milli-Hartree.',
              'The curve contains 21 bond distances from 0.40 to 2.40 angstrom.',
            ],
            [0, 1, 2, 3],
            'All four are properties of the deterministic STO-3G reference curve: variational ordering, chemical accuracy threshold 0.0016 Ha, and 21 points on the 0.40-2.40 angstrom grid.',
          ),
        ],
      }),
      lesson({
        slug: 'h2-energy-curve-chemical-accuracy',
        title: 'H2 Energy Curve and Chemical Accuracy',
        sortOrder: 2,
        durationMinutes: 40,
        datasetSlug: 'vqe-h2-ground-state-energy-curve',
        notebookSlug: 'vqe-h2-chemical-accuracy-starter-notebook',
        benchmarkSlug: 'vqe-h2-chemical-accuracy-benchmark',
        contentMd: String.raw`## Objectives

- Interpret a molecular potential-energy curve around equilibrium and dissociation.
- Convert errors between Hartree and milli-Hartree and apply the 1.6 mHa chemical-accuracy benchmark.
- Evaluate RMSE and fidelity-style metrics for the official H2 suite benchmark.

## Core Concepts

Molecular energies in quantum chemistry are commonly reported in Hartree. One Hartree is 27.211386 eV, and chemical accuracy is conventionally 1.6 milli-Hartree (0.0016 Hartree), roughly 1 kcal/mol. A useful VQE curve should reproduce the minimum near the equilibrium bond length and keep errors small across stretched geometries.

For the minimal STO-3G H2 reference the equilibrium bond length is near 0.74 angstrom with FCI energy near -1.137 Hartree, while separated atoms approach about -0.933 Hartree. Moving from equilibrium toward dissociation changes the relative importance of static correlation, making the curve a useful benchmark beyond a single point.

The RMSE over N bond distances is

RMSE = sqrt((1/N) * sum_i (E_pred_i - E_ref_i)^2).

The benchmark suite links the H2 curve dataset to two tasks: an RMSE regression task and an equilibrium fidelity task, with starter model scores from the official h2-uccsd-hardware-efficient-vqe-ansatz reference model.

## Worked Example

Run the notebook vqe-h2-chemical-accuracy-starter-notebook. It loads vqe-h2-ground-state-energy-curve, converts numeric columns, finds the minimum FCI row, checks that all VQE errors stay under 1.6 mHa, and checks the variational ordering HF >= FCI and VQE >= FCI.

## Exercise

1. Locate the bond distance with the lowest FCI energy and state the value in Hartree.
2. Compute the mean error and RMSE over the 21 points from the VQE and FCI columns.
3. Explain why comparing only the equilibrium point can hide errors at stretched bond lengths.`,
        quizQuestions: [
          q(
            1,
            'What energy error corresponds to chemical accuracy?',
            'single',
            ['0.0016 Hartree (1.6 milli-Hartree)', '0.016 Hartree (16 milli-Hartree)', '0.16 Hartree', '1.0 Hartree'],
            [0],
            'Chemical accuracy is 1 kcal/mol, conventionally taken as 1.6 mHa = 0.0016 Hartree.',
          ),
          q(
            2,
            'How are the HF, VQE, and FCI energies ordered for a ground-state calculation when all methods approximate the same Hamiltonian?',
            'single',
            ['FCI <= VQE <= HF in energy', 'HF <= FCI <= VQE in energy', 'VQE <= FCI <= HF in energy', 'All three must be exactly equal at every geometry'],
            [0],
            'FCI is the exact ground-state energy in the chosen basis; restricted HF and a variational VQE ansatz are upper bounds in energy (less negative).',
          ),
          q(
            3,
            'Select all metrics or targets used by the VQE H2 chemical-accuracy suite benchmark.',
            'multi',
            [
              'RMSE in Hartree with target <= 0.0016 Hartree',
              'Fidelity-style agreement in [0, 1] with higher better',
              'Requiring the predicted curve to include at least one negative energy',
              'Skipping stretched geometries and scoring only one point',
            ],
            [0, 1],
            'The suite defines an RMSE task in Hartree against the 1.6 mHa threshold and a fidelity task in [0,1]; full-curve coverage is required rather than single-point scoring.',
          ),
        ],
      }),
      lesson({
        slug: 'qaoa-hybrid-optimization-openqasm3',
        title: 'QAOA and Hybrid Optimization Loops',
        sortOrder: 3,
        durationMinutes: 45,
        datasetSlug: null,
        notebookSlug: 'ghz-qft-circuit-starter-notebook',
        benchmarkSlug: 'openqasm-circuit-depth-cnot-optimization-benchmark',
        contentMd: String.raw`## Objectives

- Describe the QAOA layers for combinatorial cost Hamiltonians.
- Connect variational optimization to circuit depth and two-qubit gate budget.
- Plan a reproducible hybrid loop with classical parameter updates and shot-based expectations.

## Core Concepts

The Quantum Approximate Optimization Algorithm prepares

|psi(gamma, beta)> = product_{p=1..P} exp(-i beta_p H_M) exp(-i gamma_p H_C) |+>^n,

where H_C encodes the combinatorial cost as Pauli-Z terms and H_M = sum_j X_j is the mixer. For MaxCut, each edge contributes a ZZ interaction whose phase depends on gamma. Increasing layer count P raises expressivity and also circuit depth.

The classical optimizer evaluates the expected cost from measured bitstrings, then updates gamma and beta. Noise and limited shots turn this into a stochastic optimization problem. Minimizing two-qubit gates and circuit depth is therefore part of algorithm design, not only compilation.

A simple single-layer mixer is a Hadamard or rx(2*beta) rotation on every qubit; cost layers use cx/rz structures to synthesize exp(-i gamma Z_i Z_j).

## Worked Example

Use the linked benchmark openqasm-circuit-depth-cnot-optimization-benchmark to study how two-qubit gate counts are scored in OpenQASM 3. Compare the Bell/CHSH reference, the four-qubit QFT reference, and the three-qubit Grover reference to see how different circuit families consume multi-qubit gates. The notebook ghz-qft-circuit-starter-notebook demonstrates parsing QASM gate counts with standard Python.

## Exercise

1. For a cost term Z_i Z_j, explain why a cx-rz-cx pattern implements the needed phase rotation.
2. Compare the two-qubit gate count of a Bell circuit and a four-qubit QFT reference.
3. Propose one optimization that reduces two-qubit gates in a QAOA layer without changing the target cost Hamiltonian.`,
        quizQuestions: [
          q(
            1,
            'In QAOA, what is the role of the mixer Hamiltonian H_M = sum_j X_j?',
            'single',
            [
              'It drives transitions between computational basis states between cost phases.',
              'It encodes the combinatorial objective values directly as diagonal phases.',
              'It measures all qubits in the Z basis.',
              'It removes the need for any classical optimizer.',
            ],
            [0],
            'The mixer X terms are non-diagonal and generate interference between basis states, alternating with diagonal cost phases.',
          ),
          q(
            2,
            'Which gate pattern is commonly used to synthesize a two-qubit ZZ phase rotation exp(-i gamma Z_i Z_j)?',
            'single',
            ['cx q[i], q[j]; rz(2*gamma) q[j]; cx q[i], q[j]', 'h q[i]; measure q[i];', 'swap q[i], q[j] only', 'x q[i]; x q[j];'],
            [0],
            'Conjugating an rz rotation by CNOTs transforms the local Z rotation into a ZZ interaction.',
          ),
          q(
            3,
            'Select all reasons why two-qubit gate count matters for variational circuits on near-term hardware.',
            'multi',
            [
              'Two-qubit gates are typically noisier than single-qubit gates.',
              'Reducing entangling gates can reduce circuit depth and decoherence exposure.',
              'Two-qubit gate count is the only classical cost of optimization.',
              'Lower two-qubit counts are directly tracked by the OpenQASM gate-count benchmark tasks.',
            ],
            [0, 1, 3],
            'Entangling gates dominate error and depth on many platforms and are the metric targeted by the QASM gate-count benchmark; classical optimization cost is separate.',
          ),
        ],
      }),
    ],
  }

  const errorCorrection: StarterCourse = {
    slug: 'quantum-error-correction-surface-codes-intro',
    title: 'Quantum Error Correction & Surface Codes Intro',
    summary:
      'Learn stabilizer formalism, syndrome measurement, distance-3 surface-code decoding, and logical error rate reasoning with CSS syndrome samples.',
    level: 'intermediate',
    estimatedHours: 4.5,
    learningOutcomes: [
      'Explain stabilizer generators and how Pauli errors anticommute with checks',
      'Compute X and Z syndromes for a distance-3 CSS surface-code layout',
      'Interpret decoding success, logical classes, and error-rate scaling with code distance',
    ],
    prerequisites: [
      'Basic qubit states, Pauli X/Z operators, and probability',
      'Familiarity with circuits and measurement from the OpenQASM 3 foundations course',
    ],
    lessons: [
      lesson({
        slug: 'stabilizers-syndrome-measurements',
        title: 'Stabilizers and Syndrome Measurements',
        sortOrder: 1,
        durationMinutes: 40,
        datasetSlug: 'surface-code-distance-3-syndrome-samples',
        notebookSlug: null,
        benchmarkSlug: null,
        contentMd: String.raw`## Objectives

- Define stabilizer generators and the codespace they fix.
- Determine whether a Pauli error commutes or anticommutes with a stabilizer check.
- Read a CSS syndrome bitstring and identify its check ordering.

## Core Concepts

A stabilizer group is an abelian subgroup of Pauli operators that fixes the codespace. For a CSS surface code, X-type and Z-type checks each consist of tensor products of X or Z operators. A Pauli error E is detected by a check S when E and S anticommute: their product changes sign, so measuring S yields -1 instead of +1.

An X error anticommutes with Z checks whose support contains the error qubit; a Z error anticommutes with X checks; a Y error anticommutes with both. The resulting syndrome is a classical bitstring with one bit per check. Correctable errors have unique or decoder-resolvable syndromes.

For a distance-3 rotated surface-code layout on nine data qubits, four X checks and four Z checks are measured. The sample dataset surface-code-distance-3-syndrome-samples orders X checks as X0..X3 and Z checks as Z0..Z3.

## Worked Example

Open surface-code-distance-3-syndrome-samples and inspect rows for single-qubit X, Z, and Y errors. For each row verify that x_syndrome marks the Z checks adjacent to the error qubit while z_syndrome marks the X checks adjacent to it. For a Y error both syndrome halves are non-zero.

## Exercise

1. Choose an X error on qubit 4 and determine which Z checks flip.
2. Compare the syndromes for X on qubit 0 and Z on qubit 0; explain why they occupy different syndrome halves.
3. Explain why syndrome measurement must not reveal the encoded logical state.`,
        quizQuestions: [
          q(
            1,
            'When does a Pauli error E trigger a non-trivial syndrome on a stabilizer check S?',
            'single',
            [
              'When E and S anticommute, so E S = -S E.',
              'When E and S commute and both are single-qubit operators.',
              'Only when E is the identity operator.',
              'When E is applied only to an ancilla qubit and never to data qubits.',
            ],
            [0],
            'Anticommutation flips the eigenvalue of S from +1 to -1, producing a syndrome bit.',
          ),
          q(
            2,
            'In the CSS surface-code dataset, which checks detect an X error?',
            'single',
            ['Z-type checks', 'X-type checks only', 'Neither X nor Z checks', 'Only the logical Z operator'],
            [0],
            'X errors commute with X checks and anticommute with Z checks, so only Z-check syndrome bits flip.',
          ),
          q(
            3,
            'Select all statements that hold for a single-qubit Y error in the CSS check model.',
            'multi',
            [
              'It contains both X and Z Pauli components.',
              'It can flip both X-check and Z-check syndrome bits.',
              'It commutes with every stabilizer check.',
              'It is equivalent up to phase to iXZ and acts as both bit-flip and phase-flip.',
            ],
            [0, 1, 3],
            'Y = iXZ anticommutes with both X and Z checks whose support includes the qubit, so it appears in both syndrome halves.',
          ),
        ],
      }),
      lesson({
        slug: 'distance-3-surface-code-decoding',
        title: 'Distance-3 Surface-Code Decoding',
        sortOrder: 2,
        durationMinutes: 45,
        datasetSlug: 'surface-code-distance-3-syndrome-samples',
        notebookSlug: null,
        benchmarkSlug: 'distance-3-surface-code-syndrome-decoder-benchmark',
        contentMd: String.raw`## Objectives

- Describe a distance-3 rotated surface-code check layout.
- Map syndromes to reference corrections on a lookup baseline.
- Evaluate decoder accuracy and logical correction success on sample data.

## Core Concepts

A distance-3 code can correct any weight-1 Pauli error. Its nine data qubits form a 3x3 grid with four X checks and four Z checks in the rotated layout, leaving one logical qubit. Measurements produce an eight-bit syndrome: four bits for the X checks and four for the Z checks.

A lookup decoder maps each observed syndrome to a candidate correction. If the correction has the same Pauli support as the actual error, the residual is the identity and the logical state is preserved. More generally, decoding fails logically when the residual error is equivalent to a non-trivial logical operator.

For the benchmark suite, accuracy measures whether each sample's correction or outcome label matches the reference. A reference baseline uses exact inverse corrections for the starter samples and is reported in the official starter baseline artifact.

## Worked Example

Open surface-code-distance-3-syndrome-samples and the benchmark distance-3-surface-code-syndrome-decoder-benchmark. Parse x_syndrome and z_syndrome, group rows by syndrome, and map each weight-1 syndrome to its single-qubit correction. Verify that all 27 weight-1 Pauli samples share unique syndromes where expected and that the reference correction restores a trivial residual.

## Exercise

1. Build a dictionary from syndrome pair to reference correction for all weight-1 rows.
2. Count distinct syndrome patterns among the 27 weight-1 Pauli errors.
3. Explain why two different errors can share a syndrome and how a decoder should choose between them.`,
        quizQuestions: [
          q(
            1,
            'How many syndrome bits are produced by the distance-3 rotated surface-code layout used in the starter dataset?',
            'single',
            ['4 bits total', '6 bits total', '8 bits total (4 X-check and 4 Z-check)', '9 bits total'],
            [2],
            'There are four X checks and four Z checks, so eight syndrome bits are reported in two four-bit halves.',
          ),
          q(
            2,
            'What does a successful lookup correction guarantee in the starter syndrome model?',
            'single',
            [
              'The corrected state has trivial syndrome and no residual logical Pauli error.',
              'The error is guaranteed to be any arbitrary weight-2 error, even if syndromes collide, without decoding.',
              'The physical error rate becomes exactly zero on the hardware.',
              'The encoded logical state is measured and destroyed.',
            ],
            [0],
            'Applying the inverse correction cancels the error so the residual syndrome is trivial and no logical error remains for the corrected sample.',
          ),
          q(
            3,
            'Select all valid considerations for designing a distance-3 surface-code decoder.',
            'multi',
            [
              'The decoder maps syndrome patterns to candidate Pauli corrections.',
              'Weight-1 errors should be corrected with high accuracy.',
              'Syndrome degeneracy can make different errors share a syndrome.',
              'A decoder ignores syndromes and always applies the identity.',
            ],
            [0, 1, 2],
            'Decoding is a syndrome-to-correction map; degeneracy is handled by choosing a most-likely correction rather than ignoring data.',
          ),
        ],
      }),
      lesson({
        slug: 'logical-error-rates-thresholds',
        title: 'Logical Error Rates and Thresholds',
        sortOrder: 3,
        durationMinutes: 40,
        datasetSlug: 'surface-code-distance-3-syndrome-samples',
        notebookSlug: null,
        benchmarkSlug: 'distance-3-surface-code-syndrome-decoder-benchmark',
        contentMd: String.raw`## Objectives

- Define logical error rate in terms of decoded residual errors.
- Explain code distance and why larger distance suppresses logical errors below threshold.
- Interpret starter benchmark metrics without overclaiming hardware performance.

## Core Concepts

A logical error occurs when a decoder leaves a residual Pauli operator outside the stabilizer group. For repetition or surface codes, code distance d bounds the minimum weight of an uncorrectable logical operator to d; a distance-3 code corrects all weight-1 errors and some weight-2 errors depending on geometry.

Under a physical error rate p below a code-family threshold, increasing d suppresses logical error rate roughly as p_L ~ (p/p_th)^{(d+1)/2}. Above threshold, adding qubits can make logical errors worse because more locations fail. This threshold reasoning motivates circuit-level noise models and accurate syndromes.

On the starter dataset every sample has an exact inverse reference correction, so the reported starter logical error rate is 0.0. That value characterizes the reference baseline on the specific 36 samples and is not a claim about hardware.

## Worked Example

Inspect the baselineSubmission entry in distance-3-surface-code-syndrome-decoder-benchmark and the decoding_success column in surface-code-distance-3-syndrome-samples. Compute success counts separately for the no-error row, weight-1 rows, and weight-2 rows, then discuss what would change if a decoder made a wrong correction that differed by a logical operator.

## Exercise

1. Record success counts by error weight on the starter dataset.
2. Explain what changes in the logical error rate when the physical error rate increases.
3. Describe why a distance-5 code should not necessarily be used when the physical error rate is above threshold.`,
        quizQuestions: [
          q(
            1,
            'What is code distance d in the context of quantum error correction?',
            'single',
            [
              'The minimum weight of a non-trivial logical Pauli operator.',
              'The number of classical bits stored in the decoder.',
              'The maximum number of qubits in a quantum computer.',
              'The number of shots used per syndrome measurement.',
            ],
            [0],
            'Distance is the minimum weight over non-trivial logical operators; a code of distance d can correct up to floor((d-1)/2) errors.',
          ),
          q(
            2,
            'Below the code threshold, how does the logical error rate typically scale with code distance d?',
            'single',
            [
              'It is suppressed exponentially in d.',
              'It increases linearly with d regardless of physical error rate.',
              'It stays constant for every d and every physical error rate.',
              'It always becomes exactly zero for every finite d.',
            ],
            [0],
            'Below threshold, increasing distance suppresses logical error rates exponentially in d.',
          ),
          q(
            3,
            'Which statements correctly interpret the 0.0 logical error rate of the starter baseline?',
            'multi',
            [
              'It applies to the 36 provided samples under the exact-inverse reference correction.',
              'It is a baseline on a curated sample set, not evidence of zero hardware errors.',
              'It guarantees that any arbitrary physical device has zero logical errors.',
              'The decoding_success column directly records whether each reference correction cancels the applied error.',
            ],
            [0, 1, 3],
            'The value describes the starter reference baseline on the finite dataset; it is not a hardware guarantee, and decoding_success records per-sample correction success.',
          ),
        ],
      }),
    ],
  }

  return [quantumCircuits, variational, errorCorrection]
}

export function buildDiscussions(): StarterDiscussion[] {
  return [
    {
      targetType: 'dataset',
      targetSlug: 'bell-state-chsh-measurement-shots',
      title: 'Welcome to SiamQuantum Atlas',
      body: String.raw`Welcome to SiamQuantum Atlas. The starter catalog is curated by the official SiamQuantum Atlas account and focuses on reproducible quantum fundamentals: OpenQASM 3 circuits, measurement statistics, variational algorithms, and error correction.

Start with the Bell State & CHSH Inequality Measurement Shots dataset and the Bell State & CHSH Verification Notebook. The dataset is a deterministic Born-rule simulation, clearly documented in its description, so you can reproduce the empirical correlations and compare them with the quantum bound 2*sqrt(2).

Use the Discussions area under each dataset and benchmark to ask questions, report reproducibility issues, and propose improvements. Please include the artifact version tag and SHA-256 when reporting a problem so others can verify the exact file.`,
      replies: [
        {
          body: 'A quick tip for getting started: download a dataset version from its detail page, open the linked notebook, and compare your computed result with the dataset description. Every starter artifact includes schema documentation and a short Python usage snippet.',
        },
      ],
    },
    {
      targetType: 'dataset',
      targetSlug: 'vqe-h2-ground-state-energy-curve',
      title: 'How to Publish a Dataset & Version Artifacts',
      body: String.raw`To publish a dataset on SiamQuantum Atlas, create an account, sign in, and open the Datasets page. A dataset has a title, summary, description, domain, license, and visibility. After creating the dataset record, upload an artifact file as a new version using semantic version tags such as v1.0.0.

The server computes SHA-256 checksums, inspects supported formats (CSV, TSV, JSON, JSONL, QASM, Parquet, TXT, XLSX), and records row counts and schema metadata for tabular and JSON files. Downloads verify the stored SHA-256 before streaming the artifact, so version files should be immutable once published.

Recommended workflow:
1. Document the data generation method and column schema in the dataset description.
2. Validate CSV/JSON syntax locally and keep a fixed version tag for each release.
3. Publish a new semantic version for any content change rather than replacing an existing artifact.
4. Link related benchmarks, notebooks, and lessons so users can go from data to analysis in one step.`,
      replies: [
        {
          body: 'Version tags must follow vMAJOR.MINOR.PATCH. If a download ever fails checksum verification, re-upload a corrected artifact under a new version tag and note the change in the changelog.',
        },
      ],
    },
    {
      targetType: 'benchmark',
      targetSlug: 'vqe-h2-chemical-accuracy-benchmark',
      title: 'Benchmark Submission & Evaluation Guide',
      body: String.raw`Benchmark v2 suites group one or more attached tasks and compare models across them. Each task declares its own task type, metric name, and metric direction, while the suite records model scores and a starter reference baseline so new submissions have a clear target.

For the VQE H2 Chemical Accuracy Benchmark, attach or select tasks for the H2 ground-state energy curve. The energy-curve RMSE task uses Hartree units with lower error better and a chemical-accuracy target of 0.0016 Hartree. The equilibrium fidelity task uses a [0, 1] fidelity score with higher better. Starter reference scores are provided by the official H2 VQE ansatz artifact.

When submitting a benchmark solution or reporting results, include the model or artifact version, the task slug, metric value, and any relevant configuration. Keep claims tied to the recorded metric and avoid comparing scores from different dataset versions without noting the version difference.`,
      replies: [
        {
          body: 'The starter model scores are reference baselines for reproducibility, not leaderboard claims. Record your own model scores on the attached tasks and include notes describing data version, optimizer settings, and evaluation method.',
        },
      ],
    },
  ]
}
