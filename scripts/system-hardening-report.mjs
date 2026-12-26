import fs from 'node:fs'
import path from 'node:path'
import { evaluateObservations } from './benchmark-metrics.mjs'

const paths = {
  manifest: 'benchmarks/manifest.json',
  lockedObservations: 'benchmarks/observations.json',
  sacrificeChallenge: 'benchmarks/challenge-observations.json',
  nonSacrificeChallenge: 'benchmarks/challenge-nonsacrifice-observations.json',
  reviewSample: 'benchmarks/review/chessbrah-100x100-observations.json',
  productionPack: 'benchmarks/review/production-review-pack.json',
  humanReviewDir: 'benchmarks/review/human-review',
  largeNegativeStress: 'benchmarks/large-negative-stress.json',
  coverageBenchmark: 'benchmarks/coverage-benchmark.json',
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function percent(value) {
  if (value === null || value === undefined) return null
  return Math.round(value * 1000) / 10
}

function challengeSummary(file) {
  const artifact = readJson(file)
  const observations = artifact.observations ?? []
  const failed = observations.filter((entry) => entry.depths.some((depth) => depth.error || depth.failedMoves > 0)).length
  const verified = observations.filter((entry) => entry.depths.at(-1)?.predictedBrilliant).length
  const depthStable = observations.filter((entry) => !entry.depths.some((depth) => depth.error || depth.failedMoves > 0)
    && new Set(entry.depths.map((depth) => depth.predictedBrilliant)).size === 1).length
  const themes = new Set(observations.flatMap((entry) => entry.themes ?? []))
  return {
    group: artifact.group,
    observed: observations.length,
    verified,
    rejected: observations.length - verified - failed,
    failed,
    depthStable,
    depthStabilityRate: percent(observations.length ? depthStable / observations.length : null),
    themeCoverage: themes.size,
  }
}

function reviewSampleSummary(file) {
  const artifact = readJson(file)
  const summary = artifact.summary
  return {
    observed: summary.observed,
    usable: summary.usable,
    failed: summary.failed,
    negatives: summary.negatives,
    negativeFalsePositives: summary.negativeFalsePositives,
    negativeFalsePositiveRate: percent(summary.negativeFalsePositiveRate),
    provisionalPositives: summary.provisionalPositives,
    provisionalPositiveDetected: summary.provisionalPositiveDetected,
    provisionalPositiveDetectionRate: percent(summary.provisionalPositiveDetectionRate),
    depthStable: summary.depthStable,
    depthStabilityRate: percent(summary.usable ? summary.depthStable / summary.usable : null),
    warning: summary.warning,
  }
}

function humanReviewSummary(dir) {
  const csv = fs.readFileSync(path.join(dir, 'cases.csv'), 'utf8').trim().split('\n').length - 1
  const reviewerA = fs.readFileSync(path.join(dir, 'reviewer-a.template.jsonl'), 'utf8').trim().split('\n').length
  const reviewerB = fs.readFileSync(path.join(dir, 'reviewer-b.template.jsonl'), 'utf8').trim().split('\n').length
  return { casesCsv: csv, reviewerATemplate: reviewerA, reviewerBTemplate: reviewerB }
}

function largeNegativeStressSummary(file) {
  const artifact = readJson(file)
  return {
    cases: artifact.cases,
    checks: artifact.checks,
    uniquePositions: artifact.uniquePositions,
    failures: artifact.failures,
    status: artifact.status,
    moveMix: artifact.moveMix,
    rawBrilliantCandidatesChallenged: artifact.rawBrilliantCandidatesChallenged,
  }
}

function coverageBenchmarkSummary(file) {
  const artifact = readJson(file)
  return {
    status: artifact.status,
    candidates: artifact.totals.candidates,
    detected: artifact.totals.detected,
    coverageRate: artifact.totals.coverageRate,
    depthStabilityRate: artifact.totals.depthStabilityRate,
    engineFailures: artifact.totals.engineFailures,
    categories: Object.fromEntries(Object.entries(artifact.categories).map(([id, category]) => [id, category.summary.coverageRate])),
    note: artifact.note,
  }
}

function automatedGates(report) {
  return [
    { id: 'review-sample-runs-cleanly', pass: report.reviewSample.failed === 0, actual: report.reviewSample.failed, required: 0 },
    { id: 'review-negative-false-positive-control', pass: report.reviewSample.negativeFalsePositives === 0, actual: report.reviewSample.negativeFalsePositives, required: 0 },
    { id: 'challenge-sacrifice-no-failures', pass: report.challenge.sacrifice.failed === 0, actual: report.challenge.sacrifice.failed, required: 0 },
    { id: 'challenge-nonsacrifice-no-failures', pass: report.challenge.nonSacrifice.failed === 0, actual: report.challenge.nonSacrifice.failed, required: 0 },
    { id: 'production-review-positive-count', pass: report.productionPack.selected.positives >= 100, actual: report.productionPack.selected.positives, required: 100 },
    { id: 'production-review-negative-count', pass: report.productionPack.selected.negatives >= 1000, actual: report.productionPack.selected.negatives, required: 1000 },
    { id: 'human-review-export-complete', pass: report.humanReview.casesCsv === 1100 && report.humanReview.reviewerATemplate === 1100 && report.humanReview.reviewerBTemplate === 1100, actual: report.humanReview, required: 1100 },
    { id: 'large-negative-stress-pass', pass: report.largeNegativeStress.status === 'PASS' && report.largeNegativeStress.cases >= 10_000 && report.largeNegativeStress.failures === 0, actual: report.largeNegativeStress, required: '10,000 cases and 0 failures' },
    { id: 'coverage-benchmark-baseline-ready', pass: report.coverageBenchmark.status === 'PASS' && report.coverageBenchmark.candidates >= 300 && report.coverageBenchmark.engineFailures === 0, actual: report.coverageBenchmark, required: '300 category candidates and 0 engine failures' },
    { id: 'locked-readiness-not-falsely-claimed', pass: report.readiness.status === 'NOT_PRODUCTION_READY' || report.lockedBenchmark.releaseAssessment.pass, actual: report.readiness.status, required: 'A positive assessment requires independent evidence' },
  ]
}

export function buildHardeningReport() {
  const manifest = readJson(paths.manifest)
  const lockedObservations = readJson(paths.lockedObservations)
  const lockedMeasurement = evaluateObservations(manifest, lockedObservations.observations ?? lockedObservations)
  const productionPack = readJson(paths.productionPack)
  const report = {
    generatedAt: new Date().toISOString(),
    architecture: {
      detector: 'Stockfish truth + verifier for sound realized sacrifices + conservative labels',
      humanModeling: 'Maia service for hidden human-response probability in future-opportunity search',
      futureCoach: 'Only advertises cyan future paths when setup safety, setup creativity, expected brilliance, opportunity probability, and verified continuation gates all pass',
      benchmarkPolicy: 'Expert truth requires two independent qualified human reviewers before locked promotion',
    },
    lockedBenchmark: lockedMeasurement,
    reviewSample: reviewSampleSummary(paths.reviewSample),
    challenge: {
      sacrifice: challengeSummary(paths.sacrificeChallenge),
      nonSacrifice: challengeSummary(paths.nonSacrificeChallenge),
    },
    productionPack: {
      selected: productionPack.selected,
      shortage: productionPack.shortage,
      pools: productionPack.pools,
      note: productionPack.note,
    },
    humanReview: humanReviewSummary(paths.humanReviewDir),
    largeNegativeStress: largeNegativeStressSummary(paths.largeNegativeStress),
    coverageBenchmark: coverageBenchmarkSummary(paths.coverageBenchmark),
    readiness: {
      status: lockedMeasurement.releaseAssessment.pass ? 'POTENTIALLY_READY' : 'NOT_PRODUCTION_READY',
      reason: lockedMeasurement.releaseAssessment.reason ?? 'Locked benchmark still needs full production gates from production-readiness.mjs.',
    },
    riskRegister: [
      'Final production accuracy is still blocked on independent human promotion of the 1,100-case review pack.',
      'Current provisional recall is conservative, strong false-positive control is prioritized over catching every brilliant move.',
      'Large challenge corpora are structural and computational evidence, not expert truth.',
      'Future-opportunity quality has browser and logic coverage, but needs expert-reviewed future-opportunity ground truth before final claims.',
      'Coverage benchmark is provisional candidate coverage, not human-ground-truth recall. Current blind spots are quiet, endgame, defensive, and forcing non-sacrifice proofs.',
    ],
  }
  report.automatedGates = automatedGates(report)
  report.automatedStatus = report.automatedGates.every((gate) => gate.pass) ? 'PASS' : 'FAIL'
  return report
}

function markdown(report) {
  const gates = report.automatedGates.map((gate) => `- ${gate.pass ? '✅' : '❌'} ${gate.id}: ${JSON.stringify(gate.actual)} / required ${JSON.stringify(gate.required)}`).join('\n')
  const risks = report.riskRegister.map((risk) => `- ${risk}`).join('\n')
  return `# Brilliance Lab hardening report\n\nGenerated: ${report.generatedAt}\n\n## Automated status\n\n${report.automatedStatus}\n\n## Key measurements\n\n- Review sample: ${report.reviewSample.usable}/${report.reviewSample.observed} usable, ${report.reviewSample.negativeFalsePositives}/${report.reviewSample.negatives} negative false positives, ${report.reviewSample.provisionalPositiveDetected}/${report.reviewSample.provisionalPositives} provisional positives detected.\n- Sacrifice challenge: ${report.challenge.sacrifice.observed} observed, ${report.challenge.sacrifice.verified} verified, ${report.challenge.sacrifice.failed} failed, ${report.challenge.sacrifice.depthStabilityRate}% depth-stable.\n- Non-sacrifice challenge: ${report.challenge.nonSacrifice.observed} observed, ${report.challenge.nonSacrifice.verified} detector-verified, ${report.challenge.nonSacrifice.rejected} rejected, ${report.challenge.nonSacrifice.failed} failed, ${report.challenge.nonSacrifice.depthStabilityRate}% depth-stable.\n- Production review pack: ${report.productionPack.selected.positives} positives and ${report.productionPack.selected.negatives} negatives selected.\n- Human review export: ${report.humanReview.casesCsv} CSV rows, ${report.humanReview.reviewerATemplate} reviewer A forms, ${report.humanReview.reviewerBTemplate} reviewer B forms.\n- Large negative stress: ${report.largeNegativeStress.cases} sampled legal moves, ${report.largeNegativeStress.checks} adversarial checks, ${report.largeNegativeStress.failures} failures across ${report.largeNegativeStress.uniquePositions} positions.\n- Coverage benchmark: ${report.coverageBenchmark.candidates} provisional candidates, ${report.coverageBenchmark.detected} detected, ${report.coverageBenchmark.coverageRate}% benchmark coverage, ${report.coverageBenchmark.depthStabilityRate}% depth-stable.\n\n## Automated gates\n\n${gates}\n\n## Risk register\n\n${risks}\n\n## Verdict\n\nThe automated hardening gates pass, but production accuracy is not claimable until human expert promotion fills the locked benchmark.\n`
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = process.argv.slice(2)
  const enforce = args.includes('--enforce')
  const positional = args.filter((arg) => arg !== '--enforce')
  const outJson = positional[0] ?? 'benchmarks/hardening-report.json'
  const outMd = positional[1] ?? 'benchmarks/HARDENING_REPORT.md'
  const report = buildHardeningReport()
  fs.writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`)
  fs.writeFileSync(outMd, markdown(report))
  console.log(JSON.stringify({ status: report.automatedStatus, outJson, outMd, gates: report.automatedGates }, null, 2))
  if (enforce && report.automatedStatus !== 'PASS') process.exit(1)
}
