import type { HumanMovePrediction } from './maia'

export type HumanDifficultyEvidence = {
  move: string
  probability: number
  topProbability: number
  surpriseGap: number
  difficulty: number
  band: 'obvious' | 'natural' | 'findable' | 'difficult' | 'very-difficult'
  reason: string
}

export function probabilityForMove(predictions: HumanMovePrediction[], move: string): number {
  return Math.max(0, Math.min(1, predictions.find((candidate) => candidate.move === move)?.probability ?? 0))
}

export function humanDiscoveryDifficulty(probability: number): number {
  const bounded = Math.max(0, Math.min(1, probability))
  return Math.round((1 - Math.sqrt(bounded)) * 100)
}

function difficultyBand(score: number): HumanDifficultyEvidence['band'] {
  if (score < 15) return 'obvious'
  if (score < 35) return 'natural'
  if (score < 60) return 'findable'
  if (score < 80) return 'difficult'
  return 'very-difficult'
}

export function humanDifficultyEvidence(predictions: HumanMovePrediction[], move: string): HumanDifficultyEvidence {
  const probability = probabilityForMove(predictions, move)
  const topProbability = Math.max(0, ...predictions.map((candidate) => candidate.probability))
  const difficulty = humanDiscoveryDifficulty(probability)
  const surpriseGap = Math.max(0, Math.round((topProbability - probability) * 1000) / 1000)
  const band = difficultyBand(difficulty)
  const reason = probability === 0
    ? 'Maia did not include this move among likely human choices, so it is treated as highly non-obvious supporting evidence.'
    : `Maia estimates ${(probability * 100).toFixed(1)}% human probability, classified as ${band} supporting evidence.`
  return { move, probability, topProbability, surpriseGap, difficulty, band, reason }
}

export function humanResponsePressure(predictions: HumanMovePrediction[]): number {
  const topProbability = Math.max(0, ...predictions.map((candidate) => candidate.probability))
  return Math.round((1 - Math.min(1, topProbability)) * 100)
}

export function combinesObjectiveAndHumanDifficulty(objectiveScore: number, difficulty: number): number {
  const objective = Math.max(0, Math.min(100, objectiveScore))
  const human = Math.max(0, Math.min(100, difficulty))
  return Math.round(objective * 0.7 + human * 0.3)
}
