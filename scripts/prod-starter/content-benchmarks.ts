import type { StarterBenchmark } from './types'

export function buildBenchmarks(): StarterBenchmark[] {
  return [
    {
      slug: 'vqe-h2-chemical-accuracy-benchmark',
      title: 'VQE H2 Chemical Accuracy Benchmark',
      subtitle:
        'Benchmark variational quantum eigensolver predictions for the H2 dissociation curve and equilibrium ground-state fidelity.',
      description:
        'A suite benchmark for variational quantum eigensolver (VQE) methods on molecular hydrogen. It pairs ground-state potential-energy-curve regression with equilibrium-state fidelity so submissions are judged on both absolute energy accuracy and state overlap across bond distances.',
      descriptionSections: [
        {
          id: 'overview',
          title: 'Overview',
          body:
            'The benchmark evaluates how accurately a VQE ansatz and optimizer reproduce the H2 ground-state potential-energy curve from the starter dataset. The reference problem uses a hardware-efficient UCCSD-style ansatz evaluated across bond distances, with equilibrium near 0.735 angstrom. Chemical accuracy is 0.0016 Hartree (approximately 1 kcal/mol), the standard threshold for distinguishing meaningful quantum-chemistry predictions.',
        },
        {
          id: 'tasks-and-metrics',
          title: 'Tasks & Metrics',
          body:
            '1. `vqe-h2-energy-curve-rmse` (`regression`, `rmse`, ascending): predict the ground-state energy at each bond distance. The primary metric is root-mean-square error in Hartree; lower is better and the target is RMSE <= 0.0016 Hartree.\n2. `vqe-h2-equilibrium-fidelity` (`regression`, `fidelity`, descending): report normalized state fidelity between the prepared VQE state and the ground state, both around equilibrium and over the full curve. The primary metric is fidelity; higher is better.',
        },
        {
          id: 'evaluation-protocol',
          title: 'Evaluation Protocol',
          body:
            'Predictions are aligned to the dataset bond distances by the evaluation harness. RMSE is computed in Hartree over all curve points without dropping outliers. Fidelity is combined from the equilibrium point and the full-curve agreement and reported on a 0 to 1 scale. Submissions must cover every requested bond distance; missing or non-numeric predictions are rejected rather than silently imputed.',
        },
        {
          id: 'starter-reference-baseline',
          title: 'Starter Reference Baseline',
          body:
            'The reference model `h2-uccsd-hardware-efficient-vqe-ansatz` provides a reproducible baseline for both tasks. Its reference curve achieves approximately 0.0009 Hartree RMSE and 0.998 fidelity. These values describe the starter reference implementation and are intended to seed comparisons, not to claim leaderboard state of the art.',
        },
        {
          id: 'submission-format',
          title: 'Submission Format',
          body:
            'Submit a UTF-8 CSV file with the header `bond_distance_angstrom,prediction`. Each row gives one bond distance in angstrom and the corresponding predicted ground-state energy in Hartree for the RMSE task, or the corresponding normalized state fidelity for the fidelity task. Use decimal numbers with sufficient precision and include exactly one prediction per dataset bond distance.',
        },
      ],
      citationText:
        "Peruzzo et al., Nat. Commun. 5, 4213 (2014); O'Malley et al., Phys. Rev. X 6, 031007 (2016); Kandala et al., Nature 549, 242 (2017).",
      provenanceSources: [
        {
          label: 'Peruzzo et al. 2014, Nature Communications 5, 4213',
          url: 'https://doi.org/10.1038/ncomms5213',
        },
        {
          label: "O'Malley et al. 2016, Physical Review X 6, 031007",
          url: 'https://doi.org/10.1103/PhysRevX.6.031007',
        },
        {
          label: 'Kandala et al. 2017, Nature 549, 242',
          url: 'https://doi.org/10.1038/nature23879',
        },
      ],
      provenanceCitations: [
        {
          label: 'Peruzzo et al., A variational eigenvalue solver on a photonic quantum processor (2014)',
          url: 'https://doi.org/10.1038/ncomms5213',
        },
        {
          label: "O'Malley et al., Scalable Quantum Simulation of Molecular Energies (2016)",
          url: 'https://doi.org/10.1103/PhysRevX.6.031007',
        },
        {
          label: 'Kandala et al., Hardware-efficient variational quantum eigensolver for small molecules and quantum magnets (2017)',
          url: 'https://doi.org/10.1038/nature23879',
        },
      ],
      tasks: [
        {
          slug: 'vqe-h2-energy-curve-rmse',
          title: 'H2 Ground-State Energy Curve RMSE',
          description:
            'Predict the H2 ground-state energy at each bond distance in `vqe-h2-ground-state-energy-curve`. Evaluate root-mean-square error in Hartree against the reference curve, targeting RMSE <= 0.0016 Hartree (chemical accuracy). Submit a CSV with columns `bond_distance_angstrom,prediction`.',
          taskType: 'regression',
          metricName: 'rmse',
          metricDirection: 'asc',
          datasetSlug: 'vqe-h2-ground-state-energy-curve',
        },
        {
          slug: 'vqe-h2-equilibrium-fidelity',
          title: 'H2 Equilibrium Ground-State Fidelity',
          description:
            'Predict normalized agreement with the H2 ground state around equilibrium and across the full dissociation curve in `vqe-h2-ground-state-energy-curve`. The fidelity metric increases with better overlap between the prepared VQE state and the reference ground state. Submit a CSV with columns `bond_distance_angstrom,prediction`.',
          taskType: 'regression',
          metricName: 'fidelity',
          metricDirection: 'desc',
          datasetSlug: 'vqe-h2-ground-state-energy-curve',
        },
      ],
      modelScores: [
        {
          taskSlug: 'vqe-h2-energy-curve-rmse',
          modelSlug: 'h2-uccsd-hardware-efficient-vqe-ansatz',
          score: 0.0009,
          notes:
            'Starter reference baseline evaluated on the full H2 ground-state energy curve. RMSE is approximately 0.0009 Hartree and is below the 0.0016 Hartree chemical-accuracy target; this is a reference implementation baseline, not a leaderboard claim.',
        },
        {
          taskSlug: 'vqe-h2-equilibrium-fidelity',
          modelSlug: 'h2-uccsd-hardware-efficient-vqe-ansatz',
          score: 0.998,
          notes:
            'Starter reference baseline combining equilibrium agreement with full-curve ground-state overlap. The reported fidelity is approximately 0.998 on a 0 to 1 scale from the reference VQE ansatz.',
        },
      ],
    },
    {
      slug: 'openqasm-circuit-depth-cnot-optimization-benchmark',
      title: 'OpenQASM 3 Circuit Depth & CNOT Optimization Benchmark',
      subtitle:
        'Optimize OpenQASM 3 reference circuits for two-qubit gate count across Bell/CHSH, QFT, and Grover workloads.',
      description:
        'A QASM optimization suite that scores OpenQASM 3 implementations of canonical quantum circuits by two-qubit gate count. Lower gate counts reduce near-term hardware cost and are compared against deterministic reference baselines for Bell/CHSH preparation, four-qubit QFT, and three-qubit Grover search.',
      descriptionSections: [
        {
          id: 'overview',
          title: 'Overview',
          body:
            'The suite contains three optimization tasks built from canonical circuit families: Bell-state and CHSH preparation, the four-qubit quantum Fourier transform, and two-iteration three-qubit Grover search. OpenQASM 3 is the submission language, and the primary objective is minimizing two-qubit (or multi-qubit) gate usage while preserving the reference circuit semantics.',
        },
        {
          id: 'tasks-and-metrics',
          title: 'Tasks & Metrics',
          body:
            '1. `bell-chsh-reference-two-qubit-gate-count` (`qasm`, `gate_count`, ascending): target two-qubit gate count of 1 or fewer, matching a single `cx` gate in the reference Bell/CHSH pack.\n2. `qft-four-qubit-two-qubit-gate-count` (`qasm`, `gate_count`, ascending): target two-qubit gate count of 8 or fewer, matching six controlled-phase gates and two swaps in the reference QFT circuit.\n3. `grover-three-qubit-two-qubit-gate-count` (`qasm`, `gate_count`, ascending): target two-qubit gate count of 4 or fewer, matching two `ccx` gates per iteration across two iterations.',
        },
        {
          id: 'evaluation-protocol',
          title: 'Evaluation Protocol',
          body:
            'The repository QASM scorer parses the submitted `.qasm` file, validates qubit declarations and gate operands, and counts each gate operation. The default `gate_metric` is `two_qubit`, so gates acting on two or more unique qubits are scored, including `cx`, `cp`, `swap`, and `ccx`; total gate count and circuit depth are also reported as secondary diagnostics. Lower scores are better. Malformed QASM, duplicate operands on one gate, or empty circuits are rejected.',
        },
        {
          id: 'starter-reference-baseline',
          title: 'Starter Reference Baseline',
          body:
            'Each task links to a starter reference model with a deterministic reference QASM circuit: `bell-chsh-reference-circuit-pack` scores 1 two-qubit gate, `qft-n-qubit-reference-suite` scores 8 two-qubit gates, and `grover-3-qubit-oracle-diffuser` scores 4 multi-qubit gates. The QASM scorer treats multi-qubit gates with two or more unique qubits as part of the default two-qubit gate metric, so the Grover `ccx` operations are included in its reference count.',
        },
        {
          id: 'submission-format',
          title: 'Submission Format',
          body:
            'Submit a single UTF-8 `.qasm` file containing an OpenQASM 3 program. Include qubit declarations and the circuit operations to be scored. Use standard QASM gate syntax with explicit operands, avoid opaque or unparsed control-flow blocks, and keep the circuit semantically equivalent to the task reference while reducing two-qubit gate usage.',
        },
      ],
      citationText:
        'Cross et al., OpenQASM 3, ACM Trans. Quantum Comput. 3(3), 2022 (arXiv:2104.14722); Grover, STOC 1996 (DOI 10.1145/237814.237866).',
      provenanceSources: [
        {
          label: 'Cross et al., OpenQASM 3: A broader and deeper quantum assembly language (arXiv:2104.14722)',
          url: 'https://arxiv.org/abs/2104.14722',
        },
        {
          label: 'Grover, A fast quantum mechanical algorithm for database search (STOC 1996)',
          url: 'https://doi.org/10.1145/237814.237866',
        },
      ],
      provenanceCitations: [
        {
          label: 'Cross et al., OpenQASM 3, ACM Transactions on Quantum Computing 3(3), 2022',
          url: 'https://arxiv.org/abs/2104.14722',
        },
        {
          label: 'Grover, A fast quantum mechanical algorithm for database search, STOC 1996',
          url: 'https://doi.org/10.1145/237814.237866',
        },
      ],
      tasks: [
        {
          slug: 'bell-chsh-reference-two-qubit-gate-count',
          title: 'Bell & CHSH Reference Pack Two-Qubit Gate Count',
          description:
            'Submit an OpenQASM 3 circuit for the Bell-state and CHSH reference pack in `bell-state-chsh-measurement-shots`. Minimize the two-qubit gate count, targeting 1 or fewer two-qubit gates as in the single-`cx` reference circuit. The default `gate_count` metric counts multi-qubit gates with two or more unique qubits and lower is better.',
          taskType: 'qasm',
          metricName: 'gate_count',
          metricDirection: 'asc',
          datasetSlug: 'bell-state-chsh-measurement-shots',
        },
        {
          slug: 'qft-four-qubit-two-qubit-gate-count',
          title: 'QFT 4-Qubit Reference Circuit Two-Qubit Gate Count',
          description:
            'Submit an OpenQASM 3 implementation of the four-qubit quantum Fourier transform. Minimize the two-qubit gate count, targeting 8 or fewer two-qubit gates as in the reference circuit with six controlled-phase gates and two swaps. The default `gate_count` metric counts multi-qubit gates with two or more unique qubits and lower is better.',
          taskType: 'qasm',
          metricName: 'gate_count',
          metricDirection: 'asc',
          datasetSlug: null,
        },
        {
          slug: 'grover-three-qubit-two-qubit-gate-count',
          title: 'Grover 3-Qubit Oracle & Diffuser Two-Qubit Gate Count',
          description:
            'Submit an OpenQASM 3 circuit for three-qubit Grover search with the oracle and diffuser repeated for two iterations, using `grover-oracle-circuit-benchmarks` as the reference context. Minimize the two-qubit gate count, targeting 4 or fewer multi-qubit gates as in the reference (two `ccx` gates per iteration for two iterations). The default `gate_count` metric counts multi-qubit gates with two or more unique qubits and lower is better.',
          taskType: 'qasm',
          metricName: 'gate_count',
          metricDirection: 'asc',
          datasetSlug: 'grover-oracle-circuit-benchmarks',
        },
      ],
      modelScores: [
        {
          taskSlug: 'bell-chsh-reference-two-qubit-gate-count',
          modelSlug: 'bell-chsh-reference-circuit-pack',
          score: 1,
          notes:
            'Reference QASM contains exactly one `cx` gate. With the repository scorer default `gate_metric` of `two_qubit`, the reference baseline scores 1.',
        },
        {
          taskSlug: 'qft-four-qubit-two-qubit-gate-count',
          modelSlug: 'qft-n-qubit-reference-suite',
          score: 8,
          notes:
            'Reference four-qubit QFT QASM contains six controlled-phase (`cp`) gates and two `swap` gates. Each is counted as a multi-qubit gate by the default two-qubit `gate_count` metric, for a reference score of 8.',
        },
        {
          taskSlug: 'grover-three-qubit-two-qubit-gate-count',
          modelSlug: 'grover-3-qubit-oracle-diffuser',
          score: 4,
          notes:
            'Reference Grover QASM applies two `ccx` gates per iteration across two iterations. The repository QASM scorer counts gates with two or more unique qubits under the default `two_qubit` metric, giving 4 multi-qubit gates.',
        },
      ],
    },
    {
      slug: 'distance-3-surface-code-syndrome-decoder-benchmark',
      title: 'Distance-3 Surface Code Syndrome Decoder Benchmark',
      subtitle:
        'Evaluate syndrome classification and logical correction accuracy for a distance-3 surface-code decoder on starter syndrome samples.',
      description:
        'A decoder benchmark for the distance-3 surface code. Submissions classify syndrome samples into corrections or error types and are scored on accuracy, with a lookup-decoder reference baseline covering the weight-1 syndrome subset and the full sample set.',
      descriptionSections: [
        {
          id: 'overview',
          title: 'Overview',
          body:
            'The distance-3 surface code encodes one logical qubit with nine data qubits and eight syndrome measurements. This benchmark measures whether a decoder correctly maps measured syndrome patterns to corrections and preserves logical information. It is designed for reproducible decoder evaluation on the starter syndrome dataset, including exact coverage of all weight-1 syndrome cases.',
        },
        {
          id: 'tasks-and-metrics',
          title: 'Tasks & Metrics',
          body:
            '1. `distance-3-syndrome-classification-accuracy` (`classification`, `accuracy`, descending): classify each syndrome sample into its correction or error type. The primary metric is accuracy; higher is better and the target is at least 95%.\n2. `distance-3-logical-error-rate` (`classification`, `accuracy`, descending): decode every syndrome sample and classify each as a successful logical correction or a logical failure. The target is 1.0 accuracy on the weight-1 lookup subset and at least 0.95 overall, corresponding to zero logical errors on the reference lookup set.',
        },
        {
          id: 'evaluation-protocol',
          title: 'Evaluation Protocol',
          body:
            'Each submission is joined to ground-truth labels by sample identifier. Accuracy is the fraction of samples whose predicted label matches ground truth; malformed rows, missing sample identifiers, or duplicate predictions are rejected. The weight-1 subset is scored separately to verify exact lookup-decoder behavior, while the overall score includes all syndrome samples in `surface-code-distance-3-syndrome-samples`.',
        },
        {
          id: 'starter-reference-baseline',
          title: 'Starter Reference Baseline',
          body:
            'The official starter reference baseline is a weight-1 lookup decoder. On the 36-sample starter set it achieves 1.0 weight-1 accuracy, 1.0 overall accuracy, and 0.0 logical error rate. The baseline CSV is provided to seed reproducible comparisons and is a reference baseline rather than a leaderboard claim.',
        },
        {
          id: 'submission-format',
          title: 'Submission Format',
          body:
            'Submit a UTF-8 CSV file with columns `sample_id,prediction`, one row per syndrome sample in the dataset. Use the dataset sample identifier and the class label or correction identifier expected by the task. For the logical-error task, the prediction is the success/failure classification for each sample. Every sample must appear exactly once.',
        },
      ],
      citationText:
        'Fowler et al., Phys. Rev. A 86, 032324 (2012); Tomita & Svore, Phys. Rev. A 90, 062320 (2014).',
      provenanceSources: [
        {
          label: 'Fowler et al. 2012, Physical Review A 86, 032324',
          url: 'https://doi.org/10.1103/PhysRevA.86.032324',
        },
        {
          label: 'Fowler et al., Surface codes: Towards practical large-scale quantum computation (arXiv:1208.0928)',
          url: 'https://arxiv.org/abs/1208.0928',
        },
        {
          label: 'Tomita & Svore 2014, Physical Review A 90, 062320',
          url: 'https://doi.org/10.1103/PhysRevA.90.062320',
        },
        {
          label: 'Tomita & Svore, Low-distance surface codes under realistic quantum noise (arXiv:1404.3741)',
          url: 'https://arxiv.org/abs/1404.3741',
        },
      ],
      provenanceCitations: [
        {
          label: 'Fowler et al., Surface codes: Towards practical large-scale quantum computation, Phys. Rev. A 86, 032324 (2012)',
          url: 'https://doi.org/10.1103/PhysRevA.86.032324',
        },
        {
          label: 'Tomita & Svore, Low-distance surface codes under realistic quantum noise, Phys. Rev. A 90, 062320 (2014)',
          url: 'https://doi.org/10.1103/PhysRevA.90.062320',
        },
      ],
      tasks: [
        {
          slug: 'distance-3-syndrome-classification-accuracy',
          title: 'Distance-3 Syndrome Classification Accuracy',
          description:
            'Classify each syndrome decoding sample in `surface-code-distance-3-syndrome-samples` into its correction or error type and submit the predicted label per sample. Evaluation is classification accuracy, targeting at least 95% correct classifications.',
          taskType: 'classification',
          metricName: 'accuracy',
          metricDirection: 'desc',
          datasetSlug: 'surface-code-distance-3-syndrome-samples',
        },
        {
          slug: 'distance-3-logical-error-rate',
          title: 'Distance-3 Logical Error Rate Estimation',
          description:
            'Decode every syndrome sample in `surface-code-distance-3-syndrome-samples` and report whether each correction succeeds logically, scored as classification accuracy over decoder outcomes. The target is 1.0 accuracy on the weight-1 lookup subset and at least 0.95 overall, with logical error rate derived from logical failures.',
          taskType: 'classification',
          metricName: 'accuracy',
          metricDirection: 'desc',
          datasetSlug: 'surface-code-distance-3-syndrome-samples',
        },
      ],
      modelScores: [],
    },
  ]
}
