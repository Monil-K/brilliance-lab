import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeReviewMetrics } from '../../scripts/review-metrics.mjs'

const session = {
  researchBaselineCommit: '781bde4',
  records: [
    { blindId: 'case-0001', recordId: 'case-positive', provisionalSide: 'positive', provisionalVerdict: 'candidate-positive', category: 'verified-puzzle-sacrifice', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', move: 'a1a2', source: { description: 'unit' } },
    { blindId: 'case-0002', recordId: 'case-negative', provisionalSide: 'negative', provisionalVerdict: 'candidate-negative', category: 'ordinary', fen: '8/8/8/8/8/8/8/K6k b - - 0 1', move: 'h1h2', source: { description: 'unit' } },
  ],
}

function review(id, reviewer, label, motif, overrides = {}) {
  return {
    id,
    reviewer,
    qualifiedReviewer: true,
    label,
    motif,
    stockfishVerified: true,
    stockfishDepth: 15,
    pvDemonstratesIdea: true,
    duplicateExcluded: true,
    leakageExcluded: true,
    notes: '',
    ...overrides,
  }
}

test('analyzes reviewer agreement and confusion metrics from blinded consensus', () => {
  const result = analyzeReviewMetrics(session, [
    review('case-0001', 'gm-a', 'brilliant-now', 'sacrifice'),
    review('case-0002', 'gm-a', 'not-brilliant', 'ordinary'),
  ], [
    review('case-0001', 'gm-b', 'brilliant-now', 'sacrifice'),
    review('case-0002', 'gm-b', 'not-brilliant', 'ordinary'),
  ], { revision:'unit',task:'classification',predictions:session.records.map((r,i) => ({...r,predictedBrilliant:i===0})) })

  assert.equal(result.researchBaselineCommit, '781bde4')
  assert.equal(result.promotionSummary.promoted, 2)
  assert.equal(result.confusion.tp, 1)
  assert.equal(result.confusion.tn, 1)
  assert.equal(result.confusion.fp, 0)
  assert.equal(result.confusion.fn, 0)
  assert.equal(result.confusion.precision, 1)
  assert.equal(result.confusion.recall, 1)
  assert.equal(result.confusion.f1, 1)
  assert.equal(result.reviewerAgreement.exactLabelAgreement, 100)
  assert.equal(result.reviewerAgreement.binaryAgreement, 100)
  assert.equal(result.finalMetricsReady, false)
})

test('keeps final metrics blocked when reviews are blank or incomplete', () => {
  const blank = analyzeReviewMetrics(session, [
    { id: 'case-0001', reviewer: 'reviewer-a', qualifiedReviewer: false, label: '', motif: '', stockfishVerified: false, stockfishDepth: 0, pvDemonstratesIdea: false, duplicateExcluded: false, leakageExcluded: false, notes: '' },
    { id: 'case-0002', reviewer: 'reviewer-a', qualifiedReviewer: false, label: '', motif: '', stockfishVerified: false, stockfishDepth: 0, pvDemonstratesIdea: false, duplicateExcluded: false, leakageExcluded: false, notes: '' },
  ], [
    { id: 'case-0001', reviewer: 'reviewer-b', qualifiedReviewer: false, label: '', motif: '', stockfishVerified: false, stockfishDepth: 0, pvDemonstratesIdea: false, duplicateExcluded: false, leakageExcluded: false, notes: '' },
    { id: 'case-0002', reviewer: 'reviewer-b', qualifiedReviewer: false, label: '', motif: '', stockfishVerified: false, stockfishDepth: 0, pvDemonstratesIdea: false, duplicateExcluded: false, leakageExcluded: false, notes: '' },
  ])

  assert.equal(blank.finalMetricsReady, false)
  assert.equal(blank.promotionSummary.promoted, 0)
  assert.equal(blank.promotionSummary.incomplete, 2)
  assert.equal(blank.confusion.eligibleCases, 0)
  assert.equal(blank.reviewerAgreement.usableLabelPairs, 0)
})

test('never substitutes selection labels for measured predictions', () => {
  const a = [review('case-0001','a','brilliant-now','sacrifice')]
  const b = [review('case-0001','b','brilliant-now','sacrifice')]
  assert.equal(analyzeReviewMetrics(session,a,b).confusion.eligibleCases,0)
  const run = {revision:'new',task:'classification', predictions:session.records.map(r=>({...r,predictedBrilliant:false}))}
  assert.equal(analyzeReviewMetrics(session,a,b,run).confusion.fn,1)
  run.predictions[0].fen = 'different'
  assert.throws(()=>analyzeReviewMetrics(session,a,b,run), /Invalid prediction/)
})
