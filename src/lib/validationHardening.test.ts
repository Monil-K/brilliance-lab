import fs from 'node:fs'
import { Chess, type Move } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { assessBrilliance, verifyBrilliance, type BrillianceProof } from './brilliance'
import type { MoveAnalysis } from './labels'
import { brilliantOpportunityProbability, buildResponseSet, meetsVerifiedSetupThreshold, rankSetupMoves } from './planner'

const baseAnalysis: MoveAnalysis = {
  label: 'Best',
  loss: 0,
  bestMove: 'e2e7',
  bestScore: 100,
  playedScore: 100,
  depth: 18,
}

type Case = {
  name: string
  fen: string
  lan: string
  analysis?: Partial<MoveAnalysis>
  pv: string[]
  proof?: BrillianceProof
  human?: Array<{ move: string, probability: number }>
  expectedVerified: boolean
}

function moveFromLan(board: Chess, lan: string): Move {
  const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === lan)
  if (!move) throw new Error(`Missing legal move ${lan} in ${board.fen()}`)
  return move
}

function runCase(testCase: Case) {
  const board = new Chess(testCase.fen)
  const move = moveFromLan(board, testCase.lan)
  const analysis = { ...baseAnalysis, bestMove: testCase.lan, ...testCase.analysis }
  const raw = assessBrilliance(board, move, analysis)
  const full = verifyBrilliance(board, move, analysis, testCase.pv, {}, testCase.proof, testCase.human)
  return { raw, full }
}

const ablationCases: Case[] = [
  {
    name: 'realized rook sacrifice',
    fen: '7k/r7/8/8/8/8/4R3/6K1 w - - 0 1',
    lan: 'e2e7',
    pv: ['e2e7', 'a7e7'],
    expectedVerified: true,
  },
  {
    name: 'quiet tactic with PV proof',
    fen: '6k1/6pp/8/7q/8/8/4N3/6K1 w - - 0 1',
    lan: 'e2g3',
    pv: ['e2g3', 'h7h6', 'g3h5'],
    analysis: { depth: 18 },
    expectedVerified: true,
  },
  {
    name: 'strategic proof object with stable best defense',
    fen: '2k5/8/8/8/8/8/4K3/3R4 w - - 0 1',
    lan: 'd1d7',
    pv: ['d1d7'],
    proof: {
      category: 'strategic',
      motif: 'seventh-rank domination',
      goal: 'lock the enemy king and win after the best defensive setup',
      counterfactualGain: 140,
      bestDefenseSurvives: true,
      depthStable: true,
    },
    expectedVerified: true,
  },
  {
    name: 'declined spectacular rook offer',
    fen: '7k/r7/8/8/8/8/4R3/6K1 w - - 0 1',
    lan: 'e2e7',
    pv: ['e2e7', 'h8g8'],
    expectedVerified: false,
  },
  {
    name: 'ordinary queen follow-up after prior sacrifice',
    fen: '4r1k1/pp4pp/4pr2/3R4/3n4/2q4B/P1P1QPPP/5RK1 w - - 1 20',
    lan: 'e2e4',
    pv: ['e2e4', 'e6d5', 'e4e8', 'f6f8'],
    expectedVerified: false,
  },
  {
    name: 'high Maia difficulty ordinary development',
    fen: new Chess().fen(),
    lan: 'g1f3',
    pv: ['g1f3'],
    human: [{ move: 'e2e4', probability: 0.72 }, { move: 'g1f3', probability: 0.02 }],
    expectedVerified: false,
  },
  {
    name: 'unstable external endgame proof',
    fen: '8/8/8/8/8/4k3/4P3/4K3 w - - 0 1',
    lan: 'e1f1',
    pv: ['e1f1'],
    proof: {
      category: 'endgame',
      motif: 'opposition resource',
      goal: 'convert the pawn ending',
      counterfactualGain: 90,
      bestDefenseSurvives: true,
      depthStable: false,
    },
    expectedVerified: false,
  },
  {
    name: 'unsound sacrifice-looking move',
    fen: '7k/r7/8/8/8/8/4R3/6K1 w - - 0 1',
    lan: 'e2e7',
    pv: ['e2e7', 'a7e7'],
    analysis: { label: 'Mistake', loss: 180, playedScore: -80 },
    expectedVerified: false,
  },
]

describe('validation hardening sprint', () => {
  it('ablation shows proof gates remove raw false positives without losing the supported positives', () => {
    const rows = ablationCases.map((testCase) => ({ testCase, ...runCase(testCase) }))
    const rawFalsePositives = rows.filter(({ testCase, raw }) => !testCase.expectedVerified && raw.label === 'Brilliant').length
    const fullFalsePositives = rows.filter(({ testCase, full }) => !testCase.expectedVerified && full.verified).length
    const fullTruePositives = rows.filter(({ testCase, full }) => testCase.expectedVerified && full.verified).length
    const falseNegatives = rows.filter(({ testCase, full }) => testCase.expectedVerified && !full.verified).map(({ testCase }) => testCase.name)

    expect(rawFalsePositives).toBeGreaterThan(0)
    expect(fullFalsePositives).toBe(0)
    expect(fullTruePositives).toBe(ablationCases.filter((testCase) => testCase.expectedVerified).length)
    expect(falseNegatives).toEqual([])
    console.log(`Validation ablation: raw false positives=${rawFalsePositives}, full false positives=${fullFalsePositives}, full true positives=${fullTruePositives}/${ablationCases.filter((testCase) => testCase.expectedVerified).length}`)
  })

  it('resists targeted false-positive attacks against Maia, motifs, goals, sacrifices, and quiet moves', () => {
    const attacks = ablationCases.filter((testCase) => !testCase.expectedVerified)
    for (const attack of attacks) {
      const { full } = runCase(attack)
      expect(full.verified, attack.name).toBe(false)
      expect(full.evidence.verdict.verified, attack.name).toBe(false)
      if (attack.name.includes('Maia')) expect(full.evidence.human?.difficulty).toBeGreaterThan(80)
      if (attack.name.includes('declined')) expect(full.failure).toBe('unrealized-sacrifice')
      if (attack.name.includes('unstable')) expect(full.evidence.proof.depthStable).toBe(false)
    }
  })

  it('rejects near misses that satisfy most brilliance-looking conditions but fail one required proof gate', () => {
    const nearMisses: Case[] = [
      {
        name: 'exact best sacrifice with high human difficulty but no realized capture',
        fen: '7k/r7/8/8/8/8/4R3/6K1 w - - 0 1',
        lan: 'e2e7',
        pv: ['e2e7', 'h8g8'],
        human: [{ move: 'e2e7', probability: 0.01 }, { move: 'g1f3', probability: 0.7 }],
        expectedVerified: false,
      },
      {
        name: 'quiet exact best with the proving continuation removed',
        fen: '6k1/6pp/8/7q/8/8/4N3/6K1 w - - 0 1',
        lan: 'e2g3',
        pv: ['e2g3'],
        analysis: { depth: 18 },
        expectedVerified: false,
      },
      {
        name: 'strategic proof with insufficient counterfactual gain',
        fen: '2k5/8/8/8/8/8/4K3/3R4 w - - 0 1',
        lan: 'd1d7',
        pv: ['d1d7'],
        proof: {
          category: 'strategic',
          motif: 'seventh-rank domination',
          goal: 'lock the enemy king',
          counterfactualGain: 79,
          bestDefenseSurvives: true,
          depthStable: true,
        },
        expectedVerified: false,
      },
      {
        name: 'defensive relief without audited decisive conversion proof',
        fen: '2rr4/5pk1/p1Q1N1pp/1p4q1/3pP3/1B1P4/PPP3PP/6RK b - - 0 25',
        lan: 'f7e6',
        pv: ['f7e6', 'c6b7', 'g7h8', 'b7a6', 'g5e5', 'b3e6', 'c8c2', 'e6b3', 'c2b2', 'a6g6', 'e5g7', 'g6c6', 'b2d2', 'c6b5', 'd8f8', 'b5b6', 'd2d3', 'a2a4'],
        analysis: { depth: 15, bestScore: 277, playedScore: 277 },
        expectedVerified: false,
      },
    ]

    for (const nearMiss of nearMisses) expect(runCase(nearMiss).full.verified, nearMiss.name).toBe(false)
  })

  it('requires depth-stable and best-defense-resistant proof at every checked depth', () => {
    const board = new Chess('2k5/8/8/8/8/8/4K3/3R4 w - - 0 1')
    const move = moveFromLan(board, 'd1d7')
    const proof: BrillianceProof = {
      category: 'strategic',
      motif: 'seventh-rank domination',
      goal: 'lock the enemy king and win after best defense',
      counterfactualGain: 140,
      bestDefenseSurvives: true,
      depthStable: true,
    }

    for (const depth of [15, 18, 24, 32]) {
      const stable = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth }, [move.lan], {}, proof)
      const unstable = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth }, [move.lan], {}, { ...proof, depthStable: false })
      const noBestDefense = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth }, [move.lan], {}, { ...proof, bestDefenseSurvives: false })
      expect(stable.verified, `stable proof depth ${depth}`).toBe(true)
      expect(unstable.verified, `unstable proof depth ${depth}`).toBe(false)
      expect(noBestDefense.verified, `best-defense failed depth ${depth}`).toBe(false)
    }
  })

  it('keeps the future coach from advertising fake opportunities', () => {
    const fake = rankSetupMoves([
      { move: 'h2h4', evaluation: 80, setupBrilliance: 95, practicalPressure: 90, responses: [
        { move: 'g7g6', probability: 0.7, brilliance: 95, verifiedBrilliant: false, continuation: 'h4h5' },
        { move: 'a7a6', probability: 0.3, brilliance: 80, verifiedBrilliant: false, continuation: 'h4h5' },
      ] },
    ], 80, 30)[0]
    const real = rankSetupMoves([
      { move: 'h2h4', evaluation: 79, setupBrilliance: 70, practicalPressure: 80, responses: [
        { move: 'g7g6', probability: 0.65, brilliance: 90, verifiedBrilliant: true, continuation: 'h4h5' },
        { move: 'a7a6', probability: 0.35, brilliance: 40, verifiedBrilliant: false },
      ] },
    ], 80, 30)[0]

    expect(brilliantOpportunityProbability(fake.responses)).toBe(0)
    expect(meetsVerifiedSetupThreshold(fake, brilliantOpportunityProbability(fake.responses))).toBe(false)
    expect(brilliantOpportunityProbability(real.responses)).toBeGreaterThanOrEqual(50)
    expect(meetsVerifiedSetupThreshold(real, brilliantOpportunityProbability(real.responses))).toBe(true)
  })

  it('handles malformed Maia response probabilities and preserves planner invariants', () => {
    const responses = buildResponseSet([
      { move: 'e2e4', probability: 0, source: 'human' },
      { move: 'd2d4', probability: 10, source: 'human' },
      { move: 'd2d4', probability: 0.1, source: 'human' },
      { move: 'g1f3', probability: -5, source: 'human' },
    ], 'd2d4', ['c2c4'])

    expect(responses.every((response) => Number.isFinite(response.probability))).toBe(true)
    expect(responses.reduce((sum, response) => sum + response.probability, 0)).toBeCloseTo(.1)
    expect(new Set(responses.map((response) => response.move)).size).toBe(responses.length)
    expect(responses.find((response) => response.move === 'd2d4')?.source).toBe('engine')
  })

  it('property-checks verifier invariants across generated legal opening moves', () => {
    const rows = fs.readFileSync(new URL('../../public/data/lichess-openings.tsv', import.meta.url), 'utf8').trim().split('\n').slice(1, 81)
    let checked = 0
    for (const row of rows) {
      const epd = row.split('\t')[2]
      const board = new Chess(`${epd} 0 1`)
      if (board.isGameOver()) continue
      for (const move of board.moves({ verbose: true }).slice(0, 6)) {
        const loss = checked % 5 === 0 ? 26 : 0
        const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, loss, label: loss > 25 ? 'Good' : 'Best' }, [move.lan])
        expect(result.assessment.score).toBeGreaterThanOrEqual(0)
        expect(result.assessment.score).toBeLessThanOrEqual(100)
        expect(result.evidence.objective.loss).toBe(loss)
        expect(result.evidence.verdict.verified).toBe(result.verified)
        if (result.verified) {
          expect(result.assessment.label).toBe('Brilliant')
          expect(result.evidence.objective.sound).toBe(true)
          expect(result.evidence.proof.sacrificeRealized || result.evidence.proof.quietProof || result.evidence.proof.endgameProof || result.evidence.proof.externalProof).toBe(true)
        }
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(300)
  }, 120_000)
})
