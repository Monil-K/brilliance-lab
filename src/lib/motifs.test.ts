import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { detectMotifs, motifReasonSummary } from './motifs'

describe('motif and goal evidence', () => {
  it('detects quiet tactical threats and PV-proven material goals', () => {
    const board = new Chess('6k1/6pp/8/7q/8/8/4N3/6K1 w - - 0 1')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'e2g3')!
    const evidence = detectMotifs(board, move, ['e2g3', 'h7h6', 'g3h5'])

    expect(evidence.motifs).toContain('quiet tactical threat')
    expect(evidence.goal).toBe('win decisive material')
    expect(evidence.goalAchieved).toBe(true)
    expect(motifReasonSummary(evidence).join(' ')).toContain('Goal detected')
  })

  it('detects deflection-style capture motifs without making a label decision', () => {
    const board = new Chess('4r1k1/pp4pp/2n1pr2/3p4/8/2q4B/P1P1QPPP/3R1RK1 w - - 0 19')
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'd1d5')!
    const evidence = detectMotifs(board, move, ['d1d5', 'c6d4', 'e2e4', 'e6d5'])

    expect(evidence.motifs).toContain('forcing capture sequence')
    expect(evidence.goalAchieved).toBeTypeOf('boolean')
  })

  it('returns no achieved goal for unsupported ordinary moves', () => {
    const board = new Chess()
    const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === 'g1f3')!
    const evidence = detectMotifs(board, move, ['g1f3'])

    expect(evidence.goalAchieved).toBe(false)
    expect(evidence.goal).toBeNull()
  })
})
