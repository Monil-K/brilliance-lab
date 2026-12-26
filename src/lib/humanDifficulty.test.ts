import { describe, expect, it } from 'vitest'
import { combinesObjectiveAndHumanDifficulty, humanDifficultyEvidence, humanDiscoveryDifficulty, humanResponsePressure, probabilityForMove } from './humanDifficulty'

describe('human discovery difficulty', () => {
  const predictions = [
    { move: 'e2e4', probability: 0.72 },
    { move: 'g1f3', probability: 0.18 },
    { move: 'b1c3', probability: 0.04 },
  ]

  it('converts Maia probabilities into supporting difficulty evidence without judging correctness', () => {
    expect(probabilityForMove(predictions, 'e2e4')).toBe(0.72)
    expect(humanDiscoveryDifficulty(0.72)).toBeLessThan(20)
    expect(humanDiscoveryDifficulty(0.02)).toBeGreaterThan(80)

    const evidence = humanDifficultyEvidence(predictions, 'b1c3')
    expect(evidence.band).toBe('very-difficult')
    expect(evidence.surpriseGap).toBeCloseTo(0.68)
    expect(evidence.reason).toContain('Maia estimates')
  })

  it('treats missing Maia candidates as very difficult but only as supporting evidence', () => {
    const evidence = humanDifficultyEvidence(predictions, 'h2h4')
    expect(evidence.probability).toBe(0)
    expect(evidence.difficulty).toBe(100)
    expect(evidence.reason).toContain('supporting evidence')
  })

  it('measures practical response pressure from the most likely human response', () => {
    expect(humanResponsePressure(predictions)).toBe(28)
    expect(humanResponsePressure([])).toBe(100)
  })

  it('combines objective evidence more heavily than human surprise', () => {
    expect(combinesObjectiveAndHumanDifficulty(90, 100)).toBe(93)
    expect(combinesObjectiveAndHumanDifficulty(20, 100)).toBe(44)
  })
})
