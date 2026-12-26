import assert from 'node:assert/strict'
import test from 'node:test'
import { parseJsonl, promoteAgreedCases } from '../../scripts/validate-review-promotions.mjs'
import { buildBlindedReviewSession } from '../../scripts/export-review-pack.mjs'

const pack = {
  positives: [{ id: 'case-positive', category: 'sacrifice', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', move: 'a1a2', source: { description: 'unit' } }],
  negatives: [{ id: 'case-negative', category: 'ordinary', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', move: 'a1a2', source: { description: 'unit' } }],
}
const blindedSession = buildBlindedReviewSession({ generatedAt: '2026-08-27T00:00:00.000Z', ...pack }, 'unit-pack.json')

function review(id, reviewer, label, motif = 'tactical-sacrifice', overrides = {}) {
  return {
    id,
    reviewer,
    qualifiedReviewer: true,
    label,
    motif,
    sourceLicenseOk: true,
    stockfishVerified: true,
    stockfishDepth: 15,
    pvDemonstratesIdea: true,
    duplicateExcluded: true,
    leakageExcluded: true,
    notes: '',
    ...overrides,
  }
}

test('parses reviewer JSONL forms', () => {
  assert.deepEqual(parseJsonl('{"id":"a"}\n{"id":"b"}\n').map((entry) => entry.id), ['a', 'b'])
})

test('promotes only cases with two independent agreeing qualified reviews', () => {
  const result = promoteAgreedCases(pack, [
    review('case-positive', 'gm-a', 'brilliant-now'),
    review('case-negative', 'gm-a', 'not-brilliant', 'ordinary'),
  ], [
    review('case-positive', 'gm-b', 'brilliant-now'),
    review('case-negative', 'gm-b', 'not-brilliant', 'ordinary'),
  ])

  assert.equal(result.summary.promoted, 2)
  assert.equal(result.summary.promotedPositives, 1)
  assert.equal(result.summary.promotedNegatives, 1)
  assert.equal(result.promoted[0].evidence.includes('two-independent-human-reviewers'), true)
})

test('blocks self-review, motif disagreement, and missing promotion gates', () => {
  const self = promoteAgreedCases(pack, [review('case-positive', 'gm-a', 'brilliant-now')], [review('case-positive', 'gm-a', 'brilliant-now')])
  assert.equal(self.summary.incomplete, 2)
  assert.equal(self.incomplete[0].reason, 'reviewers-not-independent')

  const dispute = promoteAgreedCases(pack, [review('case-positive', 'gm-a', 'brilliant-now', 'sacrifice')], [review('case-positive', 'gm-b', 'brilliant-now', 'quiet-move')])
  assert.equal(dispute.summary.disputed, 1)

  const incomplete = promoteAgreedCases(pack, [review('case-positive', 'gm-a', 'brilliant-now')], [review('case-positive', 'gm-b', 'brilliant-now', 'tactical-sacrifice', { stockfishDepth: 12 })])
  assert.equal(incomplete.incomplete.some((entry) => entry.reason === 'promotion-gates-not-satisfied'), true)
})

test('promotes blinded session reviews while keeping manifest ids tied to internal records', () => {
  const [positive, negative] = blindedSession.records
  const result = promoteAgreedCases(blindedSession, [
    review(positive.blindId, 'gm-a', 'brilliant-now', 'sacrifice'),
    review(negative.blindId, 'gm-a', 'not-brilliant', 'ordinary'),
  ], [
    review(positive.blindId, 'gm-b', 'brilliant-now', 'sacrifice'),
    review(negative.blindId, 'gm-b', 'not-brilliant', 'ordinary'),
  ])

  assert.equal(result.summary.promoted, 2)
  assert.equal(result.promoted[0].id, positive.recordId)
  assert.equal(result.promoted[1].id, negative.recordId)
})

test('preserves case-sensitive identities and rejects duplicate or unknown reviewer keys', () => {
  const pair={records:['01aC9','01AC9'].map((recordId,i)=>({blindId:'row'+i,recordId,fen:pack.positives[0].fen}))}
  const reviews = who=>pair.records.map(r=>review(r.blindId,who,'brilliant-now'))
  assert.deepEqual(promoteAgreedCases(pair,reviews('a'),reviews('b')).promoted.map(r=>r.id),['01aC9','01AC9'])
  assert.throws(()=>promoteAgreedCases(pair,[...reviews('a'),...reviews('a')],[]),/Duplicate/)
  assert.throws(()=>promoteAgreedCases(pair,[review('unknown','a','reject')],[]),/Unknown/)
  assert.throws(()=>promoteAgreedCases({records:[pair.records[0],pair.records[0]]},[],[]),/duplicate/)
})
