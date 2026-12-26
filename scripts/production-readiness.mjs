import { observationIdentity } from './observation-identity.mjs'
import fs from 'node:fs'
import { evaluateObservations } from './benchmark-metrics.mjs'

const manifest = JSON.parse(fs.readFileSync(new URL('../benchmarks/manifest.json', import.meta.url), 'utf8'))
const locked = manifest.cases.filter((entry) => entry.split === 'locked')
const positives = locked.filter((entry) => ['brilliant-now', 'future-opportunity'].includes(entry.expectedOutcome))
const negatives = locked.filter((entry) => ['no-brilliance', 'not-brilliant'].includes(entry.expectedOutcome))
const categories = new Set(locked.map((entry) => entry.category))
const historicalPositives = positives.filter((entry) => !/fixture|constructed/i.test(entry.source))
const observationUrl = process.env.BENCHMARK_OBSERVATIONS ?? new URL('../benchmarks/observations.json', import.meta.url)
const challengeUrl = new URL('../benchmarks/lichess-puzzle-sample.json', import.meta.url)
let challengeCases = 0
if (fs.existsSync(challengeUrl)) {
  const challenge = JSON.parse(fs.readFileSync(challengeUrl, 'utf8'))
  challengeCases = (challenge.sacrificeCandidates?.length ?? 0) + (challenge.nonSacrificeContrasts?.length ?? 0)
}
let current = false
let measurement = null
let measurementError = null
if (fs.existsSync(observationUrl)) {
  try {
    const data = JSON.parse(fs.readFileSync(observationUrl, 'utf8'))
    current = !!data.identity && data.identity === observationIdentity(locked, data.provenance?.depths, new URL('./generate-benchmark-observations.mjs', import.meta.url))
    measurement = evaluateObservations(manifest, data.observations ?? data)
  } catch (error) {
    measurementError = error instanceof Error ? error.message : String(error)
  }
}

const gates = [
  { id: 'current-engine-evidence', actual: current, required: true, pass: current },
  { id: 'independent-review', actual: locked.filter(r=>r.evidence?.includes('two-independent-human-reviewers')).length,
    required: locked.length, pass: locked.length > 0 && locked.every(r=>r.evidence?.includes('two-independent-human-reviewers')) },
  { id: 'public-challenge-corpus', actual: challengeCases, required: 1500, pass: challengeCases >= 1500, scope: 'structural-only' },
  { id: 'positive-corpus', actual: positives.length, required: 100, pass: positives.length >= 100 },
  { id: 'negative-corpus', actual: negatives.length, required: 1000, pass: negatives.length >= 1000 },
  { id: 'motif-coverage', actual: categories.size, required: 10, pass: categories.size >= 10 },
  { id: 'sourced-positives', actual: historicalPositives.length, required: 100, pass: historicalPositives.length >= 100 },
  { id: 'multi-depth-observations', actual: measurement?.sample.total ?? 0, required: locked.length, pass: measurement?.sample.total === locked.length },
  { id: 'statistical-quality', actual: measurement?.releaseAssessment.pass ?? false, required: true, pass: measurement?.releaseAssessment.pass === true },
]
const ready = gates.every((gate) => gate.pass)
const report = {
  status: ready ? 'PRODUCTION_CANDIDATE' : 'NOT_PRODUCTION_READY',
  generatedAt: new Date().toISOString(),
  lockedCases: locked.length,
  gates,
  measurement,
  measurementError,
  note: 'Production requires both sufficient expert-reviewed samples and executable precision, recall, false-positive, calibration, confidence-interval, and depth-stability evidence.',
  challengeNote: 'The public puzzle challenge corpus measures legal replay and structural sacrifice-proof coverage only. It is not expert brilliance ground truth and does not contribute to precision or recall.',
}

console.log(JSON.stringify(report, null, 2))
if (process.argv.includes('--enforce') && !ready) process.exit(1)
