import fs from 'node:fs'

const paths = {
  puzzleSample: 'benchmarks/lichess-puzzle-sample.json',
  sacrificeObservations: 'benchmarks/challenge-observations.json',
  nonSacrificeObservations: 'benchmarks/challenge-nonsacrifice-observations.json',
}

const categorySpecs = [
  {
    id: 'quiet',
    label: 'Quiet tactical',
    target: 50,
    sourceGroup: 'nonSacrificeContrasts',
    observationFile: paths.nonSacrificeObservations,
    match: (themes) => themes.includes('quietMove'),
  },
  {
    id: 'strategic',
    label: 'Strategic / positional',
    target: 50,
    sourceGroup: 'nonSacrificeContrasts',
    observationFile: paths.nonSacrificeObservations,
    match: (themes) => themes.some((theme) => ['advantage', 'advancedPawn', 'zugzwang', 'clearance', 'interference', 'trappedPiece'].includes(theme)),
  },
  {
    id: 'endgame',
    label: 'Endgame',
    target: 50,
    sourceGroup: 'nonSacrificeContrasts',
    observationFile: paths.nonSacrificeObservations,
    match: (themes) => themes.some((theme) => theme.endsWith('Endgame') || theme === 'endgame' || theme === 'promotion' || theme === 'advancedPawn'),
  },
  {
    id: 'defensive',
    label: 'Defensive',
    target: 50,
    sourceGroup: 'nonSacrificeContrasts',
    observationFile: paths.nonSacrificeObservations,
    match: (themes) => themes.includes('defensiveMove'),
  },
  {
    id: 'sacrifice',
    label: 'Sacrifice',
    target: 50,
    sourceGroup: 'sacrificeCandidates',
    observationFile: paths.sacrificeObservations,
    match: (themes) => themes.includes('sacrifice'),
  },
  {
    id: 'forcing',
    label: 'Forcing tactical',
    target: 50,
    sourceGroup: 'nonSacrificeContrasts',
    observationFile: paths.nonSacrificeObservations,
    match: (themes) => themes.some((theme) => ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'deflection', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'attraction', 'intermezzo', 'clearance', 'interference', 'capturingDefender'].includes(theme)),
  },
]

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function pct(numerator, denominator) {
  return denominator ? Math.round(numerator / denominator * 1000) / 10 : 0
}

function latestDepth(observation) {
  return observation.depths?.at(-1) ?? null
}

function hasEngineFailure(observation) {
  return Boolean(observation.depths?.some((depth) => depth.error || depth.failedMoves > 0))
}

function isStable(observation) {
  const depths = observation.depths ?? []
  if (depths.length === 0 || hasEngineFailure(observation)) return false
  return new Set(depths.map((depth) => Boolean(depth.predictedBrilliant))).size === 1
}

function failureReason(observation) {
  const depths = observation.depths ?? []
  if (depths.length === 0) return 'missing-observation'
  if (hasEngineFailure(observation)) return 'engine-failed'
  if (!isStable(observation)) return 'depth-unstable'
  if (!latestDepth(observation)?.predictedBrilliant) return 'verifier-rejected'
  return null
}

function categoryBlindSpot(spec, observation) {
  const generic = failureReason(observation)
  if (generic && generic !== 'verifier-rejected') return generic
  if (latestDepth(observation)?.predictedBrilliant) return null
  if (spec.id === 'quiet') return 'quiet-pv-proof-missing'
  if (spec.id === 'strategic') return 'strategic-proof-not-modeled'
  if (spec.id === 'endgame') return 'endgame-proof-not-modeled'
  if (spec.id === 'defensive') return 'defensive-resource-proof-not-modeled'
  if (spec.id === 'forcing') return 'forcing-non-sacrifice-proof-missing'
  if (spec.id === 'sacrifice') return 'sacrifice-proof-or-score-gate-not-met'
  return generic
}

function summarizeCases(cases) {
  const detected = cases.filter((entry) => entry.detected).length
  const stable = cases.filter((entry) => entry.depthStable).length
  const engineFailures = cases.filter((entry) => entry.failureReason === 'engine-failed').length
  const reasons = Object.fromEntries([...new Set(cases.map((entry) => entry.failureReason).filter(Boolean))]
    .sort()
    .map((reason) => [reason, cases.filter((entry) => entry.failureReason === reason).length]))
  return {
    candidates: cases.length,
    detected,
    rejected: cases.length - detected - engineFailures,
    engineFailures,
    coverageRate: pct(detected, cases.length),
    depthStable: stable,
    depthStabilityRate: pct(stable, cases.length),
    failureReasons: reasons,
  }
}

function selectCases(sample, observationsByFile, spec) {
  const observations = observationsByFile.get(spec.observationFile)
  const byId = new Map((observations.observations ?? []).map((entry) => [entry.id, entry]))
  const candidates = (sample[spec.sourceGroup] ?? [])
    .filter((entry) => spec.match(entry.themes ?? []))
    .filter((entry) => byId.has(entry.id))
    .slice(0, spec.target)

  return candidates.map((source) => {
    const observation = byId.get(source.id)
    const finalDepth = latestDepth(observation)
    const detected = Boolean(finalDepth?.predictedBrilliant)
    const reason = detected ? null : categoryBlindSpot(spec, observation)
    return {
      id: source.id,
      category: spec.id,
      fen: finalDepth?.positionFen ?? null,
      move: finalDepth?.candidateMove ?? null,
      source: source.gameUrl,
      sourceLabel: (source.themes ?? []).join(','),
      expectedIdea: (source.themes ?? []).filter((theme) => !['short', 'long', 'veryLong', 'master', 'masterVsMaster'].includes(theme)).join(', '),
      confidence: source.popularity ?? null,
      detected,
      verified: detected,
      depthStable: isStable(observation),
      failureReason: reason,
      depths: (observation.depths ?? []).map((depth) => ({
        depth: depth.depth,
        predictedBrilliant: Boolean(depth.predictedBrilliant),
        score: depth.score ?? 0,
        confidence: depth.confidence ?? 0,
        error: depth.error ?? null,
      })),
    }
  })
}

export function buildCoverageBenchmark() {
  const sample = readJson(paths.puzzleSample)
  const observationsByFile = new Map([
    [paths.sacrificeObservations, readJson(paths.sacrificeObservations)],
    [paths.nonSacrificeObservations, readJson(paths.nonSacrificeObservations)],
  ])
  const categories = Object.fromEntries(categorySpecs.map((spec) => {
    const cases = selectCases(sample, observationsByFile, spec)
    return [spec.id, {
      label: spec.label,
      target: spec.target,
      sourceGroup: spec.sourceGroup,
      status: cases.length >= spec.target ? 'target-met' : 'shortage',
      summary: summarizeCases(cases),
      cases,
    }]
  }))
  const allCases = Object.values(categories).flatMap((category) => category.cases)
  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    status: Object.values(categories).every((category) => category.status === 'target-met') ? 'PASS' : 'ATTENTION_NEEDED',
    note: 'Computational candidate coverage benchmark, not independent human-ground-truth recall. Coverage means verifier detection of sourced candidate moves under existing proof gates.',
    source: {
      puzzleSample: paths.puzzleSample,
      sacrificeObservations: paths.sacrificeObservations,
      nonSacrificeObservations: paths.nonSacrificeObservations,
    },
    categories,
    distinctPuzzles: summarizeCases([...new Map(allCases.map(c=>[c.id,c])).values()]),
    totals: {
      candidates: allCases.length,
      detected: allCases.filter((entry) => entry.detected).length,
      coverageRate: pct(allCases.filter((entry) => entry.detected).length, allCases.length),
      depthStable: allCases.filter((entry) => entry.depthStable).length,
      depthStabilityRate: pct(allCases.filter((entry) => entry.depthStable).length, allCases.length),
      engineFailures: allCases.filter((entry) => entry.failureReason === 'engine-failed').length,
      failureReasons: summarizeCases(allCases).failureReasons,
    },
    nextUse: 'Use category failure reasons to decide where to improve verifier recall while preserving false-positive gates.',
  }
  return report
}

function markdown(report) {
  const rows = Object.entries(report.categories).map(([_id, category]) => `| ${category.label} | ${category.summary.candidates} | ${category.summary.detected} | ${category.summary.coverageRate}% | ${category.summary.depthStable} | ${category.summary.depthStabilityRate}% | ${JSON.stringify(category.summary.failureReasons)} |`).join('\n')
  return `# Brilliance coverage benchmark\n\nGenerated: ${report.generatedAt}\n\nStatus: **${report.status}**\n\n${report.note}\n\n## Category coverage\n\n| Category | Candidates | Detected | Coverage | Depth-stable | Stability | Main failure reasons |\n| --- | ---: | ---: | ---: | ---: | ---: | --- |\n${rows}\n\n## Totals\n\n- Unique puzzles: ${report.distinctPuzzles.detected} detected out of ${report.distinctPuzzles.candidates}\n- Category entries: ${report.totals.candidates}\n- Detected: ${report.totals.detected}\n- Coverage rate: ${report.totals.coverageRate}%\n- Depth-stable: ${report.totals.depthStable}\n- Depth stability rate: ${report.totals.depthStabilityRate}%\n- Engine failures: ${report.totals.engineFailures}\n- Failure reasons: ${JSON.stringify(report.totals.failureReasons)}\n\n## Interpretation\n\nThis benchmark measures provisional coverage over sourced candidate moves. It must not be reported as human-ground-truth recall until independent reviewers validate the candidates.\n`
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const enforce = process.argv.includes('--enforce')
  const positional = process.argv.slice(2).filter(arg => arg !== '--enforce')
  const outJson = positional[0] ?? 'benchmarks/coverage-benchmark.json'
  const outMd = positional[1] ?? 'benchmarks/COVERAGE_BENCHMARK.md'
  const report = buildCoverageBenchmark()
  fs.writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`)
  fs.writeFileSync(outMd, markdown(report))
  console.log(JSON.stringify({ status: report.status, outJson, outMd, totals: report.totals, categories: Object.fromEntries(Object.entries(report.categories).map(([id, category]) => [id, category.summary])) }, null, 2))
  if (enforce && report.status !== 'PASS') process.exit(1)
}
