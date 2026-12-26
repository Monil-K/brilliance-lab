import fs from 'node:fs'
import path from 'node:path'
import { loadReviewRecords, parseJsonl, positiveLabels, negativeLabels, promoteAgreedCases } from './validate-review-promotions.mjs'

function pct(numerator, denominator) {
  return denominator ? Math.round((numerator / denominator) * 10000) / 100 : 0
}

function classifyLabel(label) {
  if (positiveLabels.has(label)) return 'positive'
  if (negativeLabels.has(label)) return 'negative'
  return 'other'
}

function pairedReviews(records, reviewerA, reviewerB) {
  const byA = new Map(reviewerA.map((review) => [review.id, review]))
  const byB = new Map(reviewerB.map((review) => [review.id, review]))
  return records.map((record) => ({ record, a: byA.get(record.id) ?? null, b: byB.get(record.id) ?? null }))
}

function reviewerAgreement(rows) {
  const validPairs = rows.filter(({ a, b }) => a && b && a.reviewer && b.reviewer)
  const usableLabelPairs = validPairs.filter(({ a, b }) => a.label && b.label)
  const usableBinaryPairs = usableLabelPairs.filter(({ a, b }) => classifyLabel(a.label) !== 'other' && classifyLabel(b.label) !== 'other')
  const exactLabel = usableLabelPairs.filter(({ a, b }) => a.label === b.label).length
  const exactMotif = usableLabelPairs.filter(({ a, b }) => a.label === b.label && a.motif === b.motif).length
  const binaryAgree = usableBinaryPairs.filter(({ a, b }) => classifyLabel(a.label) === classifyLabel(b.label)).length
  const aPositive = usableBinaryPairs.filter(({ a }) => classifyLabel(a.label) === 'positive').length
  const bPositive = usableBinaryPairs.filter(({ b }) => classifyLabel(b.label) === 'positive').length
  const n = usableBinaryPairs.length
  const po = n ? binaryAgree / n : 0
  const pYesA = n ? aPositive / n : 0
  const pYesB = n ? bPositive / n : 0
  const pNoA = 1 - pYesA
  const pNoB = 1 - pYesB
  const pe = pYesA * pYesB + pNoA * pNoB
  const kappa = n && pe !== 1 ? Math.round(((po - pe) / (1 - pe)) * 10000) / 10000 : null
  return {
    pairedCases: validPairs.length,
    usableLabelPairs: usableLabelPairs.length,
    usableBinaryPairs: usableBinaryPairs.length,
    exactLabelAgreement: pct(exactLabel, usableLabelPairs.length),
    exactMotifAgreement: pct(exactMotif, usableLabelPairs.length),
    binaryAgreement: pct(binaryAgree, usableBinaryPairs.length),
    cohenKappaBinary: kappa,
  }
}

function confusionMetrics(records, promoted, predictions) {
  const promotedByRecordId = new Map(promoted.map((entry) => [entry.id, entry]))
  let tp = 0
  let fp = 0
  let fn = 0
  let tn = 0
  const byCategory = new Map()
  for (const record of records) {
    const promotedCase = promotedByRecordId.get(record.recordId)
    if (!promotedCase) continue
    const humanSide = classifyLabel(promotedCase.expectedOutcome)
    if (humanSide === 'other') continue
    const prediction = predictions.get(record.recordId)
    if (!prediction) continue
    const systemSide = prediction.predictedBrilliant ? 'positive' : 'negative'
    if (systemSide === 'positive' && humanSide === 'positive') tp += 1
    else if (systemSide === 'positive' && humanSide === 'negative') fp += 1
    else if (systemSide === 'negative' && humanSide === 'positive') fn += 1
    else if (systemSide === 'negative' && humanSide === 'negative') tn += 1
    const group = byCategory.get(record.category) ?? { category: record.category, tp: 0, fp: 0, fn: 0, tn: 0 }
    if (systemSide === 'positive' && humanSide === 'positive') group.tp += 1
    else if (systemSide === 'positive' && humanSide === 'negative') group.fp += 1
    else if (systemSide === 'negative' && humanSide === 'positive') group.fn += 1
    else if (systemSide === 'negative' && humanSide === 'negative') group.tn += 1
    byCategory.set(record.category, group)
  }
  const precision = tp + fp ? tp / (tp + fp) : null
  const recall = tp + fn ? tp / (tp + fn) : null
  const f1 = precision !== null && recall !== null && precision + recall ? (2 * precision * recall) / (precision + recall) : null
  const format = (value) => value === null ? null : Math.round(value * 10000) / 10000
  const stratified = [...byCategory.values()].sort((a, b) => a.category.localeCompare(b.category)).map((row) => {
    const p = row.tp + row.fp ? row.tp / (row.tp + row.fp) : null
    const r = row.tp + row.fn ? row.tp / (row.tp + row.fn) : null
    const rowF1 = p !== null && r !== null && p + r ? (2 * p * r) / (p + r) : null
    return { ...row, precision: format(p), recall: format(r), f1: format(rowF1), support: row.tp + row.fp + row.fn + row.tn }
  })
  return {
    eligibleCases: tp + fp + fn + tn,
    tp,
    fp,
    fn,
    tn,
    precision: format(precision),
    recall: format(recall),
    f1: format(f1),
    categoryResults: stratified,
  }
}

export function analyzeReviewMetrics(packOrSession, reviewerA, reviewerB, run) {
  const records = loadReviewRecords(packOrSession)
  const promotion = promoteAgreedCases(packOrSession, reviewerA, reviewerB)
  const agreement = reviewerAgreement(pairedReviews(records, reviewerA, reviewerB))
  const predictions = new Map()
  if (run) {
    const expected = new Map(records.map(r => [r.recordId,r]))
    if (!run.revision || !run.task || !['classification','path'].includes(run.task)) throw new Error('Missing prediction provenance')
    for (const entry of run.predictions) {
      const record = expected.get(entry.recordId)
      if (!record || predictions.has(entry.recordId) || entry.fen !== record.fen || entry.move !== record.move
          || typeof entry.predictedBrilliant !== 'boolean' || entry.error) throw new Error('Invalid prediction for ' + entry.recordId)
      predictions.set(record.recordId,entry)
    }
    if (predictions.size !== records.length) throw new Error('Incomplete prediction run')
  }
  const eligible = promotion.promoted.filter(p => run?.task === 'path'
    ? ['future-opportunity','no-brilliance'].includes(p.expectedOutcome)
    : ['brilliant-now','not-brilliant'].includes(p.expectedOutcome))
  const metrics = confusionMetrics(records, eligible, predictions)
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    researchBaselineCommit: packOrSession.researchBaselineCommit ?? '781bde4',
    predictionRevision: run?.revision ?? null,
    task: run?.task ?? null,
    finalMetricsReady: !!run && metrics.tp + metrics.fn >= 100 && metrics.tn + metrics.fp >= 1000,
    note: 'Only recorded predictions for the same position, move and task can be compared with qualified consensus. Selection labels are excluded.',
    promotionSummary: promotion.summary,
    blocked: {
      incomplete: promotion.incomplete.length,
      disputed: promotion.disputed.length,
      rejected: promotion.rejected.length,
    },
    reviewerAgreement: agreement,
    confusion: metrics,
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [packPath, reviewerAPath, reviewerBPath, outputPath = 'benchmarks/review/human-review/metrics.json', runPath] = process.argv.slice(2)
  if (!packPath || !reviewerAPath || !reviewerBPath) {
    console.error('Usage: node scripts/review-metrics.mjs PACK_OR_SESSION.json REVIEWER_A.jsonl REVIEWER_B.jsonl [OUTPUT.json] [PREDICTIONS.json]')
    process.exit(2)
  }
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'))
  const reviewerA = parseJsonl(fs.readFileSync(reviewerAPath, 'utf8'))
  const reviewerB = parseJsonl(fs.readFileSync(reviewerBPath, 'utf8'))
  const result = analyzeReviewMetrics(pack, reviewerA, reviewerB, runPath ? JSON.parse(fs.readFileSync(runPath,'utf8')) : undefined)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`)
  console.log(JSON.stringify({ outputPath, finalMetricsReady: result.finalMetricsReady, promotionSummary: result.promotionSummary, reviewerAgreement: result.reviewerAgreement, confusion: result.confusion }, null, 2))
  if (!result.finalMetricsReady) process.exitCode = 1
}
