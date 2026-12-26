import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluateObservations, wilsonInterval } from '../../scripts/benchmark-metrics.mjs'

const manifest = {
  cases: [
    { id: 'p1', split: 'locked', expectedOutcome: 'brilliant-now' },
    { id: 'p2', split: 'locked', expectedOutcome: 'future-opportunity' },
    { id: 'n1', split: 'locked', expectedOutcome: 'no-brilliance' },
    { id: 'n2', split: 'locked', expectedOutcome: 'not-brilliant' },
    { id: 'ignored', split: 'tuning', expectedOutcome: 'brilliant-now' },
  ],
}
const observation = (id, predictedBrilliant, confidence, depths = [10, 15]) => ({
  id, predictedBrilliant, confidence,
  depths: depths.map((depth) => ({ depth, predictedBrilliant })),
})

test('computes confusion, precision, recall, false-positive rate, F1, and calibration', () => {
  const report = evaluateObservations(manifest, [
    observation('p1', true, .9), observation('p2', false, .4),
    observation('n1', true, .7), observation('n2', false, .1),
  ])
  assert.deepEqual(report.confusion, { truePositive: 1, trueNegative: 1, falsePositive: 1, falseNegative: 1 })
  assert.equal(report.metrics.precision, .5)
  assert.equal(report.metrics.recall, .5)
  assert.equal(report.metrics.falsePositiveRate, .5)
  assert.equal(report.metrics.f1, .5)
  assert.ok(report.metrics.brier > 0)
  assert.equal(report.sample.depthFloorSatisfied, false)
  assert.equal(report.releaseAssessment.evaluable, false)
})

test('measures prediction changes across depths', () => {
  const observations = [
    observation('p1', true, .9), observation('p2', true, .8),
    { ...observation('n1', false, .1), depths: [{ depth: 8, predictedBrilliant: true }, { depth: 15, predictedBrilliant: false }] },
    observation('n2', false, .1),
  ]
  assert.equal(evaluateObservations(manifest, observations).metrics.depthStability, .75)
})

test('accepts only depth 15 or deeper as production-grade evidence', () => {
  const observations = [
    observation('p1', true, .9, [15, 18]), observation('p2', true, .8, [15, 18]),
    observation('n1', false, .1, [15, 18]), observation('n2', false, .1, [15, 18]),
  ]
  const report = evaluateObservations(manifest, observations)
  assert.equal(report.sample.minimumDepth, 15)
  assert.equal(report.sample.depthFloorSatisfied, true)
})

test('requires exactly one observation for every locked case', () => {
  const incomplete = [observation('p1', true, .9)]
  assert.throws(() => evaluateObservations(manifest, incomplete), /Missing locked observations/)
  const complete = [observation('p1', true, .9), observation('p2', true, .9), observation('n1', false, .1), observation('n2', false, .1)]
  assert.throws(() => evaluateObservations(manifest, [...complete, complete[0]]), /Duplicate observation/)
  assert.throws(() => evaluateObservations(manifest, [...complete.slice(0, 3), observation('ignored', false, .1)]), /non-locked or unknown/)
})

test('rejects invalid confidence and missing depth evidence', () => {
  const complete = [observation('p1', true, .9), observation('p2', true, .9), observation('n1', false, .1), observation('n2', false, .1)]
  assert.throws(() => evaluateObservations(manifest, [{ ...complete[0], confidence: 1.1 }, ...complete.slice(1)]), /Invalid confidence/)
  assert.throws(() => evaluateObservations(manifest, [{ ...complete[0], depths: [{ depth: 15, predictedBrilliant: true }] }, ...complete.slice(1)]), /At least two depth/)
  assert.throws(() => evaluateObservations(manifest, [{ ...complete[0], depths: [{ depth: 15, predictedBrilliant: true }, { depth: 15, predictedBrilliant: true }] }, ...complete.slice(1)]), /Duplicate engine depths/)
  assert.throws(() => evaluateObservations(manifest, [{ ...complete[0], depths: [{ depth: 15, predictedBrilliant: true, failedMoves: 1 }, { depth: 18, predictedBrilliant: true }] }, ...complete.slice(1)]), /Incomplete move coverage/)
})

test('Wilson intervals remain bounded and expose tiny-sample uncertainty', () => {
  const interval = wilsonInterval(1, 1)
  assert.ok(interval.low > 0 && interval.low < .5)
  assert.equal(interval.high, 1)
  assert.deepEqual(wilsonInterval(0, 0), { low: null, high: null })
})

test('rejects illegal moves, mismatched verdicts, wrong candidates and stale FEN', () => {
  const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const set={cases:[{id:'one',split:'locked',expectedOutcome:'brilliant-now',expectedMove:'e2e4',fen}]}
  const sample = move=>({id:'one',predictedBrilliant:true,confidence:.6,predictedMove:move,
    depths:[15,18].map(depth=>({depth,move,predictedBrilliant:true,analyzedMoves:1,failedMoves:0}))})
  assert.equal(evaluateObservations(set,[sample('e2e4')]).confusion.truePositive,1)
  assert.throws(()=>evaluateObservations(set,[sample('a1a1')]),/Illegal move/)
  assert.throws(()=>evaluateObservations(set,[sample('d2d4')]),/Unadjudicated/)
  assert.throws(()=>evaluateObservations(set,[{...sample('e2e4'),fen:'wrong'}]),/Stale/)
  assert.throws(()=>evaluateObservations(set,[{...sample('e2e4'),predictedBrilliant:false}]),/Inconsistent/)
  const zero = sample('e2e4')
  zero.depths[1].analyzedMoves=0
  assert.throws(()=>evaluateObservations(set,[zero]),/Incomplete/)
})
