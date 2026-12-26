import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCapabilityMatrix } from '../../scripts/capability-matrix.mjs'

test('capability matrix answers all-kinds coverage and AI integration honestly', () => {
  const report = buildCapabilityMatrix()

  assert.equal(report.answer.canFindAllKinds, false)
  assert.equal(report.aiIntegration.stockfish.immediateDetection, true)
  assert.equal(report.aiIntegration.stockfish.futureOpportunityFinder, true)
  assert.equal(report.aiIntegration.maia.immediateDetection, false)
  assert.equal(report.aiIntegration.maia.futureOpportunityFinder, true)
  assert.equal(report.aiIntegration.verifierRequiresRealizedSacrifice, true)
  assert.equal(report.aiIntegration.nonSacrificeProofGates, true)
  assert.equal(report.aiIntegration.humanDifficultyEvidence, true)
  assert.equal(report.aiIntegration.motifGoalEvidence, true)
  assert.equal(report.aiIntegration.auditableEvidenceObject, true)
  assert.equal(report.benchmarkEvidence.reviewSample.negativeFalsePositives, 0)
  assert.equal(report.benchmarkEvidence.coverageBenchmark.candidates, 300)
  assert.ok(report.benchmarkEvidence.coverageBenchmark.categories.quiet < report.benchmarkEvidence.coverageBenchmark.categories.sacrifice)
  assert.ok(report.matrix.some((row) => row.area.includes('Quiet') && row.status.includes('strict-proof-gates')))
  assert.ok(report.matrix.some((row) => row.area.includes('Human discovery') && row.status === 'supporting-evidence-ready'))
  assert.ok(report.matrix.some((row) => row.area.includes('Motif') && row.status === 'foundation-ready'))
  assert.ok(report.matrix.some((row) => row.area.includes('Auditable') && row.status === 'foundation-ready'))
  assert.ok(report.matrix.some((row) => row.area.includes('Future brilliance') && row.status === 'partial'))
  assert.ok(report.matrix.some((row) => row.area.includes('Coverage benchmark') && row.status === 'baseline-ready'))
})
