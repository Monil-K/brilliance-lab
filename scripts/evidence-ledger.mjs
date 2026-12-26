import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const paths = {
  hardening: 'benchmarks/hardening-report.json',
  capability: 'benchmarks/capability-matrix.json',
  lockedObservations: 'benchmarks/observations.json',
  sacrificeChallenge: 'benchmarks/challenge-observations.json',
  nonSacrificeChallenge: 'benchmarks/challenge-nonsacrifice-observations.json',
  reviewSample: 'benchmarks/review/chessbrah-100x100-observations.json',
  productionPack: 'benchmarks/review/production-review-pack.json',
  humanReviewDir: 'benchmarks/review/human-review',
  evidenceRuns: 'benchmarks/evidence-runs.jsonl',
  largeNegativeStress: 'benchmarks/large-negative-stress.json',
  coverageBenchmark: 'benchmarks/coverage-benchmark.json',
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function maybeReadJson(file) {
  return fs.existsSync(file) ? readJson(file) : null
}

function countLines(file) {
  if (!fs.existsSync(file)) return 0
  const text = fs.readFileSync(file, 'utf8').trim()
  return text ? text.split('\n').length : 0
}

function readJsonLines(file) {
  if (!fs.existsSync(file)) return []
  const text = fs.readFileSync(file, 'utf8').trim()
  return text ? text.split('\n').map((line) => JSON.parse(line)) : []
}

function percent(numerator, denominator) {
  return denominator ? Math.round(numerator / denominator * 1000) / 10 : null
}

function gitValue(command) {
  try {
    return execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

function challengeEvidence(id, file, description) {
  const artifact = maybeReadJson(file)
  if (!artifact) return { id, description, artifact: file, status: 'missing' }
  const observations = artifact.observations ?? []
  const failed = observations.filter((entry) => entry.depths?.some((depth) => depth.error || depth.failedMoves > 0)).length
  const verified = observations.filter((entry) => entry.depths?.at(-1)?.predictedBrilliant).length
  const stable = observations.filter((entry) => !entry.depths?.some((depth) => depth.error || depth.failedMoves > 0)
    && new Set((entry.depths ?? []).map((depth) => depth.predictedBrilliant)).size === 1).length
  const themes = new Set(observations.flatMap((entry) => entry.themes ?? []))
  return {
    id,
    description,
    artifact: file,
    generatedAt: artifact.generatedAt ?? null,
    status: failed === 0 ? 'pass' : 'attention-needed',
    metrics: {
      observed: observations.length,
      verified,
      rejected: observations.length - verified - failed,
      failed,
      depthStable: stable,
      depthStabilityRate: percent(stable, observations.length),
      themeCoverage: themes.size,
    },
    caveat: 'Challenge corpora are computational and structural evidence, not independent expert truth.',
  }
}

function reviewEvidence(file) {
  const artifact = maybeReadJson(file)
  if (!artifact) return { id: 'review-sample-100x100', artifact: file, status: 'missing' }
  const summary = artifact.summary
  return {
    id: 'review-sample-100x100',
    description: 'Provisional Chessbrah 100-negative plus available positive sample observed with real Stockfish depths.',
    artifact: file,
    generatedAt: artifact.generatedAt ?? null,
    status: summary.failed === 0 && summary.negativeFalsePositives === 0 ? 'pass' : 'attention-needed',
    metrics: {
      observed: summary.observed,
      usable: summary.usable,
      failed: summary.failed,
      negatives: summary.negatives,
      negativeFalsePositives: summary.negativeFalsePositives,
      negativeFalsePositiveRate: percent(summary.negativeFalsePositives, summary.negatives),
      provisionalPositives: summary.provisionalPositives,
      provisionalPositiveDetected: summary.provisionalPositiveDetected,
      provisionalPositiveDetectionRate: percent(summary.provisionalPositiveDetected, summary.provisionalPositives),
      provisionalAgreementRate: percent(summary.negatives - summary.negativeFalsePositives + summary.provisionalPositiveDetected, summary.usable),
      depthStable: summary.depthStable,
      depthStabilityRate: percent(summary.depthStable, summary.usable),
    },
    caveat: summary.warning ?? 'This is provisional because the sample is not independently expert-reviewed.',
  }
}

function lockedEvidence(hardening, observationsFile) {
  const artifact = maybeReadJson(observationsFile)
  const locked = hardening?.lockedBenchmark
  return {
    id: 'locked-benchmark',
    description: 'Small locked benchmark with real multi-depth Stockfish observations.',
    artifact: observationsFile,
    generatedAt: artifact?.generatedAt ?? null,
    status: locked?.releaseAssessment?.pass ? 'release-pass' : 'not-release-sufficient',
    metrics: locked ? {
      total: locked.sample.total,
      positives: locked.sample.positives,
      negatives: locked.sample.negatives,
      truePositive: locked.confusion.truePositive,
      trueNegative: locked.confusion.trueNegative,
      falsePositive: locked.confusion.falsePositive,
      falseNegative: locked.confusion.falseNegative,
      precision: locked.metrics.precision,
      recall: locked.metrics.recall,
      specificity: locked.metrics.specificity,
      falsePositiveRate: locked.metrics.falsePositiveRate,
      depthStability: locked.metrics.depthStability,
      evidenceSufficient: locked.sample.evidenceSufficient,
    } : {},
    caveat: locked?.releaseAssessment?.reason ?? 'Locked benchmark artifact is missing.',
  }
}

function humanReviewEvidence(packFile, humanDir) {
  const pack = maybeReadJson(packFile)
  const casesCsv = countLines(path.join(humanDir, 'cases.csv')) - 1
  const reviewerA = countLines(path.join(humanDir, 'reviewer-a.template.jsonl'))
  const reviewerB = countLines(path.join(humanDir, 'reviewer-b.template.jsonl'))
  const complete = casesCsv === 1100 && reviewerA === 1100 && reviewerB === 1100
  return {
    id: 'human-review-pack-1100',
    description: 'Human expert review packet prepared for non-circular promotion of 100 positives and 1000 negatives.',
    artifact: packFile,
    generatedAt: pack?.generatedAt ?? null,
    status: complete ? 'ready-for-human-review' : 'incomplete',
    metrics: {
      selectedPositives: pack?.selected?.positives ?? 0,
      selectedNegatives: pack?.selected?.negatives ?? 0,
      casesCsv,
      reviewerATemplate: reviewerA,
      reviewerBTemplate: reviewerB,
    },
    caveat: 'Prepared for expert review, but not yet human-verified. Do not treat as accuracy truth until qualified reviewers complete it.',
  }
}

function hardeningEvidence(hardening) {
  return {
    id: 'automated-hardening-gates',
    description: 'Consolidated automated gates across review sample, challenge corpora, review export, and honest readiness.',
    artifact: paths.hardening,
    generatedAt: hardening?.generatedAt ?? null,
    status: hardening?.automatedStatus === 'PASS' ? 'pass' : 'attention-needed',
    metrics: {
      automatedStatus: hardening?.automatedStatus ?? 'missing',
      gatesPassed: hardening?.automatedGates?.filter((gate) => gate.pass).length ?? 0,
      gatesTotal: hardening?.automatedGates?.length ?? 0,
    },
    gates: hardening?.automatedGates ?? [],
  }
}

function capabilityEvidence(capability) {
  return {
    id: 'capability-matrix',
    description: 'Honest capability report showing supported and unsupported brilliant-move categories.',
    artifact: paths.capability,
    generatedAt: capability?.generatedAt ?? null,
    status: capability?.answer?.canFindAllKinds === false ? 'honest-limitations-recorded' : 'attention-needed',
    metrics: capability?.benchmarkEvidence ?? {},
    answer: capability?.answer ?? {},
    aiIntegration: capability?.aiIntegration ?? {},
    nextAlgorithmicTargets: capability?.nextAlgorithmicTargets ?? [],
  }
}

export function commandRunEvidence(file, head = gitValue('git rev-parse HEAD')) {
  const runs = readJsonLines(file)
  const latestByName = new Map()
  const required = ['npm test', 'npm run lint', 'npm run build', 'npm run test:e2e', 'npm run test:e2e:maia']
  for (const run of runs) {
    if (run.git?.head !== head || run.git?.dirty) continue
    const command = run.command.replace(/^npm run test$/, 'npm test')
    if (required.includes(command)) latestByName.set(command, run)
  }
  const missing = required.filter(command => !latestByName.has(command))
  const latestRuns = [...latestByName.values()].sort((a, b) => a.name.localeCompare(b.name))
  const failingLatest = latestRuns.filter((run) => run.status !== 'pass')
  return {
    id: 'recorded-command-runs',
    description: 'Append-only log of future validation and benchmark commands recorded with command, duration, exit status, git state, and timestamp.',
    artifact: file,
    generatedAt: latestRuns.map(r=>r.finishedAt).sort().at(-1) ?? null,
    status: !missing.length && !failingLatest.length ? 'pass' : 'attention-needed',
    missing,
    metrics: {
      totalRuns: runs.length,
      latestCommands: latestRuns.length,
      latestPassed: latestRuns.filter((run) => run.status === 'pass').length,
      latestFailed: failingLatest.length,
    },
    latestRuns: latestRuns.map((run) => ({ name: run.name, kind: run.kind, command: run.command, status: run.status, durationMs: run.durationMs, finishedAt: run.finishedAt })),
    caveat: failingLatest.length === 0
      ? 'Use npm run evidence:run -- --name "Meaningful name" -- <command> for future heavy tests so the result remains in this ledger.'
      : 'Failed attempts are intentionally retained as evidence. Investigate latestFailed before claiming the newest attempted validation is clean.',
  }
}

function largeNegativeStressEvidence(file) {
  const artifact = maybeReadJson(file)
  if (!artifact) return { id: 'large-negative-stress-10000', artifact: file, status: 'missing' }
  return {
    id: 'large-negative-stress-10000',
    description: 'Deterministic large negative stress benchmark sampling legal moves from the opening corpus and attacking no-proof, malformed-PV, unsound, shallow-proof, and unstable-proof gates.',
    artifact: file,
    generatedAt: artifact.generatedAt ?? null,
    status: artifact.status === 'PASS' && artifact.cases >= 10_000 && artifact.failures === 0 ? 'pass' : 'attention-needed',
    metrics: {
      cases: artifact.cases,
      checks: artifact.checks,
      uniquePositions: artifact.uniquePositions,
      failures: artifact.failures,
      moveMix: artifact.moveMix,
      rawBrilliantCandidatesChallenged: artifact.rawBrilliantCandidatesChallenged,
    },
    caveat: 'This is adversarial false-positive evidence, not positive recall evidence.',
  }
}

function coverageBenchmarkEvidence(file) {
  const artifact = maybeReadJson(file)
  if (!artifact) return { id: 'coverage-benchmark-300', artifact: file, status: 'missing' }
  return {
    id: 'coverage-benchmark-300',
    description: 'Category-stratified computational candidate coverage benchmark for quiet, strategic, endgame, defensive, sacrifice, and forcing ideas. This is for blind-spot measurement, not human-ground-truth recall.',
    artifact: file,
    generatedAt: artifact.generatedAt ?? null,
    status: artifact.status === 'PASS' && artifact.totals.candidates >= 300 && artifact.totals.engineFailures === 0 ? 'pass' : 'attention-needed',
    metrics: {
      candidates: artifact.totals.candidates,
      detected: artifact.totals.detected,
      coverageRate: artifact.totals.coverageRate,
      depthStabilityRate: artifact.totals.depthStabilityRate,
      engineFailures: artifact.totals.engineFailures,
      failureReasons: artifact.totals.failureReasons,
      categories: Object.fromEntries(Object.entries(artifact.categories).map(([id, category]) => [id, category.summary.coverageRate])),
    },
    caveat: artifact.note,
  }
}

export function buildEvidenceLedger() {
  const hardening = maybeReadJson(paths.hardening)
  const capability = maybeReadJson(paths.capability)
  const evidence = [
    hardeningEvidence(hardening),
    capabilityEvidence(capability),
    lockedEvidence(hardening, paths.lockedObservations),
    reviewEvidence(paths.reviewSample),
    challengeEvidence('sacrifice-challenge-500', paths.sacrificeChallenge, '500 public tactical sacrifice candidates observed at multiple Stockfish depths.'),
    challengeEvidence('non-sacrifice-contrast-1000', paths.nonSacrificeChallenge, '1000 non-sacrifice contrast positions observed to audit false positives and hidden tactical cases.'),
    humanReviewEvidence(paths.productionPack, paths.humanReviewDir),
    largeNegativeStressEvidence(paths.largeNegativeStress),
    coverageBenchmarkEvidence(paths.coverageBenchmark),
    commandRunEvidence(paths.evidenceRuns),
  ]

  const failedEvidence = evidence.filter((entry) => entry.status === 'missing' || entry.status === 'attention-needed' || entry.status === 'incomplete')
  const hardeningPass = evidence.find((entry) => entry.id === 'automated-hardening-gates')?.status === 'pass'
  const honestCapabilities = evidence.find((entry) => entry.id === 'capability-matrix')?.status === 'honest-limitations-recorded'
  const humanPackReady = evidence.find((entry) => entry.id === 'human-review-pack-1100')?.status === 'ready-for-human-review'
  const commandRuns = evidence.find((entry) => entry.id === 'recorded-command-runs')
  const commandRunsClean = commandRuns?.status === 'pass' && !gitValue('git status --short -- . ":(exclude)benchmarks/evidence-*" ":(exclude)benchmarks/EVIDENCE_LEDGER.md"')
  const largeStressPass = evidence.find((entry) => entry.id === 'large-negative-stress-10000')?.status === 'pass'

  const gates = [
    { id: 'all-canonical-artifacts-present', pass: !failedEvidence.length, failures: failedEvidence.map((entry) => entry.id) },
    { id: 'automated-hardening-pass', pass: hardeningPass, required: 'hardening:check PASS' },
    { id: 'capability-limitations-recorded', pass: honestCapabilities, required: 'do not claim all brilliant move categories are solved' },
    { id: 'human-review-pack-ready', pass: humanPackReady, required: '1100 exported review cases' },
    { id: 'large-negative-stress-pass', pass: largeStressPass, required: '10,000 legal-move cases, 50,000 adversarial checks, 0 failures' },
    { id: 'future-test-run-recording-active', pass: commandRunsClean, required: 'latest recorded command runs pass through benchmarks/evidence-runs.jsonl' },
    { id: 'production-accuracy-not-overclaimed', pass: hardening?.readiness?.status === 'NOT_PRODUCTION_READY' || !!hardening?.lockedBenchmark?.releaseAssessment?.pass, required: 'NOT_PRODUCTION_READY until human review promotion' },
  ]

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    git: {
      head: gitValue('git rev-parse HEAD'),
      branch: gitValue('git branch --show-current'),
      dirty: Boolean(gitValue('git status --short')),
    },
    purpose: 'Permanent, repo-tracked evidence ledger for Brilliance Lab tests, benchmark observations, hardening gates, limitations, and future review work.',
    evidence,
    gates,
    status: gates.every((gate) => gate.pass) ? 'PASS' : 'ATTENTION_NEEDED',
    claimsAllowed: [
      'The current system is conservative and strongest at sound realized tactical sacrifices.',
      'The future-opportunity coach uses Stockfish verification and Maia human-response probabilities, with strict gates to avoid ordinary Stockfish paths being called brilliant.',
      'Automated hardening gates pass when this ledger, hardening report, capability matrix, and tests are current.',
      'Coverage benchmark reports baseline candidate coverage and blind spots by category without weakening the existing precision gates.',
    ],
    claimsBlocked: [
      'Do not claim production-ready accuracy until the 1,100-case review pack is independently human-verified and promoted.',
      'Do not claim it finds all quiet, pure strategic, deep positional, or endgame brilliancies yet.',
      'Do not treat structural challenge corpora as expert truth.',
      'Do not report coverage benchmark percentages as human-ground-truth recall.',
    ],
    nextTargets: [
      'Add a motif and goal engine for quiet tactics, prophylaxis, zugzwang, strategic domination, and endgame resources.',
      'Add counterfactual proof for non-sacrifice ideas before letting them reach Brilliant instead of Candidate.',
      'Build category-specific expert positives for quiet, positional, endgame, and future-opportunity cases.',
      'Keep every major future benchmark recorded by running npm run evidence:run -- --name "Meaningful name" -- <command>, then npm run evidence:refresh after the benchmark artifact is produced.',
    ],
  }
}

function markdown(ledger) {
  const evidence = ledger.evidence.map((entry) => `### ${entry.id}\n\n- Status: **${entry.status}**\n- Artifact: \`${entry.artifact}\`\n- Generated: ${entry.generatedAt ?? 'unknown'}\n- Description: ${entry.description}\n- Metrics: \`${JSON.stringify(entry.metrics ?? {})}\`\n${entry.caveat ? `- Caveat: ${entry.caveat}\n` : ''}`).join('\n')
  const gates = ledger.gates.map((gate) => `- ${gate.pass ? '✅' : '❌'} ${gate.id}: required ${gate.required ?? 'canonical evidence'}${gate.failures?.length ? `, failures ${gate.failures.join(', ')}` : ''}`).join('\n')
  return `# Brilliance Lab evidence ledger\n\nGenerated: ${ledger.generatedAt}\n\nGit HEAD: ${ledger.git.head ?? 'unknown'}\n\nStatus: **${ledger.status}**\n\nThis file is the permanent evidence index for benchmark and validation artifacts. It records what is proven, what is only provisional, and what must not be claimed yet.\n\n## Gates\n\n${gates}\n\n## Evidence artifacts\n\n${evidence}\n## Claims allowed\n\n${ledger.claimsAllowed.map((claim) => `- ${claim}`).join('\n')}\n\n## Claims blocked\n\n${ledger.claimsBlocked.map((claim) => `- ${claim}`).join('\n')}\n\n## Next targets\n\n${ledger.nextTargets.map((target) => `- ${target}`).join('\n')}\n`
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = process.argv.slice(2)
  const enforce = args.includes('--enforce')
  const positional = args.filter((arg) => arg !== '--enforce')
  const outJson = positional[0] ?? 'benchmarks/evidence-ledger.json'
  const outMd = positional[1] ?? 'benchmarks/EVIDENCE_LEDGER.md'
  const ledger = buildEvidenceLedger()
  fs.writeFileSync(outJson, `${JSON.stringify(ledger, null, 2)}\n`)
  fs.writeFileSync(outMd, markdown(ledger))
  console.log(JSON.stringify({ status: ledger.status, outJson, outMd, gates: ledger.gates }, null, 2))
  if (enforce && ledger.status !== 'PASS') process.exit(1)
}
