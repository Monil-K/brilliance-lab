export type FutureResponse = {
  move: string
  probability: number
  brilliance: number
  verifiedBrilliant: boolean
  continuation?: string
  source?: 'human' | 'engine' | 'forcing'
}

export type ResponseSeed = Pick<FutureResponse, 'move' | 'probability' | 'source'>

export type SetupCandidate = {
  move: string
  evaluation: number
  setupBrilliance: number
  practicalPressure: number
  responses: FutureResponse[]
}

export type RankedSetup = SetupCandidate & {
  expectedBrilliance: number
  setupScore: number
  safe: boolean
}

export function creativityLossBudget(creativity: number): number {
  const bounded = Math.max(0, Math.min(100, creativity))
  return Math.round(10 + bounded * 0.2)
}

export function withinEvaluationBudget<T extends { loss: number }>(candidates: T[], maxLoss: number): T[] {
  return candidates.filter((candidate) => candidate.loss <= maxLoss)
}

export function brilliantOpportunityProbability(responses: FutureResponse[]): number {
  const brilliantMass = responses
    .filter((response) => response.verifiedBrilliant)
    .reduce((sum, response) => sum + Math.max(0, response.probability), 0)
  return Math.min(100, brilliantMass * 100)
}

export function mostLikelyVerifiedResponse(responses: FutureResponse[]): FutureResponse | undefined {
  return responses
    .filter((response) => response.verifiedBrilliant && Boolean(response.continuation))
    .sort((a, b) => Number(b.source === 'engine') - Number(a.source === 'engine') || b.probability - a.probability)[0]
}

export function buildResponseSet(human: ResponseSeed[], engineMove?: string, forcingMoves: string[] = [], limit = 5): ResponseSeed[] {
  const merged = new Map<string, ResponseSeed>()
  const add = (seed: ResponseSeed) => {
    const existing = merged.get(seed.move)
    if (existing) {
      existing.probability = Math.max(existing.probability, seed.probability)
      if (seed.source === 'engine') existing.source = 'engine'
      return
    }
    merged.set(seed.move, { ...seed })
  }
  human.filter(r => Number.isFinite(r.probability) && r.probability >= 0 && r.probability <= 1)
    .slice(0, 3).forEach((response) => add({ ...response, source: 'human' }))
  if (engineMove) add({ move: engineMove, probability: 0, source: 'engine' })
  forcingMoves.slice(0, 2).forEach((move) => add({ move, probability: 0, source: 'forcing' }))
  // Defensive coverage is mandatory, but adds no fabricated probability mass.
  return [...merged.values()].sort((a, b) => Number(b.source === 'engine') - Number(a.source === 'engine')
    || b.probability - a.probability).slice(0, Math.max(1, limit))
}

export function rankSetupMoves(candidates: SetupCandidate[], bestEvaluation: number, maxLoss = 30): RankedSetup[] {
  return candidates
    .map((candidate) => {
      const probabilityMass = candidate.responses.reduce((sum, response) => sum + Math.max(0, response.probability), 0)
      const expectedBrilliance = probabilityMass === 0 ? 0 : candidate.responses.reduce(
        (sum, response) => sum + (response.verifiedBrilliant
          ? Math.max(0, response.probability) * Math.max(0, Math.min(100, response.brilliance))
          : 0),
        0,
      )
      const evaluationLoss = Math.max(0, bestEvaluation - candidate.evaluation)
      const safe = evaluationLoss <= maxLoss
      const gameStrength = Math.max(0, 100 - evaluationLoss * (100 / Math.max(1, maxLoss)))
      const setupScore = safe
        ? 0.45 * gameStrength
          + 0.25 * expectedBrilliance
          + 0.15 * Math.max(0, Math.min(100, candidate.practicalPressure))
          + 0.15 * Math.max(0, Math.min(100, candidate.setupBrilliance))
        : Number.NEGATIVE_INFINITY
      return { ...candidate, expectedBrilliance, setupScore, safe }
    })
    .sort((a, b) => b.setupScore - a.setupScore)
}

export function meetsVerifiedSetupThreshold(candidate: RankedSetup | null | undefined, opportunityProbability: number): boolean {
  return Boolean(candidate
    && candidate.safe
    && (candidate.responses.some(r => r.source === 'engine' && r.verifiedBrilliant && r.continuation)
      || (candidate.setupBrilliance >= 45 && opportunityProbability >= 50 && candidate.expectedBrilliance >= 55))
    && mostLikelyVerifiedResponse(candidate.responses))
}

export function selectSetup(candidates: SetupCandidate[], bestEvaluation: number, budget: number) {
  return rankSetupMoves(candidates, bestEvaluation, budget)
    .find(candidate => meetsVerifiedSetupThreshold(candidate, brilliantOpportunityProbability(candidate.responses)))
}
