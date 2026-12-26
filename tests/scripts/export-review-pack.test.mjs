import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { buildBlindedReviewSession, exportBlindedReviewPacket } from '../../scripts/export-review-pack.mjs'

const pack = {
  generatedAt: '2026-08-27T00:00:00.000Z',
  selected: { positives: 1, negatives: 2 },
  positives: [{ id: 'case-positive', category: 'verified-puzzle-sacrifice', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', move: 'a1a2', san: 'Ka2', provisionalVerdict: 'candidate-positive', detectorEvidence: { depths: [{ depth: 15, predictedBrilliant: true, confidence: 0.9 }] } }],
  negatives: [
    { id: 'case-negative-a', category: 'ordinary', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', move: 'a1a2', san: 'Ka2', provisionalVerdict: 'candidate-negative', detectorEvidence: { depths: [{ depth: 15, predictedBrilliant: false, confidence: 0.1 }] } },
    { id: 'case-negative-b', category: 'ordinary', fen: '8/8/8/8/8/8/8/K6k b - - 0 1', move: 'h1h2', san: 'Kh2', provisionalVerdict: 'candidate-negative', detectorEvidence: { depths: [{ depth: 15, predictedBrilliant: false, confidence: 0.1 }] } },
  ],
}

test('builds a deterministic blinded review session with randomized blind ids and hidden system metadata', () => {
  const session = buildBlindedReviewSession(pack, 'unit-pack.json')
  assert.equal(session.researchBaselineCommit, '781bde4')
  assert.equal(session.records.length, 3)
  assert.deepEqual(session.reviewerPacket.blindedFields, ['id', 'fen', 'move', 'san'])
  assert.deepEqual(session.reviewerPacket.hiddenFields, ['provisionalSide', 'provisionalVerdict', 'category', 'source', 'detectorEvidence'])
  assert(session.records.every((record, index) => record.blindId === `case-${String(index + 1).padStart(4, '0')}`))
  assert(session.records.every((record) => !('detectorEvidence' in record)))
  assert.notDeepEqual(session.records.map((record) => record.recordId), ['case-positive', 'case-negative-a', 'case-negative-b'])
})

test('exports a blinded reviewer packet without provisional sides or detector outputs in reviewer files', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-export-'))
  const packPath = path.join(tempDir, 'pack.json')
  fs.writeFileSync(packPath, `${JSON.stringify(pack, null, 2)}\n`)
  const outputDir = path.join(tempDir, 'human-review')
  const result = exportBlindedReviewPacket(packPath, outputDir)

  assert.equal(result.cases, 3)
  assert.equal(result.researchBaselineCommit, '781bde4')

  const csv = fs.readFileSync(path.join(outputDir, 'cases.csv'), 'utf8')
  assert(csv.startsWith('id,fen,move,san\n'))
  assert(!csv.includes('provisionalSide'))
  assert(!csv.includes('detectorPrediction'))
  assert(!csv.includes('confidence'))
  assert(!csv.includes('candidate-positive'))
  assert(!csv.includes('verified-puzzle-sacrifice'))

  const template = fs.readFileSync(path.join(outputDir, 'reviewer-a.template.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  assert.deepEqual(template.map((entry) => entry.id), ['case-0001', 'case-0002', 'case-0003'])
  assert(template.every((entry) => entry.reviewer === 'reviewer-a'))

  const session = JSON.parse(fs.readFileSync(path.join(outputDir, 'review-session.private.json'), 'utf8'))
  assert.equal(session.records.length, 3)
  assert(session.records.every((record) => record.recordId))
  assert(session.records.some((record) => record.provisionalSide === 'positive'))

  const readme = fs.readFileSync(path.join(outputDir, 'README.md'), 'utf8')
  assert(readme.includes('Do not share the private coordinator mapping file with reviewers.'))
  assert(readme.includes('review-session.private.json'))
})
