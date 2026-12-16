import { describe, expect, it } from 'bun:test'
import { ScorerError, scoreSubmission } from './scorer'

const csvConfig = {
  format: 'csv' as const,
  id_column: 'id',
  prediction_column: 'prediction',
  target_column: 'target',
}

function csvScore(metric: 'accuracy' | 'f1' | 'rmse' | 'fidelity', targets: string[], predictions: string[]) {
  const truth = ['id,target', ...targets.map((value, index) => `${index + 1},${value}`)].join('\n')
  const submission = [
    'id,prediction',
    ...predictions.map((value, index) => `${index + 1},${value}`),
  ].join('\n')
  return scoreSubmission({
    metric,
    config: csvConfig,
    submission: { content: submission, fileName: 'predictions.csv' },
    groundTruth: { content: truth, fileName: 'targets.csv' },
  })
}

describe('deterministic quantum scorer', () => {
  it('scores classification accuracy', () => {
    const result = scoreSubmission({
      metric: 'accuracy',
      config: csvConfig,
      submission: {
        content: 'id,prediction\n1,alpha\n2,alpha\n3,alpha\n4,beta\n',
        fileName: 'predictions.csv',
      },
      groundTruth: {
        content: 'id,target\n1,alpha\n2,beta\n3,alpha\n4,beta\n',
        fileName: 'targets.csv',
      },
    })
    expect(result.score).toBe(0.75)
    expect(result.metrics.accuracy).toBe(0.75)
    expect(result.sample_count).toBe(4)
  })

  it('scores binary F1 for positive labels', () => {
    const result = csvScore('f1', ['1', '0', '1', '0'], ['1', '0', '0', '0'])
    expect(result.score).toBe(0.666667)
    expect(result.metrics.f1).toBe(0.666667)
  })

  it('scores RMSE in ascending direction', () => {
    const result = csvScore('rmse', ['1', '2', '3'], ['1.5', '2.5', '2.5'])
    expect(result.score).toBe(0.5)
    expect(result.metrics.rmse).toBe(0.5)
  })

  it('scores bounded fidelity from numeric targets', () => {
    const result = csvScore('fidelity', ['0.8', '0.9'], ['1.0', '0.8'])
    expect(result.score).toBe(0.85)
    expect(result.metrics.mean_absolute_error).toBe(0.15)
  })

  it('scores OpenQASM gate counts deterministically', () => {
    const qasm = `OPENQASM 2.0;
include "qelib1.inc";
qreg q[2];
creg c[2];
h q[0];
cx q[0],q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];`

    const result = scoreSubmission({
      metric: 'gate_count',
      config: { format: 'qasm' },
      submission: { content: qasm, fileName: 'bell.qasm' },
    })

    expect(result.score).toBe(1)
    expect(result.metrics.qubit_count).toBe(2)
    expect(result.metrics.gate_count).toBe(2)
    expect(result.metrics.two_qubit_gate_count).toBe(1)
    expect(result.metrics.depth).toBe(2)

    const total = scoreSubmission({
      metric: 'gate_count',
      config: { format: 'qasm', gate_metric: 'total' },
      submission: { content: qasm, fileName: 'bell.qasm' },
    })
    expect(total.score).toBe(2)
  })

  it('rejects malformed submissions with readable errors', () => {
    expect(() =>
      scoreSubmission({
        metric: 'accuracy',
        config: csvConfig,
        submission: { content: 'id,prediction\n1,alpha\n', fileName: 'predictions.csv' },
        groundTruth: {
          content: 'id,target\n1,alpha\n2,beta\n',
          fileName: 'targets.csv',
        },
      })
    ).toThrow('Prediction row count (1) does not match ground truth (2).')

    expect(() =>
      scoreSubmission({
        metric: 'gate_count',
        config: { format: 'qasm' },
        submission: { content: 'not a circuit', fileName: 'circuit.qasm' },
      })
    ).toThrow(ScorerError)
  })

  it('produces identical scores across repeated runs and shuffled IDs', () => {
    const truth = 'id,target\n1,alpha\n2,beta\n3,alpha\n4,beta\n'
    const shuffled = 'id,prediction\n4,beta\n2,alpha\n1,alpha\n3,alpha\n'
    const first = scoreSubmission({
      metric: 'accuracy',
      config: csvConfig,
      submission: { content: shuffled, fileName: 'predictions.csv' },
      groundTruth: { content: truth, fileName: 'targets.csv' },
    })
    const second = scoreSubmission({
      metric: 'accuracy',
      config: csvConfig,
      submission: { content: shuffled, fileName: 'predictions.csv' },
      groundTruth: { content: truth, fileName: 'targets.csv' },
    })
    expect(first).toEqual(second)
    expect(first.score).toBe(0.75)
  })

  it('rejects duplicate ground truth IDs and mixed ID/no-ID series', () => {
    expect(() =>
      scoreSubmission({
        metric: 'accuracy',
        config: csvConfig,
        submission: { content: 'id,prediction\n1,alpha\n2,beta\n', fileName: 'predictions.csv' },
        groundTruth: { content: 'id,target\n1,alpha\n1,beta\n', fileName: 'targets.csv' },
      })
    ).toThrow('Ground truth contains duplicate id "1".')

    expect(() =>
      scoreSubmission({
        metric: 'accuracy',
        config: csvConfig,
        submission: { content: 'prediction\nalpha\nbeta\n', fileName: 'predictions.csv' },
        groundTruth: { content: 'id,target\n1,alpha\n2,beta\n', fileName: 'targets.csv' },
      })
    ).toThrow('Both ground truth and prediction must include an id column, or neither.')
  })

  it('scores JSON and JSONL submissions deterministically', () => {
    const truthJson = JSON.stringify([
      { id: 'a', target: '0' },
      { id: 'b', target: '1' },
      { id: 'c', target: '1' },
    ])
    const predJson = JSON.stringify({
      predictions: [
        { id: 'c', prediction: '1' },
        { id: 'a', prediction: '0' },
        { id: 'b', prediction: '0' },
      ],
    })
    const jsonResult = scoreSubmission({
      metric: 'f1',
      config: { format: 'json', id_column: 'id', prediction_column: 'prediction', target_column: 'target' },
      submission: { content: predJson, fileName: 'predictions.json' },
      groundTruth: { content: truthJson, fileName: 'targets.json' },
    })
    expect(jsonResult.score).toBe(0.666667)

    const truthJsonl = '{"id":"1","target":0.8}\n{"id":"2","target":0.9}\n'
    const predJsonl = '{"id":"2","prediction":0.8}\n{"id":"1","prediction":1.0}\n'
    const jsonlResult = scoreSubmission({
      metric: 'fidelity',
      config: { id_column: 'id', prediction_column: 'prediction', target_column: 'target' },
      submission: { content: predJsonl, fileName: 'predictions.jsonl' },
      groundTruth: { content: truthJsonl, fileName: 'targets.jsonl' },
    })
    expect(jsonlResult.score).toBe(0.85)
  })

  it('handles nested-paren params, block comments, and gate definitions in QASM, and rejects self-targeting CX', () => {
    const qasm = `OPENQASM 2.0;
/* block comment
   with ; semicolons */
include "qelib1.inc";
gate mybell a, b {
  h a;
  cx a, b;
}
qreg q[2];
rz(sin(pi/2)) q[0];
cx q[0], q[1];`

    const result = scoreSubmission({
      metric: 'gate_count',
      config: { format: 'qasm' },
      submission: { content: qasm, fileName: 'nested.qasm' },
    })
    expect(result.score).toBe(1)
    expect(result.metrics.gate_count).toBe(2)
    expect(result.metrics.two_qubit_gate_count).toBe(1)

    expect(() =>
      scoreSubmission({
        metric: 'gate_count',
        config: { format: 'qasm' },
        submission: {
          content: 'OPENQASM 2.0;\nqreg q[2];\ncx q[0], q[0];',
          fileName: 'self.qasm',
        },
      })
    ).toThrow('Multi-qubit gate cannot target the same qubit more than once.')

    expect(() =>
      scoreSubmission({
        metric: 'gate_count',
        config: { format: 'qasm' },
        submission: {
          content: 'not a circuit, just a qubit',
          fileName: 'prose.qasm',
        },
      })
    ).toThrow(ScorerError)
  })

  it('scores TSV submissions and macro/positive_label F1 deterministically', () => {
    const tsvTruth = 'id\ttarget\n1\tcat\n2\tdog\n3\tbird\n4\tcat\n'
    const tsvPred = 'id\tprediction\n1\tcat\n2\tdog\n3\tcat\n4\tcat\n'
    const macro = scoreSubmission({
      metric: 'f1',
      config: { format: 'tsv' },
      submission: { content: tsvPred, fileName: 'preds.tsv' },
      groundTruth: { content: tsvTruth, fileName: 'truth.tsv' },
    })
    expect(macro.sample_count).toBe(4)
    expect(macro.score).toBeGreaterThan(0.5)
    expect(macro.score).toBeLessThan(1)

    const targeted = scoreSubmission({
      metric: 'f1',
      config: { format: 'tsv', positive_label: 'cat' },
      submission: { content: tsvPred, fileName: 'preds.tsv' },
      groundTruth: { content: tsvTruth, fileName: 'truth.tsv' },
    })
    // TP=2 (ids 1,4), FP=1 (id 3), FN=0 -> F1 = 4/5 = 0.8
    expect(targeted.score).toBe(0.8)
  })

  it('locks #10 fidelity [0, 1] range contract and rejects non-numeric regression values', () => {
    for (const badPred of ['-0.01', '1.01', 'NaN']) {
      expect(() =>
        scoreSubmission({
          metric: 'fidelity',
          config: { format: 'csv' },
          submission: { content: `id,prediction\n1,${badPred}\n`, fileName: 'pred.csv' },
          groundTruth: { content: 'id,target\n1,0.9\n', fileName: 'truth.csv' },
        })
      ).toThrow(ScorerError)
    }

    expect(() =>
      scoreSubmission({
        metric: 'fidelity',
        config: { format: 'csv' },
        submission: { content: 'id,prediction\n1,0.9\n', fileName: 'pred.csv' },
        groundTruth: { content: 'id,target\n1,1.5\n', fileName: 'truth.csv' },
      })
    ).toThrow(ScorerError)

    expect(() =>
      scoreSubmission({
        metric: 'rmse',
        config: { format: 'csv' },
        submission: { content: 'id,prediction\n1,abc\n', fileName: 'pred.csv' },
        groundTruth: { content: 'id,target\n1,0.5\n', fileName: 'truth.csv' },
      })
    ).toThrow(ScorerError)
  })
})
