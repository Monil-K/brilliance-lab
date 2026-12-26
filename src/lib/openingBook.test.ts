import { Chess } from 'chess.js'
import fs from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { bookMovesForPosition, identifyBookMove, loadOpeningBook, openingPositionCount } from './openingBook'

beforeAll(async () => {
  const source = fs.readFileSync(new URL('../../public/data/lichess-openings.tsv', import.meta.url), 'utf8')
  await loadOpeningBook(source)
})

describe('opening book', () => {
  it('recognizes common first moves without calling them brilliant', () => {
    const board = new Chess()
    const e4 = board.move('e4')
    board.undo()
    expect(identifyBookMove(board, e4)).toEqual({ move: 'e2e4', opening: "King's Pawn Game", eco: 'B00' })
    expect(bookMovesForPosition(board.fen()).map(({ move }) => move)).toEqual(expect.arrayContaining(['e2e4', 'd2d4', 'c2c4', 'g1f3']))
    expect(openingPositionCount()).toBeGreaterThan(3_000)
  })

  it('recognizes theory after a transposition into a known position', () => {
    const board = new Chess()
    board.move('Nf3')
    board.move('Nf6')
    board.move('d4')
    board.move('d5')
    const move = board.move('Bf4')
    board.undo()
    expect(identifyBookMove(board, move)?.opening).toBe("Queen's Pawn Game: London System")
  })

  it('returns null after a move leaves the official theory index', () => {
    const board = new Chess()
    board.move('a3')
    board.move('a6')
    const unusual = board.move('Ra2')
    board.undo()
    expect(identifyBookMove(board, unusual)).toBeNull()
  })
})
