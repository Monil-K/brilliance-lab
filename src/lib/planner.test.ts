import { describe, expect, it } from 'vitest'
import { brilliantOpportunityProbability, buildResponseSet, creativityLossBudget, meetsVerifiedSetupThreshold, mostLikelyVerifiedResponse, rankSetupMoves, selectSetup, withinEvaluationBudget } from './planner'

describe('opportunity planner', () => {
  it('maps creativity to a bounded 10-30 centipawn evaluation-loss budget', () => {
    expect(creativityLossBudget(-20)).toBe(10)
    expect(creativityLossBudget(0)).toBe(10)
    expect(creativityLossBudget(50)).toBe(20)
    expect(creativityLossBudget(100)).toBe(30)
    expect(creativityLossBudget(140)).toBe(30)
  })

  it('evaluates the complete candidate collection before applying the inclusive loss boundary', () => {
    const allLegalCandidates = [
      { move: 'a2a3', loss: 19 },
      { move: 'b2b3', loss: 20 },
      { move: 'c2c3', loss: 21 },
    ]
    expect(withinEvaluationBudget(allLegalCandidates, 20).map(({ move }) => move)).toEqual(['a2a3', 'b2b3'])
    expect(allLegalCandidates).toHaveLength(3)
  })

  it('reports only original response mass with a verified Brilliant classification', () => {
    expect(brilliantOpportunityProbability([
      { move: 'a7a6', probability: .2, brilliance: 59, verifiedBrilliant: false },
      { move: 'b7b6', probability: .3, brilliance: 60, verifiedBrilliant: true },
      { move: 'c7c6', probability: .1, brilliance: 90, verifiedBrilliant: true },
    ])).toBe(40)
    expect(brilliantOpportunityProbability([
      { move: 'a7a6', probability: 1, brilliance: 95, verifiedBrilliant: false },
    ])).toBe(0)
    expect(brilliantOpportunityProbability([])).toBe(0)
  })

  it('combines human, engine, and forcing defenses without duplicates or invented mass', () => {
    const responses = buildResponseSet([
      { move: 'e7e5', probability: .5, source: 'human' },
      { move: 'c7c5', probability: .3, source: 'human' },
    ], 'c7c5', ['d7d5', 'e7e5'])
    expect(responses.map(({ move }) => move)).toEqual(['c7c5', 'e7e5', 'd7d5'])
    expect(responses.find(({ move }) => move === 'c7c5')?.source).toBe('engine')
    expect(responses.reduce((sum, response) => sum + response.probability, 0)).toBeCloseTo(.8)
  })

  it('never presents an unverified continuation as the brilliance target', () => {
    const response = mostLikelyVerifiedResponse([
      { move: 'c6d4', probability: .7, brilliance: 44, verifiedBrilliant: false, continuation: 'e2e4' },
      { move: 'c6b4', probability: .3, brilliance: 72, verifiedBrilliant: true, continuation: 'e2e6' },
    ])
    expect(response?.move).toBe('c6b4')
    expect(response?.continuation).toBe('e2e6')
    expect(mostLikelyVerifiedResponse([
      { move: 'c6d4', probability: 1, brilliance: 44, verifiedBrilliant: false, continuation: 'e2e4' },
    ])).toBeUndefined()
  })

  it('ranks safe moves by expected brilliance and practical pressure', () => {
    const ranked = rankSetupMoves([
      { move: 'e2e4', evaluation: 80, setupBrilliance: 10, practicalPressure: 20, responses: [{ move: 'e7e5', probability: 1, brilliance: 10, verifiedBrilliant: false }] },
      { move: 'h2h4', evaluation: 78, setupBrilliance: 68, practicalPressure: 80, responses: [{ move: 'h7h5', probability: .4, brilliance: 90, verifiedBrilliant: true, continuation: 'g2g4' }, { move: 'g7g6', probability: .6, brilliance: 50, verifiedBrilliant: false }] },
    ], 80, 30)
    expect(ranked[0].move).toBe('h2h4')
    expect(ranked[0].expectedBrilliance).toBe(36)
  })

  it('rejects flashy candidates outside the evaluation budget', () => {
    const ranked = rankSetupMoves([
      { move: 'a2a4', evaluation: 40, setupBrilliance: 95, practicalPressure: 100, responses: [{ move: 'a7a5', probability: 1, brilliance: 100, verifiedBrilliant: true, continuation: 'b2b4' }] },
      { move: 'd2d4', evaluation: 75, setupBrilliance: 5, practicalPressure: 20, responses: [] },
    ], 80, 30)
    expect(ranked[0].move).toBe('d2d4')
    expect(ranked[1].safe).toBe(false)
  })

  it('requires a genuinely creative setup before advertising a verified future brilliance route', () => {
    const ordinary = rankSetupMoves([
      { move: 'd2d4', evaluation: 20, setupBrilliance: 8, practicalPressure: 60, responses: [{ move: 'c5d4', probability: .66, brilliance: 92, verifiedBrilliant: true, continuation: 'f3d4' }] },
    ], 20, 30)[0]
    expect(meetsVerifiedSetupThreshold(ordinary, 66)).toBe(false)

    const creative = rankSetupMoves([
      { move: 'h2h4', evaluation: 18, setupBrilliance: 62, practicalPressure: 72, responses: [{ move: 'g7g6', probability: .6, brilliance: 90, verifiedBrilliant: true, continuation: 'h4h5' }] },
    ], 20, 30)[0]
    // 0.60 × 90 = 54. The unexamined 40% cannot be assumed to succeed.
    expect(creative.expectedBrilliance).toBe(54)
    expect(meetsVerifiedSetupThreshold(creative, 60)).toBe(false)
    const supported = rankSetupMoves([{...creative, responses:[{...creative.responses[0], probability:.65}]}],20,30)[0]
    expect(meetsVerifiedSetupThreshold(supported, 65)).toBe(true)
  })
})

it('checks eligibility beyond the highest scoring setup and enforces budget', () => {
  const candidates = [
    {move:'e2e4', evaluation:60, setupBrilliance:55, practicalPressure:40, responses:[]},
    {move:'d2d4', evaluation:20, setupBrilliance:50, practicalPressure:40, responses:[
      {move:'d7d5', probability:.8, brilliance:80, verifiedBrilliant:true, continuation:'g1f3'},
    ]},
  ]
  expect(rankSetupMoves(candidates,60,60)[0].move).toBe('e2e4')
  expect(selectSetup(candidates,60,60)?.move).toBe('d2d4')
  expect(selectSetup(candidates,60,20)).toBeUndefined()
})

it('keeps the engine defense even with a one-reply limit and no human estimate', () => {
  const set = buildResponseSet([{move:'d7d5',probability:.9}], 'e7e5', [], 1)
  expect(set).toEqual([{move:'e7e5',probability:0,source:'engine'}])
  expect(brilliantOpportunityProbability(set.map(r => ({...r,verifiedBrilliant:true,brilliance:80})))).toBe(0)
})

it('allows a quiet setup only with a verified continuation against best defense within budget', () => {
  const reply = {move:'b2b3', source:'engine' as const, probability:0, brilliance:85,
    verifiedBrilliant:true, continuation:'a3a2'}
  const setup = {move:'e7c6', evaluation:0, setupBrilliance:39, practicalPressure:0, responses:[reply]}
  expect(selectSetup([setup], 0, 20)?.move).toBe('e7c6')
  expect(selectSetup([setup], 21, 20)).toBeUndefined()
  expect(selectSetup([{...setup, responses:[{...reply, source:'human', probability:1}]}], 0, 20)).toBeUndefined()
})
