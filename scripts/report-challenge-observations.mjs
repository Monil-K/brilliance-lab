import fs from 'node:fs'

const inputPath = process.env.CHALLENGE_OUTPUT ?? 'benchmarks/challenge-observations.json'
const artifact = JSON.parse(fs.readFileSync(inputPath, 'utf8'))
const observations = artifact.observations ?? []

const hasFailure = (entry) => entry.depths.some((result) => result.error || result.failedMoves > 0)
const successful = observations.filter((entry) => !hasFailure(entry))
const verified = successful.filter((entry) => entry.depths.at(-1)?.predictedBrilliant)
const stable = successful.filter((entry) =>
  new Set(entry.depths.map((result) => result.predictedBrilliant)).size === 1
)
const changedToVerified = successful.filter((entry) =>
  !entry.depths[0]?.predictedBrilliant && entry.depths.at(-1)?.predictedBrilliant
)
const changedToRejected = successful.filter((entry) =>
  entry.depths[0]?.predictedBrilliant && !entry.depths.at(-1)?.predictedBrilliant
)

const themes = new Map()
for (const entry of successful) {
  for (const theme of entry.themes ?? []) {
    const metrics = themes.get(theme) ?? { observed: 0, verified: 0 }
    metrics.observed += 1
    if (entry.depths.at(-1)?.predictedBrilliant) metrics.verified += 1
    themes.set(theme, metrics)
  }
}

const report = {
  source: artifact.source,
  group: artifact.group,
  depths: artifact.depths,
  note: artifact.note,
  observed: observations.length,
  successful: successful.length,
  failed: observations.length - successful.length,
  finalDepthVerified: verified.length,
  finalDepthRejected: successful.length - verified.length,
  depthStable: stable.length,
  changedToVerified: changedToVerified.length,
  changedToRejected: changedToRejected.length,
  themeCoverage: themes.size,
  themes: Object.fromEntries([...themes.entries()].sort(([a], [b]) => a.localeCompare(b))),
  failures: observations.filter(hasFailure).map((entry) => ({
    id: entry.id,
    errors: entry.depths.filter((result) => result.error || result.failedMoves > 0).map((result) => ({ depth: result.depth, error: result.error })),
  })),
}

console.log(JSON.stringify(report, null, 2))
