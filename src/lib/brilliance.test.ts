import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { assessBrilliance, principalVariationProvesEndgameResource, principalVariationProvesForcingTactic, principalVariationProvesQuietTactic, principalVariationProvesStrategicResource, principalVariationRealizesSacrifice, verifyBrilliance } from './brilliance'
import type { MoveAnalysis } from './labels'

const baseAnalysis: MoveAnalysis = {
  label: 'Best', loss: 0, bestMove: 'e2e7', bestScore: 100, playedScore: 100, depth: 11,
}

function rookOffer() {
  const board = new Chess('7k/r7/8/8/8/8/4R3/6K1 w - - 0 1')
  const move = board.move('Re7')
  board.undo()
  return { board, move }
}

describe('brilliance assessment', () => {
  it('promotes a sound apparent rook sacrifice', () => {
    const { board, move } = rookOffer()
    const result = assessBrilliance(board, move, baseAnalysis)
    expect(result.label).toBe('Brilliant')
    expect(result.score).toBeGreaterThanOrEqual(60)
    expect(result.reasons.join(' ')).toContain('rook')
  })

  it('rejects the same sacrifice when the engine shows it is unsound', () => {
    const { board, move } = rookOffer()
    const result = assessBrilliance(board, move, { ...baseAnalysis, label: 'Mistake', loss: 180 })
    expect(result.label).toBeNull()
  })

  it('requires the engine principal variation to realize the offered rook sacrifice', () => {
    const { board, move } = rookOffer()
    expect(principalVariationRealizesSacrifice(board, move, ['e2e7', 'a7e7'])).toBe(true)
    expect(principalVariationRealizesSacrifice(board, move, ['e2e7', 'h8g8'])).toBe(false)
    expect(principalVariationRealizesSacrifice(board, move, [])).toBe(false)
  })

  it('tracks the offered piece when the best defense initially declines it', () => {
    const board = new Chess('1r2k1r1/pbppnp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3RR1K1 w - - 0 20')
    const move = board.move('Rxe7+')
    board.undo()
    const pv = ['e1e7', 'e8d8', 'e7d7', 'd8c8', 'd7d8', 'c8d8']
    expect(principalVariationRealizesSacrifice(board, move, pv)).toBe(true)
  })

  it('central verification rejects a scored sacrifice that the principal variation declines', () => {
    const { board, move } = rookOffer()
    const result = verifyBrilliance(board, move, baseAnalysis, ['e2e7', 'h8g8'])
    expect(result.assessment.label).toBe('Brilliant')
    expect(result.verified).toBe(false)
    expect(result.failure).toBe('unrealized-sacrifice')
  })

  it('central verification accepts only a classifier pass with a realized sacrifice', () => {
    const { board, move } = rookOffer()
    const result = verifyBrilliance(board, move, baseAnalysis, ['e2e7', 'a7e7'])
    expect(result.verified).toBe(true)
    expect(result.failure).toBeNull()
  })

  it('recognizes a sound move that deliberately exposes a different piece', () => {
    const board = new Chess('3r3k/8/8/8/8/8/3R4/K2Q4 w - - 0 1')
    const move = board.move('Rc2')
    board.undo()
    const analysis = { ...baseAnalysis, bestMove: move.lan }
    const result = verifyBrilliance(board, move, analysis, ['d2c2', 'd8d1'])

    expect(result.verified).toBe(true)
    expect(result.assessment.reasons.join(' ')).toContain('queen')
    expect(result.assessment.reasons.join(' ')).toContain('deeper tactical idea')
  })

  it('rejects an exposed different piece when the principal variation does not take it', () => {
    const board = new Chess('3r3k/8/8/8/8/8/3R4/K2Q4 w - - 0 1')
    const move = board.move('Rc2')
    board.undo()
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan }, ['d2c2', 'h8g8'])

    expect(result.assessment.label).toBe('Brilliant')
    expect(result.verified).toBe(false)
    expect(result.failure).toBe('unrealized-sacrifice')
  })

  it('does not award sacrifice credit when only a pinned attacker attacks the destination', () => {
    const board = new Chess('4k3/4n3/8/8/8/8/8/K1R1R3 w - - 0 1')
    const move = board.move('Rc8+')
    board.undo()

    const result = assessBrilliance(board, move, baseAnalysis)

    expect(result.label).not.toBe('Brilliant')
    expect(result.reasons.join(' ')).not.toContain('Offers a rook')
  })

  it('supports stricter configurable brilliance thresholds', () => {
    const { board, move } = rookOffer()
    const baseline = assessBrilliance(board, move, baseAnalysis).score
    const result = assessBrilliance(board, move, baseAnalysis, {
      brilliantThreshold: baseline + 1,
      greatThreshold: 100,
    })
    expect(result.score).toBe(baseline)
    expect(result.label).toBeNull()
  })

  it('includes a move exactly on the configured threshold and excludes one point above it', () => {
    const { board, move } = rookOffer()
    const score = assessBrilliance(board, move, baseAnalysis).score
    expect(assessBrilliance(board, move, baseAnalysis, {
      brilliantThreshold: score,
      greatThreshold: 100,
    }).label).toBe('Brilliant')
    expect(assessBrilliance(board, move, baseAnalysis, {
      brilliantThreshold: score + 1,
      greatThreshold: 100,
    }).label).toBeNull()
  })

  it('never calls ordinary non-sacrificing moves brilliant across diverse positions', () => {
    const positions = [
      new Chess().fen(),
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      'r1bq1rk1/ppp2ppp/2np1n2/4p3/4P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
      'r1bq1rk1/pp2bppp/2nppn2/2p5/2P1P3/2NP1N2/PP2BPPP/R1BQ1RK1 w - - 0 8',
      '8/8/8/8/8/4k3/4P3/4K3 w - - 0 1',
      '8/8/8/8/8/4k3/4P3/R3K3 w Q - 0 1',
      '8/8/8/8/8/4k3/4P3/Q3K3 w - - 0 1',
    ]
    let checked = 0

    for (const fen of positions) {
      const board = new Chess(fen)
      for (const move of board.moves({ verbose: true })) {
        const after = new Chess(fen)
        after.move({ from: move.from, to: move.to, promotion: move.promotion })
        const legalCapture = after.moves({ verbose: true }).some((reply) => reply.to === move.to && Boolean(reply.captured))
        const movedValue = ({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const)[move.piece]
        const capturedValue = move.captured ? ({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const)[move.captured] : 0
        if (legalCapture && movedValue - capturedValue >= 2) continue
        const result = assessBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan })
        expect(result.label, `${fen} ${move.lan}`).not.toBe('Brilliant')
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  it('rejects every unsound legal move across diverse game phases', () => {
    const positions = [
      new Chess().fen(),
      'r1bq1rk1/ppp2ppp/2np1n2/4p3/4P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
      '1r2k1r1/pbppnp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3RR1K1 w - - 0 20',
      '8/8/8/8/8/4k3/4P3/R3K3 w Q - 0 1',
    ]
    let checked = 0

    for (const fen of positions) {
      const board = new Chess(fen)
      for (const move of board.moves({ verbose: true })) {
        const result = assessBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, loss: 26, label: 'Good' })
        expect(result.label, `${fen} ${move.lan}`).not.toBe('Brilliant')
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(75)
  }, 15_000)

  it('separates the real Rxd5 sacrifice from the ordinary Qe4 follow-up in the reported game', () => {
    const rookPosition = new Chess('4r1k1/pp4pp/2n1pr2/3p4/8/2q4B/P1P1QPPP/3R1RK1 w - - 0 19')
    const rookMove = rookPosition.moves({ verbose: true }).find((move) => move.lan === 'd1d5')!
    const rook = verifyBrilliance(rookPosition, rookMove, { ...baseAnalysis, bestMove: 'd1d5' }, [
      'd1d5', 'c6d4', 'e2e4', 'e6d5', 'e4e8', 'f6f8',
    ])
    expect(rook.verified).toBe(true)

    const queenPosition = new Chess('4r1k1/pp4pp/4pr2/3R4/3n4/2q4B/P1P1QPPP/5RK1 w - - 1 20')
    const queenMove = queenPosition.moves({ verbose: true }).find((move) => move.lan === 'e2e4')!
    const queen = verifyBrilliance(queenPosition, queenMove, { ...baseAnalysis, bestMove: 'e2e4' }, [
      'e2e4', 'e6d5', 'e4e8', 'f6f8',
    ])
    expect(queen.verified).toBe(false)
    expect(queen.assessment.label).not.toBe('Brilliant')
  })

  it('promotes an exact-best realized borderline deflection sacrifice from the review intake', () => {
    const board = new Chess('r1bqr1k1/ppp1p1bp/2n2pp1/3pN2n/3P1P2/2PBP3/PP1N2PP/R1BQ1RK1 w - - 0 10')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e5g6')!
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: 'e5g6' }, [
      'e5g6', 'e7e5', 'g6h4', 'h5f4', 'e3f4', 'f6f5', 'h4f5', 'c8f5', 'd3f5',
    ])

    expect(result.verified).toBe(true)
    expect(result.assessment.label).toBe('Brilliant')
    expect(result.assessment.reasons.join(' ')).toContain('borderline brilliant sacrifice')
  })

  it('does not promote borderline sacrifices without exact-best soundness', () => {
    const board = new Chess('r1bqr1k1/ppp1p1bp/2n2pp1/3pN2n/3P1P2/2PBP3/PP1N2PP/R1BQ1RK1 w - - 0 10')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e5g6')!
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: 'e5g6', loss: 20 }, [
      'e5g6', 'e7e5', 'g6h4', 'h5f4', 'e3f4', 'f6f5', 'h4f5', 'c8f5', 'd3f5',
    ])

    expect(result.verified).toBe(false)
    expect(result.assessment.label).not.toBe('Brilliant')
  })

  it('can verify an endgame promotion race resource when the principal variation proves a decisive conversion', () => {
    const board = new Chess('8/8/2p2p2/p4P1p/Pk5P/3K2P1/8/8 b - - 2 39')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'c6c5')!
    const pv = ['c6c5', 'd3e2', 'c5c4', 'g3g4', 'h5g4', 'h4h5', 'c4c3', 'h5h6', 'c3c2', 'e2d2', 'b4b3', 'h6h7', 'b3b2', 'd2e2', 'c2c1q']

    expect(principalVariationProvesEndgameResource(board, move, pv)).toBe(true)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16, bestScore: 328, playedScore: 328 }, pv)

    expect(result.verified).toBe(true)
    expect(result.assessment.label).toBe('Brilliant')
    expect(result.assessment.reasons.join(' ')).toContain('Verified endgame brilliance')
    expect(result.evidence.proof.endgameProof).toBe(true)
  })

  it('does not call an endgame idea brilliant when the proving continuation is truncated before the conversion appears', () => {
    const board = new Chess('8/8/2p2p2/p4P1p/Pk5P/3K2P1/8/8 b - - 2 39')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'c6c5')!
    const pv = ['c6c5', 'd3e2', 'c5c4']

    expect(principalVariationProvesEndgameResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16, bestScore: 328, playedScore: 328 }, pv)

    expect(result.verified).toBe(false)
    expect(result.evidence.proof.endgameProof).toBe(false)
  })

  it('can verify an endgame conversion when an exact-best no-offer line wins decisive material by force', () => {
    const board = new Chess('6k1/5p2/4p3/P1B5/2P4P/4Pnp1/Rb2r3/5K2 w - - 0 34')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'f1e2')!
    const pv = ['f1e2', 'g3g2', 'e3e4', 'f3d4', 'e2f2', 'g8h7']

    expect(principalVariationProvesEndgameResource(board, move, pv)).toBe(true)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 513, playedScore: 513 }, pv)

    expect(result.verified).toBe(true)
    expect(result.assessment.reasons.join(' ')).toContain('Verified endgame brilliance')
    expect(result.evidence.proof.endgameProof).toBe(true)
  })

  it('does not treat a move-only endgame mate principal variation as sufficient proof by itself', () => {
    const board = new Chess('8/3B2pp/p5k1/6P1/1ppp1K2/8/1P6/8 w - - 0 39')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd7e8')!
    const pv = ['d7e8']

    expect(principalVariationProvesEndgameResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 99_900, playedScore: 99_900 }, pv)

    expect(result.verified).toBe(false)
    expect(result.failure).toBe('classifier')
    expect(result.evidence.proof.endgameProof).toBe(false)
  })

  it('does not describe an immediate mating move as a quiet move in its audit reasons', () => {
    const board = new Chess('8/3B2pp/p5k1/6P1/1ppp1K2/8/1P6/8 w - - 0 39')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd7e8')!

    const result = assessBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 99_900, playedScore: 99_900 })

    expect(result.reasons).toContain('Forces checkmate')
    expect(result.reasons).not.toContain('Uses a difficult quiet move rather than an obvious capture or check')
  })

  it('does not broaden endgame proof to offered-material lines that only convert later', () => {
    const board = new Chess('8/8/4Kpp1/7p/3N2kP/8/8/8 b - - 3 62')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'g6g5')!
    const pv = ['g6g5', 'd4e2', 'h5h4', 'e6d6', 'h4h3', 'd6e5']

    expect(principalVariationProvesEndgameResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 544, playedScore: 544 }, pv)

    expect(result.verified).toBe(false)
    expect(result.evidence.proof.endgameProof).toBe(false)
  })

  it('can verify a non-endgame defensive conversion resource when the exact-best move relieves pressure and wins material by force', () => {
    const board = new Chess('5kr1/pp3p1p/1q2pBb1/1B1p4/P7/5P2/1P5P/2Q1K1rR w K - 1 22')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'h1g1')!
    const pv = ['h1g1', 'b6d4', 'c1c7', 'd4d1', 'e1d1']

    expect(principalVariationProvesStrategicResource(board, move, pv)).toBe(true)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 318, playedScore: 318 }, pv)

    expect(result.verified).toBe(true)
    expect(result.assessment.reasons.join(' ')).toContain('Verified strategic brilliance')
    expect(result.evidence.proof.strategicProof).toBe(true)
  })

  it('does not call a non-endgame conversion brilliant without the demonstrated defensive relief signal', () => {
    const board = new Chess('6k1/4p1bp/6p1/1p1pP3/qPpPp3/2P1P3/Q2B1KPP/8 w - - 3 24')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'a2a4')!
    const pv = ['a2a4', 'b5a4', 'b4b5', 'a4a3', 'd2c1', 'a3a2', 'c1b2', 'g7f8']

    expect(principalVariationProvesStrategicResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 148, playedScore: 148 }, pv)

    expect(result.verified).toBe(false)
    expect(result.evidence.proof.strategicProof).toBe(false)
  })

  it('does not invent defensive brilliance from a quiet relief line when the audited PV never proves a decisive conversion', () => {
    const board = new Chess('r1bq1r2/2p2B1k/pb1p1pnp/1p2p2Q/1P2P2N/P1PP1N2/5PPP/R4RK1 b - - 0 17')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'g6f4')!
    const pv = ['g6f4', 'f7g6', 'h7g7', 'h4f5', 'c8f5', 'h5f5', 'f4g6', 'a3a4', 'b5a4', 'a1a4', 'd8c8', 'f5c8', 'a8c8', 'a4a1']

    expect(principalVariationProvesStrategicResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 374, playedScore: 374 }, pv)

    expect(result.verified).toBe(false)
    expect(result.failure).toBe('classifier')
    expect(result.evidence.proof.quietProof).toBe(false)
    expect(result.evidence.proof.strategicProof).toBe(false)
    expect(result.assessment.reasons).toContain('Uses a difficult quiet move rather than an obvious capture or check')
  })

  it('does not invent defensive brilliance from a relief-heavy exact-best line when the audited PV only preserves or wins too little material', () => {
    const board = new Chess('2rr4/5pk1/p1Q1N1pp/1p4q1/3pP3/1B1P4/PPP3PP/6RK b - - 0 25')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'f7e6')!
    const pv = ['f7e6', 'c6b7', 'g7h8', 'b7a6', 'g5e5', 'b3e6', 'c8c2', 'e6b3', 'c2b2', 'a6g6', 'e5g7', 'g6c6', 'b2d2', 'c6b5', 'd8f8', 'b5b6', 'd2d3', 'a2a4']

    expect(principalVariationProvesStrategicResource(board, move, pv)).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 15, bestScore: 277, playedScore: 277 }, pv)

    expect(result.verified).toBe(false)
    expect(result.failure).toBe('classifier')
    expect(result.evidence.proof.strategicProof).toBe(false)
    expect(result.evidence.goal.type).toBe('convert material advantage')
  })

  it('can verify a forcing non-sacrifice tactic when the principal variation proves a fork or mating sequence', () => {
    const board = new Chess('6k1/5p1p/4p3/4q3/3n4/2Q3P1/PP1N1P1P/6K1 b - - 3 37')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd4e2')!
    const pv = ['d4e2', 'g1f1', 'e2c3']

    expect(principalVariationProvesForcingTactic(board, move, pv)).toBe(true)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16, bestScore: 200, playedScore: 200 }, pv)

    expect(result.verified).toBe(true)
    expect(result.assessment.label).toBe('Brilliant')
    expect(result.assessment.reasons.join(' ')).toContain('Verified forcing-tactic brilliance')
    expect(result.evidence.proof.forcingProof).toBe(true)
    expect(result.evidence.goal.achieved).toBe(true)
  })

  it('does not call a forcing line brilliant when the proving continuation is truncated', () => {
    const board = new Chess('6k1/5p1p/4p3/4q3/3n4/2Q3P1/PP1N1P1P/6K1 b - - 3 37')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd4e2')!

    expect(principalVariationProvesForcingTactic(board, move, ['d4e2', 'g1f1'])).toBe(false)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16, bestScore: 200, playedScore: 200 }, ['d4e2', 'g1f1'])

    expect(result.verified).toBe(false)
    expect(result.evidence.proof.forcingProof).toBe(false)
  })

  it('can verify a quiet tactical resource only when the principal variation proves the hidden gain', () => {
    const board = new Chess('6k1/6pp/8/7q/8/8/4N3/6K1 w - - 0 1')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e2g3')!
    const pv = ['e2g3', 'h7h6', 'g3h5']

    expect(principalVariationProvesQuietTactic(board, move, pv)).toBe(true)
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16 }, pv)

    expect(result.verified).toBe(true)
    expect(result.assessment.label).toBe('Brilliant')
    expect(result.assessment.reasons.join(' ')).toContain('Verified quiet-tactic brilliance')
    expect(result.evidence.objective.exactBest).toBe(true)
    expect(result.evidence.proof.quietProof).toBe(true)
    expect(result.evidence.goal.achieved).toBe(true)
    expect(result.evidence.motifs.motifs).toContain('quiet tactical threat')
  })

  it('keeps human difficulty as auditable support rather than a verifier override', () => {
    const board = new Chess()
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'g1f3')!
    const result = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 18 }, [move.lan], {}, undefined, [
      { move: 'e2e4', probability: 0.72 },
      { move: 'g1f3', probability: 0.02 },
    ])

    expect(result.verified).toBe(false)
    expect(result.evidence.human?.difficulty).toBeGreaterThan(80)
    expect(result.evidence.verdict.verified).toBe(false)
    expect(result.evidence.verdict.failure).toBe('classifier')
  })

  it('does not call a quiet idea brilliant when proof is absent or shallow', () => {
    const board = new Chess('6k1/6pp/8/7q/8/8/4N3/6K1 w - - 0 1')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e2g3')!

    const noProof = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 16 }, ['e2g3'])
    const shallow = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 9 }, ['e2g3', 'h7h6', 'g3h5'])

    expect(noProof.verified).toBe(false)
    expect(noProof.failure).toBe('classifier')
    expect(shallow.verified).toBe(false)
    expect(shallow.failure).toBe('classifier')
  })

  it('supports external strategic proof without weakening the default classifier', () => {
    const board = new Chess('2k5/8/8/8/8/8/4K3/3R4 w - - 0 1')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd1d7')!
    const unproved = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 18 }, [move.lan])
    const proved = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 18 }, [move.lan], {}, {
      category: 'strategic',
      motif: 'seventh-rank domination',
      goal: 'lock the enemy king and win after the best defensive setup',
      counterfactualGain: 140,
      bestDefenseSurvives: true,
      depthStable: true,
    })

    expect(unproved.verified).toBe(false)
    expect(proved.verified).toBe(true)
    expect(proved.assessment.reasons.join(' ')).toContain('seventh-rank domination')
  })

  it('requires stable best-defense evidence before accepting an endgame proof object', () => {
    const board = new Chess('8/8/8/8/8/4k3/4P3/4K3 w - - 0 1')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e1f1')!
    const unstable = verifyBrilliance(board, move, { ...baseAnalysis, bestMove: move.lan, depth: 18 }, [move.lan], {}, {
      category: 'endgame',
      motif: 'opposition resource',
      goal: 'convert the pawn ending',
      counterfactualGain: 90,
      bestDefenseSurvives: true,
      depthStable: false,
    })

    expect(unstable.verified).toBe(false)
    expect(unstable.assessment.label).not.toBe('Brilliant')
  })
})

it('rejects a delayed routine knight exchange as sacrifice evidence', () => {
  const board = new Chess('r1bq1rk1/pp2bppp/2nppn2/2p5/2P1P3/2NP1N2/PP2BPPP/R1BQ1RK1 w - - 0 8')
  board.move('d4')
  board.move('cxd4')
  const move = board.move('Nxd4')
  board.undo()
  const pv = ['f3d4','d6d5','e4d5','e6d5','c1e3','c6d4','e3d4']
  expect(principalVariationRealizesSacrifice(board,move,pv)).toBe(false)
  expect(verifyBrilliance(board,move,{...baseAnalysis,bestMove:move.lan},pv).verified).toBe(false)
})
