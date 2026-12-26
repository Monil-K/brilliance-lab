import fs from 'node:fs'
import path from 'node:path'

const outputPath = process.argv[2] ?? 'benchmarks/review/production-review-pack.json'
const requested = { positives: 100, negatives: 1000 }

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function finalDepth(entry) {
  return entry.depths.at(-1)
}

function stable(entry) {
  return !entry.depths.some((depth) => depth.error || depth.failedMoves > 0)
    && new Set(entry.depths.map((depth) => depth.predictedBrilliant)).size === 1
}

function recordKey(record) {
  return `${record.fen.split(' ').slice(0, 4).join(' ')}|${record.move ?? record.candidateMove ?? record.expectedMove ?? ''}`
}

const challenge = readJson('benchmarks/challenge-observations.json')
const nonSacrifice = readJson('benchmarks/challenge-nonsacrifice-observations.json')
const chessbrah = readJson('benchmarks/review/chessbrah-speedrun-intake.json')
const manifest = readJson('benchmarks/manifest.json')

const positivePool = challenge.observations
  .filter((entry) => stable(entry) && finalDepth(entry)?.predictedBrilliant)
  .map((entry) => ({
    id: `lichess-${entry.id}`,
    status: 'needs-expert-review',
    provisionalVerdict: 'candidate-positive',
    category: 'verified-puzzle-sacrifice',
    fen: finalDepth(entry).positionFen,
    move: finalDepth(entry).candidateMove,
    source: {
      type: 'lichess-puzzle-cc0',
      gameUrl: entry.gameUrl,
      puzzleId: entry.id,
      rating: entry.rating,
      popularity: entry.popularity,
      themes: entry.themes,
    },
    detectorEvidence: {
      depths: entry.depths,
      reason: 'Detector verified a realized sacrifice candidate in a CC0 puzzle line. Expert review is still required before locking as truth.',
    },
  }))

function puzzleRecord(entry, idPrefix, category, reason, status = 'needs-expert-review') {
  return {
    id: `${idPrefix}-${entry.id}`,
    status,
    provisionalVerdict: 'candidate-negative',
    category,
    fen: finalDepth(entry).positionFen,
    move: finalDepth(entry).candidateMove,
    source: {
      type: 'lichess-puzzle-cc0',
      gameUrl: entry.gameUrl,
      puzzleId: entry.id,
      rating: entry.rating,
      popularity: entry.popularity,
      themes: entry.themes,
    },
    detectorEvidence: {
      depths: entry.depths,
      reason,
    },
  }
}

const negativePool = []
for (const record of chessbrah.records.filter((entry) => entry.verdict === 'candidate-negative')) {
  negativePool.push({
    id: `chessbrah-${record.id}`,
    status: 'needs-expert-review',
    provisionalVerdict: 'candidate-negative',
    category: 'annotated-mistake-or-blunder',
    fen: record.fen,
    move: record.move,
    san: record.san,
    source: record.source,
    detectorEvidence: {
      reason: 'Public annotated coaching PGN marks this move with a negative annotation. Expert review is still required before locking as truth.',
    },
  })
}
for (const entry of nonSacrifice.observations.filter((candidate) => stable(candidate) && !finalDepth(candidate)?.predictedBrilliant)) {
  negativePool.push(puzzleRecord(
    entry,
    'lichess-contrast',
    'detector-rejected-non-sacrifice-contrast',
    'Non-sacrifice-tagged contrast rejected by the detector at final depth. Expert review is still required before locking as truth.',
  ))
}
for (const entry of challenge.observations.filter((candidate) => stable(candidate) && !finalDepth(candidate)?.predictedBrilliant)) {
  negativePool.push(puzzleRecord(
    entry,
    'lichess-sacrifice-reject',
    'detector-rejected-sacrifice-candidate',
    'Sacrifice-tagged puzzle candidate rejected by the detector despite a stable final-depth verdict. Expert review is still required before locking as truth.',
  ))
}
for (const entry of nonSacrifice.observations.filter((candidate) => !stable(candidate) && !finalDepth(candidate)?.predictedBrilliant)) {
  negativePool.push(puzzleRecord(
    entry,
    'lichess-contrast-unstable',
    'detector-unstable-non-sacrifice-contrast',
    'Non-sacrifice-tagged contrast rejected at final depth but not depth-stable. Included only as a lower-confidence expert-review negative candidate.',
    'needs-expert-review-lower-confidence',
  ))
}
for (const entry of challenge.observations.filter((candidate) => !stable(candidate) && !finalDepth(candidate)?.predictedBrilliant)) {
  negativePool.push(puzzleRecord(
    entry,
    'lichess-sacrifice-unstable',
    'detector-unstable-sacrifice-candidate',
    'Sacrifice-tagged puzzle candidate rejected at final depth but not depth-stable. Included only as a lower-confidence expert-review negative candidate.',
    'needs-expert-review-lower-confidence',
  ))
}
for (const entry of manifest.cases.filter((candidate) => ['no-brilliance', 'not-brilliant'].includes(candidate.expectedOutcome))) {
  negativePool.push({
    id: `locked-${entry.id}`,
    status: 'locked-negative-baseline',
    provisionalVerdict: 'candidate-negative',
    category: entry.category,
    fen: entry.fen,
    move: entry.candidateMove ?? null,
    source: { type: 'locked-regression', description: entry.source },
    detectorEvidence: { reason: 'Already part of the locked negative regression benchmark.' },
  })
}

function unique(records) {
  const seen = new Set()
  const out = []
  for (const record of records) {
    const key = recordKey(record)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(record)
  }
  return out
}

function diversify(records, limit) {
  const selected = []
  const remaining = [...records]
  const categoryCounts = new Map()
  while (selected.length < limit && remaining.length) {
    remaining.sort((a, b) => {
      const ac = categoryCounts.get(a.category) ?? 0
      const bc = categoryCounts.get(b.category) ?? 0
      if (ac !== bc) return ac - bc
      return a.id.localeCompare(b.id)
    })
    const next = remaining.shift()
    selected.push(next)
    categoryCounts.set(next.category, (categoryCounts.get(next.category) ?? 0) + 1)
  }
  return selected
}

const positives = diversify(unique(positivePool), requested.positives)
const negatives = diversify(unique(negativePool), requested.negatives)
const pack = {
  version: 1,
  generatedAt: new Date().toISOString(),
  requested,
  selected: { positives: positives.length, negatives: negatives.length },
  shortage: {
    positives: Math.max(0, requested.positives - positives.length),
    negatives: Math.max(0, requested.negatives - negatives.length),
  },
  pools: {
    positiveCandidates: positivePool.length,
    negativeCandidates: negativePool.length,
  },
  note: 'This is a production review pack, not locked benchmark truth. A case may enter manifest.json only after the promotion policy in benchmarks/CORPUS_SCHEMA.md is satisfied, including independent expert review and deep engine verification. Lower-confidence negative entries may appear when detector depth stability is incomplete; reviewers must confirm or reject them explicitly.',
  positives,
  negatives,
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true })
fs.writeFileSync(outputPath, `${JSON.stringify(pack, null, 2)}\n`)
console.log(JSON.stringify({
  outputPath,
  selected: pack.selected,
  shortage: pack.shortage,
  pools: pack.pools,
  note: pack.note,
}, null, 2))
