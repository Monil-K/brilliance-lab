import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCoverageBenchmark } from '../../scripts/coverage-benchmark.mjs'

test('coverage benchmark measures category coverage without claiming human recall', () => {
  const report = buildCoverageBenchmark()
  assert.equal(report.status, 'PASS')
  assert.match(report.note, /not independent human-ground-truth recall/)
  assert.equal(report.totals.candidates, 300)
  for (const category of ['quiet', 'strategic', 'endgame', 'defensive', 'sacrifice', 'forcing']) {
    assert.equal(report.categories[category].summary.candidates, 50)
    assert.ok(report.categories[category].summary.coverageRate >= 0)
    assert.ok(report.categories[category].summary.coverageRate <= 100)
    assert.equal(report.categories[category].summary.engineFailures, 0)
  }
  assert.ok(report.categories.quiet.summary.failureReasons['quiet-pv-proof-missing'] >= 1)
  assert.ok(report.categories.strategic.summary.failureReasons['strategic-proof-not-modeled'] >= 1)
  assert.ok(report.categories.endgame.summary.failureReasons['endgame-proof-not-modeled'] >= 1)
  assert.ok(report.categories.sacrifice.summary.detected > report.categories.quiet.summary.detected)
  assert.ok(report.totals.depthStabilityRate >= 85)
})
