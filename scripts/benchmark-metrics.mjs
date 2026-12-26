import { Chess } from 'chess.js'
const positiveOutcomes = new Set(['brilliant-now', 'future-opportunity'])

function divide(numerator, denominator) {
  return denominator === 0 ? null : numerator / denominator
}

export function wilsonInterval(successes, total, z = 1.96) {
  if (total === 0) return { low: null, high: null }
  const p = successes / total
  const denominator = 1 + z * z / total
  const center = (p + z * z / (2 * total)) / denominator
  const margin = z * Math.sqrt((p * (1 - p) + z * z / (4 * total)) / total) / denominator
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) }
}

function calibration(observations, truthById, bins = 10) {
  let brier = 0
  const buckets = Array.from({ length: bins }, () => ({ count: 0, confidence: 0, positives: 0 }))
  for (const observation of observations) {
    const truth = truthById.get(observation.id) ? 1 : 0
    brier += (observation.confidence - truth) ** 2
    const index = Math.min(bins - 1, Math.floor(observation.confidence * bins))
    const bucket = buckets[index]
    bucket.count += 1
    bucket.confidence += observation.confidence
    bucket.positives += truth
  }
  const ece = buckets.reduce((sum, bucket) => {
    if (!bucket.count) return sum
    return sum + bucket.count / observations.length * Math.abs(bucket.confidence / bucket.count - bucket.positives / bucket.count)
  }, 0)
  return { brier: brier / observations.length, expectedCalibrationError: ece, bins: buckets }
}

export function evaluateObservations(manifest, observations) {
  const locked = manifest.cases.filter((entry) => entry.split === 'locked')
  const lockedIds = new Set(locked.map((entry) => entry.id))
  if (lockedIds.size !== locked.length) throw new Error('Duplicate locked id')
  const byId = new Map(locked.map(r=>[r.id,r]))
  const ids = new Set()
  for (const observation of observations) {
    if (!lockedIds.has(observation.id)) throw new Error(`Observation references non-locked or unknown id: ${observation.id}`)
    if (ids.has(observation.id)) throw new Error(`Duplicate observation id: ${observation.id}`)
    if (typeof observation.predictedBrilliant !== 'boolean') throw new Error(`Missing boolean prediction for ${observation.id}`)
    if (!Number.isFinite(observation.confidence) || observation.confidence < 0 || observation.confidence > 1) throw new Error(`Invalid confidence for ${observation.id}`)
    if (!Array.isArray(observation.depths) || observation.depths.length < 2) throw new Error(`At least two depth observations are required for ${observation.id}`)
    if (new Set(observation.depths.map((entry) => entry.depth)).size !== observation.depths.length) throw new Error(`Duplicate engine depths for ${observation.id}`)
    if (observation.depths.some((entry) => !Number.isInteger(entry.depth) || typeof entry.predictedBrilliant !== 'boolean')) throw new Error(`Malformed depth evidence for ${observation.id}`)
    if (observation.depths.some((entry) => (entry.failedMoves ?? 0) > 0)) throw new Error(`Incomplete move coverage for ${observation.id}`)
    const subject = byId.get(observation.id)
    const deepest = observation.depths.reduce((a,b)=>a.depth>b.depth?a:b)
    if (observation.error || deepest.predictedBrilliant !== observation.predictedBrilliant ||
        deepest.move !== observation.predictedMove || observation.depths.some(d=>d.error || d.depth<=0)) {
      throw new Error('Inconsistent or failed observations for ' + observation.id)
    }
    if (subject.fen) {
      const board = new Chess(subject.fen)
      const legal = new Set(board.moves({verbose:true}).map(m=>m.lan))
      if (observation.fen && observation.fen !== subject.fen) throw new Error('Stale FEN for '+subject.id)
      for (const d of observation.depths) {
        if (d.failedMoves !== 0 || !Number.isInteger(d.analyzedMoves) || d.analyzedMoves < 0 ||
          (!board.isGameOver() && d.analyzedMoves === 0) || d.analyzedMoves > legal.size) {
          throw new Error('Incomplete move coverage for '+subject.id)
        }
        if ((d.move != null || d.predictedBrilliant) && !legal.has(d.move)) throw new Error('Illegal move for '+subject.id)
        if (subject.candidateMove && d.move !== subject.candidateMove) throw new Error('Wrong candidate for '+subject.id)
        if (d.predictedBrilliant && subject.expectedMove && d.move !== subject.expectedMove) throw new Error('Unadjudicated alternative for '+subject.id)
      }
    }
    ids.add(observation.id)
  }
  const missing = locked.filter((entry) => !ids.has(entry.id)).map((entry) => entry.id)
  if (missing.length) throw new Error(`Missing locked observations: ${missing.join(', ')}`)

  const truthById = new Map(locked.map((entry) => [entry.id, positiveOutcomes.has(entry.expectedOutcome)]))
  let truePositive = 0, trueNegative = 0, falsePositive = 0, falseNegative = 0
  let stable = 0
  let minimumDepth = Number.POSITIVE_INFINITY
  for (const observation of observations) {
    const truth = truthById.get(observation.id)
    if (truth && observation.predictedBrilliant) truePositive += 1
    else if (!truth && !observation.predictedBrilliant) trueNegative += 1
    else if (!truth && observation.predictedBrilliant) falsePositive += 1
    else falseNegative += 1
    if (observation.depths.every((entry) => entry.predictedBrilliant === observation.depths[0].predictedBrilliant && (!entry.predictedBrilliant || entry.move === observation.predictedMove))) stable += 1
    minimumDepth = Math.min(minimumDepth, ...observation.depths.map((entry) => entry.depth))
  }

  const positives = truePositive + falseNegative
  const negatives = trueNegative + falsePositive
  const precision = divide(truePositive, truePositive + falsePositive)
  const recall = divide(truePositive, positives)
  const falsePositiveRate = divide(falsePositive, negatives)
  const specificity = divide(trueNegative, negatives)
  const f1 = precision === null || recall === null || precision + recall === 0 ? null : 2 * precision * recall / (precision + recall)
  const stability = stable / observations.length
  const reviewed = locked.every(r=>r.evidence?.includes('two-independent-human-reviewers'))
  const evidenceSufficient = positives >= 100 && negatives >= 1000 && reviewed
    && !locked.some(r=>r.expectedOutcome==='future-opportunity')
  const depthFloorSatisfied = minimumDepth >= 15

  return {
    sample: { total: observations.length, positives, negatives, evidenceSufficient, minimumDepth, depthFloorSatisfied },
    confusion: { truePositive, trueNegative, falsePositive, falseNegative },
    metrics: {
      precision, recall, specificity, falsePositiveRate, f1, depthStability: stability,
      precision95: wilsonInterval(truePositive, truePositive + falsePositive),
      recall95: wilsonInterval(truePositive, positives),
      falsePositiveRate95: wilsonInterval(falsePositive, negatives),
      ...calibration(observations, truthById),
    },
    releaseAssessment: evidenceSufficient
      ? { evaluable: true, pass: depthFloorSatisfied && precision !== null && precision >= .95 && recall !== null && recall >= .80 && falsePositiveRate !== null && falsePositiveRate <= .01 && stability >= .98 }
      : { evaluable: false, pass: false, reason: 'Requires a separately scored detector sample with 100 reviewed positives and 1,000 reviewed negatives.' },
  }
}
