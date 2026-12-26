import fs from 'node:fs'

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function percent(numerator, denominator) {
  return denominator ? Math.round(numerator / denominator * 1000) / 10 : null
}

function challengeSummary(file) {
  const artifact = readJson(file)
  const observations = artifact.observations ?? []
  const verified = observations.filter((entry) => entry.depths.at(-1)?.predictedBrilliant).length
  const failed = observations.filter((entry) => entry.depths.some((depth) => depth.error || depth.failedMoves > 0)).length
  const stable = observations.filter((entry) => !entry.depths.some((depth) => depth.error || depth.failedMoves > 0)
    && new Set(entry.depths.map((depth) => depth.predictedBrilliant)).size === 1).length
  const themes = new Set(observations.flatMap((entry) => entry.themes ?? []))
  return { observed: observations.length, verified, rejected: observations.length - verified - failed, failed, stable, stabilityRate: percent(stable, observations.length), themes: themes.size }
}

function coverageSummary(file) {
  const artifact = readJson(file)
  return {
    candidates: artifact.totals.candidates,
    detected: artifact.totals.detected,
    coverageRate: artifact.totals.coverageRate,
    depthStabilityRate: artifact.totals.depthStabilityRate,
    failureReasons: artifact.totals.failureReasons,
    categories: Object.fromEntries(Object.entries(artifact.categories).map(([id, category]) => [id, category.summary.coverageRate])),
  }
}

function codeIncludes(file, text) {
  return fs.readFileSync(file, 'utf8').includes(text)
}

export function buildCapabilityMatrix() {
  const review = readJson('benchmarks/review/chessbrah-100x100-observations.json').summary
  const production = readJson('benchmarks/review/production-review-pack.json')
  const coverage = coverageSummary('benchmarks/coverage-benchmark.json')
  const stockfishImmediate = codeIncludes('src/App.tsx', 'new StockfishClient()') && codeIncludes('src/lib/analysis.ts', 'verifyBrilliance(board, move')
  const stockfishFuture = codeIncludes('src/App.tsx', 'searchPosition(') && codeIncludes('src/lib/coach.ts','analyzeMove(engine, future')
  const maiaFuture = codeIncludes('src/lib/coach.ts', 'predictHumanMoves(after.fen()') && codeIncludes('src/lib/coach.ts', 'buildResponseSet(')
  const verifierRequiresRealizedSacrifice = codeIncludes('src/lib/brilliance.ts', 'principalVariationRealizesSacrifice')
  const nonSacrificeProofGates = codeIncludes('src/lib/brilliance.ts', 'principalVariationProvesQuietTactic') && codeIncludes('src/lib/brilliance.ts', 'counterfactualGain')
  const humanDifficultyEvidence = codeIncludes('src/lib/humanDifficulty.ts', 'humanDiscoveryDifficulty') && codeIncludes('src/lib/coach.ts', 'humanResponsePressure')
  const motifGoalEvidence = codeIncludes('src/lib/motifs.ts', 'detectMotifs') && codeIncludes('src/lib/brilliance.ts', 'motifReasonSummary')
  const auditableEvidenceObject = codeIncludes('src/lib/brilliance.ts', 'BrillianceEvidence') && codeIncludes('src/lib/brilliance.ts', 'buildBrillianceEvidence')

  const matrix = [
    {
      area: 'Immediate realized tactical sacrifices',
      status: 'strong',
      evidence: 'Central verifier requires soundness and principal-variation realization. 500 sacrifice challenge cases observed.',
      result: challengeSummary('benchmarks/challenge-observations.json'),
    },
    {
      area: 'False-positive resistance on ordinary and negative positions',
      status: 'strong',
      evidence: '100 provisional negatives had zero false positives; stress tests challenge 9,725 legal moves and browser ordinary-position workflows.',
      result: { negatives: review.negatives, falsePositives: review.negativeFalsePositives, falsePositiveRate: percent(review.negativeFalsePositives, review.negatives) },
    },
    {
      area: 'Opening book and normal best-move separation',
      status: 'covered',
      evidence: 'Browser workflow labels recognized theory as Book and Rxd5/Qe4 regression separates sacrifice from ordinary follow-up.',
    },
    {
      area: 'Future brilliance opportunity finder',
      status: 'partial',
      evidence: 'Uses Stockfish for candidate safety and verified continuation, Maia for human response probabilities, human-response pressure, and gates out ordinary future paths. Lacks expert-reviewed future-opportunity truth corpus.',
    },
    {
      area: 'Human discovery difficulty',
      status: 'supporting-evidence-ready',
      evidence: 'Maia probabilities are converted into non-authoritative human-difficulty evidence. They support ranking and explanation, but cannot override Stockfish correctness or proof gates.',
    },
    {
      area: 'Motif and goal explanations',
      status: 'foundation-ready',
      evidence: 'Motif/goal primitives identify quiet tactical threats, multi-threats, deflection/removing-defender patterns, forcing sequences, material goals, mate goals, and king-pressure goals for explanation and future verification expansion.',
    },
    {
      area: 'Auditable evidence object',
      status: 'foundation-ready',
      evidence: 'Verifier output now carries structured objective, human, motif, goal, proof, sacrifice, and verdict evidence so errors can be traced to the responsible subsystem instead of a single opaque score.',
    },
    {
      area: 'Quiet non-sacrifice brilliancies',
      status: 'partial-with-strict-proof-gates',
      evidence: 'The verifier can now promote quiet tactics only when an exact-best, deep principal variation proves a decisive hidden gain. It still needs real expert positives for broad recall claims.',
    },
    {
      area: 'Positional or long-term strategic sacrifices',
      status: 'partial',
      evidence: 'Works when material is offered and the principal variation realizes compensation. It does not yet model long-horizon strategic compensation deeply enough for all cases.',
    },
    {
      area: 'Pure strategic/non-tactical brilliant moves',
      status: 'proof-api-ready-but-not-automatic',
      evidence: 'External proof objects can promote strategic ideas only after depth-stable, best-defense, counterfactual-gain gates pass. Automatic motif detection for prophylaxis, domination, fortress, and zugzwang remains future work.',
    },
    {
      area: 'Endgame brilliancies',
      status: 'weak-positive-coverage',
      evidence: 'Endgame negatives are tested, but the benchmark lacks expert-approved positive endgame brilliancies.',
    },
    {
      area: 'Coverage benchmark and recall blind-spot measurement',
      status: 'baseline-ready',
      evidence: `300 provisional candidates across quiet, strategic, endgame, defensive, sacrifice, and forcing categories now report benchmark coverage and subsystem failure reasons without claiming human-ground-truth recall. Current category coverage: quiet ${coverage.categories.quiet}%, strategic ${coverage.categories.strategic}%, endgame ${coverage.categories.endgame}%, defensive ${coverage.categories.defensive}%, sacrifice ${coverage.categories.sacrifice}%, forcing ${coverage.categories.forcing}%.`,
    },
  ]

  return {
    generatedAt: new Date().toISOString(),
    answer: {
      canFindAllKinds: false,
      currentBestAt: 'sound realized tactical sacrifices and conservative future-opportunity suggestions',
      mainWeakness: 'quiet, defensive, forcing non-sacrifice, purely strategic, and endgame brilliancies remain under-covered by current proof modeling',
    },
    aiIntegration: {
      stockfish: {
        immediateDetection: stockfishImmediate,
        futureOpportunityFinder: stockfishFuture,
        role: 'objective truth, move safety, centipawn loss, best defense, PV proof, and final verification',
      },
      maia: {
        immediateDetection: false,
        futureOpportunityFinder: maiaFuture,
        role: 'human-response modeling for likely opponent replies and practical future-opportunity probability',
      },
      verifierRequiresRealizedSacrifice,
      nonSacrificeProofGates,
      humanDifficultyEvidence,
      motifGoalEvidence,
      auditableEvidenceObject,
    },
    benchmarkEvidence: {
      reviewSample: {
        observed: review.observed,
        negatives: review.negatives,
        negativeFalsePositives: review.negativeFalsePositives,
        provisionalPositives: review.provisionalPositives,
        provisionalPositiveDetected: review.provisionalPositiveDetected,
        provisionalRecall: percent(review.provisionalPositiveDetected, review.provisionalPositives),
      },
      sacrificeChallenge: challengeSummary('benchmarks/challenge-observations.json'),
      nonSacrificeChallenge: challengeSummary('benchmarks/challenge-nonsacrifice-observations.json'),
      coverageBenchmark: coverage,
      productionReviewPack: production.selected,
    },
    matrix,
    nextAlgorithmicTargets: [
      'Extend quiet and forcing non-sacrifice proof so sourced quiet candidates are not rejected only because current PV proof is too narrow.',
      'Add automatic strategic, defensive, and endgame proof modeling so current coverage blind spots can improve without weakening precision gates.',
      'Add positive expert examples for quiet, positional, endgame, and future-opportunity categories.',
      'Keep current conservative gates until each new category has hard negative tests.',
    ],
  }
}

function markdown(report) {
  const matrix = report.matrix.map((row) => `| ${row.area} | ${row.status} | ${row.evidence.replaceAll('|', '/')} |`).join('\n')
  return `# Capability matrix\n\nGenerated: ${report.generatedAt}\n\n## Direct answer\n\nCan it find all kinds of brilliant moves? **${report.answer.canFindAllKinds ? 'Yes' : 'No'}**.\n\nCurrent strongest area: ${report.answer.currentBestAt}.\n\nMain weakness: ${report.answer.mainWeakness}.\n\n## AI integration\n\n- Stockfish immediate detection: ${report.aiIntegration.stockfish.immediateDetection ? 'yes' : 'no'}\n- Stockfish future-opportunity finder: ${report.aiIntegration.stockfish.futureOpportunityFinder ? 'yes' : 'no'}\n- Maia immediate detection: ${report.aiIntegration.maia.immediateDetection ? 'yes' : 'no'}\n- Maia future-opportunity finder: ${report.aiIntegration.maia.futureOpportunityFinder ? 'yes' : 'no'}\n- Non-sacrifice proof gates: ${report.aiIntegration.nonSacrificeProofGates ? 'yes' : 'no'}\n\n## Evidence\n\n- Review sample: ${report.benchmarkEvidence.reviewSample.negativeFalsePositives}/${report.benchmarkEvidence.reviewSample.negatives} negative false positives, ${report.benchmarkEvidence.reviewSample.provisionalPositiveDetected}/${report.benchmarkEvidence.reviewSample.provisionalPositives} provisional positives detected.\n- Sacrifice challenge: ${report.benchmarkEvidence.sacrificeChallenge.observed} observed, ${report.benchmarkEvidence.sacrificeChallenge.verified} verified, ${report.benchmarkEvidence.sacrificeChallenge.failed} failed.\n- Non-sacrifice challenge: ${report.benchmarkEvidence.nonSacrificeChallenge.observed} observed, ${report.benchmarkEvidence.nonSacrificeChallenge.verified} detector-verified, ${report.benchmarkEvidence.nonSacrificeChallenge.rejected} rejected, ${report.benchmarkEvidence.nonSacrificeChallenge.failed} failed.\n- Coverage benchmark: ${report.benchmarkEvidence.coverageBenchmark.candidates} provisional candidates, ${report.benchmarkEvidence.coverageBenchmark.detected} detected, ${report.benchmarkEvidence.coverageBenchmark.coverageRate}% coverage, failure reasons ${JSON.stringify(report.benchmarkEvidence.coverageBenchmark.failureReasons)}.\n\n## Capability table\n\n| Area | Status | Evidence |\n| --- | --- | --- |\n${matrix}\n\n## Next algorithmic targets\n\n${report.nextAlgorithmicTargets.map((item) => `- ${item}`).join('\n')}\n`
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const report = buildCapabilityMatrix()
  const outJson = process.argv[2] ?? 'benchmarks/capability-matrix.json'
  const outMd = process.argv[3] ?? 'benchmarks/CAPABILITY_MATRIX.md'
  fs.writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`)
  fs.writeFileSync(outMd, markdown(report))
  console.log(JSON.stringify({ outJson, outMd, canFindAllKinds: report.answer.canFindAllKinds, aiIntegration: report.aiIntegration, evidence: report.benchmarkEvidence }, null, 2))
}
