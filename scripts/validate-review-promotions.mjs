import fs from 'node:fs'
import path from 'node:path'

export const positiveLabels = new Set(['brilliant-now', 'future-opportunity'])
export const negativeLabels = new Set(['no-brilliance', 'not-brilliant'])
const allowedLabels = new Set([...positiveLabels, ...negativeLabels, 'reject'])

function flattenPack(pack) {
  return [
    ...(pack.positives ?? []).map((record) => ({ ...record, provisionalSide: 'positive' })),
    ...(pack.negatives ?? []).map((record) => ({ ...record, provisionalSide: 'negative' })),
  ]
}

function normalizeRecord(record) {
  const id = record.blindId ?? record.id
  const recordId = record.recordId ?? record.id
  return {
    id,
    recordId,
    provisionalSide: record.provisionalSide ?? (record.provisionalVerdict === 'candidate-positive' ? 'positive' : 'negative'),
    provisionalVerdict: record.provisionalVerdict ?? (record.provisionalSide === 'positive' ? 'candidate-positive' : 'candidate-negative'),
    category: record.category,
    fen: record.fen,
    move: record.move ?? null,
    source: record.source ?? null,
  }
}

export function loadReviewRecords(input) {
  const sessionRecords = Array.isArray(input.records)
    ? input.records.map(normalizeRecord)
    : flattenPack(input).map(normalizeRecord)
  for (const key of ['id','recordId']) {
    const ids = sessionRecords.map(r => r[key])
    if (ids.some(id => !id || typeof id !== 'string') || new Set(ids).size !== ids.length) {
      throw new Error('Missing or duplicate ' + key)
    }
  }
  return sessionRecords
}

export function parseJsonl(text) {
  return text.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line))
}

function okReview(review) {
  return review.qualifiedReviewer === true
    && review.stockfishVerified === true
    && Number(review.stockfishDepth) >= 15
    && review.pvDemonstratesIdea === true
    && review.duplicateExcluded === true
    && review.leakageExcluded === true
}

function sourceDescription(record) {
  if (record.source?.gameUrl) return record.source.gameUrl
  if (record.source?.file) return record.source.file
  if (record.source?.description) return record.source.description
  return JSON.stringify(record.source ?? {})
}

function manifestCase(record, review) {
  return {
    id: record.recordId,
    split: 'locked',
    category: review.motif || record.category,
    fen: record.fen,
    ...(record.move ? { expectedMove: record.move } : {}),
    expectedOutcome: review.label,
    source: sourceDescription(record),
    evidence: [
      'two-independent-human-reviewers',
      `motif:${review.motif}`,
      `stockfish-depth:${review.stockfishDepth}`,
      'duplicate-and-leakage-excluded',
      'research-baseline-frozen',
    ],
  }
}

export function promoteAgreedCases(packOrSession, reviewerA, reviewerB) {
  const records = new Map(loadReviewRecords(packOrSession).map((record) => [record.id, record]))
  for (const reviews of [reviewerA,reviewerB]) {
    const seen = new Set()
    for (const review of reviews) {
      if (!records.has(review.id)) throw new Error('Unknown review id ' + review.id)
      if (seen.has(review.id)) throw new Error('Duplicate review id ' + review.id)
      seen.add(review.id)
    }
  }
  const byA = new Map(reviewerA.map((review) => [review.id, review]))
  const byB = new Map(reviewerB.map((review) => [review.id, review]))
  const promoted = []
  const rejected = []
  const disputed = []
  const incomplete = []

  for (const record of records.values()) {
    const a = byA.get(record.id)
    const b = byB.get(record.id)
    if (!a || !b) {
      incomplete.push({ id: record.id, recordId: record.recordId, reason: 'missing-review' })
      continue
    }
    if (!a.label && !b.label) {
      incomplete.push({ id: record.id, recordId: record.recordId, reason: 'blank-review' })
      continue
    }
    if (!allowedLabels.has(a.label) || !allowedLabels.has(b.label)) {
      incomplete.push({ id: record.id, recordId: record.recordId, reason: 'invalid-label' })
      continue
    }
    if (!a.reviewer?.trim() || !b.reviewer?.trim() || a.reviewer.trim().toLowerCase() === b.reviewer.trim().toLowerCase()) {
      incomplete.push({ id: record.id, recordId: record.recordId, reason: 'reviewers-not-independent' })
      continue
    }
    if (a.label === 'reject' || b.label === 'reject') {
      rejected.push({ id: record.id, recordId: record.recordId, reason: 'reviewer-rejected' })
      continue
    }
    if (a.label !== b.label || a.motif !== b.motif) {
      disputed.push({ id: record.id, recordId: record.recordId, labels: [a.label, b.label], motifs: [a.motif, b.motif] })
      continue
    }
    if (!a.motif || !okReview(a) || !okReview(b)) {
      incomplete.push({ id: record.id, recordId: record.recordId, reason: 'promotion-gates-not-satisfied' })
      continue
    }
    promoted.push(manifestCase(record, a))
  }

  const positives = promoted.filter((entry) => positiveLabels.has(entry.expectedOutcome)).length
  const negatives = promoted.filter((entry) => negativeLabels.has(entry.expectedOutcome)).length
  return {
    summary: {
      reviewedCases: records.size,
      promoted: promoted.length,
      promotedPositives: positives,
      promotedNegatives: negatives,
      rejected: rejected.length,
      disputed: disputed.length,
      incomplete: incomplete.length,
      productionReadySample: positives >= 100 && negatives >= 1000,
    },
    promoted,
    rejected,
    disputed,
    incomplete,
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [packPath, reviewerAPath, reviewerBPath, outputPath = 'benchmarks/review/promoted-manifest-candidates.json'] = process.argv.slice(2)
  if (!packPath || !reviewerAPath || !reviewerBPath) {
    console.error('Usage: node scripts/validate-review-promotions.mjs PACK_OR_SESSION.json REVIEWER_A.jsonl REVIEWER_B.jsonl [OUTPUT.json]')
    process.exit(2)
  }
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'))
  const reviewerA = parseJsonl(fs.readFileSync(reviewerAPath, 'utf8'))
  const reviewerB = parseJsonl(fs.readFileSync(reviewerBPath, 'utf8'))
  const result = promoteAgreedCases(pack, reviewerA, reviewerB)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, `${JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), ...result }, null, 2)}\n`)
  console.log(JSON.stringify({ outputPath, ...result.summary }, null, 2))
  if (!result.summary.productionReadySample) process.exitCode = 1
}
