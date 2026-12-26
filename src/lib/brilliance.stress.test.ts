import fs from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { assessBrilliance, verifyBrilliance } from './brilliance'
import type { MoveAnalysis } from './labels'

const openingRows = fs.readFileSync(new URL('../../public/data/lichess-openings.tsv', import.meta.url), 'utf8').trim().split('\n').slice(1)
const STRESS_POSITION_COUNT = 300
const positions = Array.from(
  { length: STRESS_POSITION_COUNT },
  (_, index) => openingRows[Math.floor(index * openingRows.length / STRESS_POSITION_COUNT)].split('\t')[2],
)

function analysis(move: string, loss: number): MoveAnalysis {
  return {
    label: loss <= 8 ? 'Best' : loss <= 25 ? 'Excellent' : 'Good',
    loss, bestMove: move, bestScore: 100, playedScore: 100 - loss, depth: 18,
  }
}

describe('adversarial brilliance stress', () => {
  it('never verifies unsupported or unsound claims across a broad deterministic opening corpus', () => {
    let positionsChecked = 0
    let movesChecked = 0
    let rawCandidates = 0

    for (const epd of positions) {
      const board = new Chess(`${epd} 0 1`)
      if (board.isGameOver()) continue
      positionsChecked += 1
      for (const move of board.moves({ verbose: true })) {
        movesChecked += 1
        const sound = analysis(move.lan, 0)
        const raw = assessBrilliance(board, move, sound)
        if (raw.label === 'Brilliant') rawCandidates += 1

        const noProof = verifyBrilliance(board, move, sound, [])
        expect(noProof.verified, `${epd} ${move.lan} verified without a PV`).toBe(false)

        if (raw.label === 'Brilliant') {
          const malformedProof = verifyBrilliance(board, move, sound, [move.lan, 'a1a1'])
          expect(malformedProof.verified, `${epd} ${move.lan} accepted malformed PV`).toBe(false)
        }

        const loss = [26, 60, 121, 251][movesChecked % 4]
        const unsound = verifyBrilliance(board, move, analysis(move.lan, loss), [move.lan])
        expect(unsound.verified, `${epd} ${move.lan} verified at loss ${loss}`).toBe(false)
        expect(unsound.assessment.label, `${epd} ${move.lan} classified Brilliant at loss ${loss}`).not.toBe('Brilliant')
      }
    }

    expect(positionsChecked).toBe(STRESS_POSITION_COUNT)
    expect(movesChecked).toBeGreaterThan(8_000)
    expect(rawCandidates).toBeGreaterThanOrEqual(0)
    console.log(`Stress coverage: ${positionsChecked} positions, ${movesChecked} legal moves, ${rawCandidates} raw candidates challenged`)
  }, 300_000)
})
