import assert from 'node:assert/strict'
import test from 'node:test'
import { buildHardeningReport } from '../../scripts/system-hardening-report.mjs'

test('hardening report ties together all major automated evidence without claiming production readiness', () => {
  const report = buildHardeningReport()

  assert.equal(report.automatedStatus, 'PASS')
  assert.equal(report.reviewSample.negativeFalsePositives, 0)
  assert.equal(report.reviewSample.failed, 0)
  assert.equal(report.challenge.sacrifice.failed, 0)
  assert.equal(report.challenge.nonSacrifice.failed, 0)
  assert.equal(report.productionPack.selected.positives, 100)
  assert.equal(report.productionPack.selected.negatives, 1000)
  assert.equal(report.humanReview.casesCsv, 1100)
  assert.equal(report.largeNegativeStress.status, 'PASS')
  assert.ok(report.largeNegativeStress.cases >= 10_000)
  assert.equal(report.largeNegativeStress.failures, 0)
  assert.equal(report.coverageBenchmark.status, 'PASS')
  assert.equal(report.coverageBenchmark.candidates, 300)
  assert.equal(report.coverageBenchmark.engineFailures, 0)
  assert.equal(report.readiness.status, 'NOT_PRODUCTION_READY')
  assert.ok(report.riskRegister.some((risk) => risk.includes('human promotion')))
  assert.ok(report.riskRegister.some((risk) => risk.includes('human-ground-truth recall')))
})
