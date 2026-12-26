import { describe, expect, it } from 'vitest'
import { moveNumber, parsePgn, positionAt, validateFen } from './game'

describe('game replay utilities', () => {
  it('parses and reconstructs a PGN at any ply', () => {
    const game = parsePgn('[White "Ada"]\n[Black "Turing"]\n\n1. e4 e5 2. Nf3 Nc6')
    expect(game.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(game.headers.White).toBe('Ada')
    expect(positionAt(game, 2).fen()).toContain(' w ')
    expect(positionAt(game, 4).history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  })

  it('normalizes valid FEN and rejects invalid input', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(validateFen(start)).toBe(start)
    expect(() => validateFen('not a position')).toThrow()
    expect(() => validateFen('')).toThrow('Enter a FEN')
  })

  it('formats white and black move numbers', () => {
    expect(moveNumber(0)).toBe('1.')
    expect(moveNumber(1)).toBe('1...')
    expect(moveNumber(4)).toBe('3.')
  })
})

it('respects the initial side, fullmove number and repetition history', () => {
  const fen = '8/4k3/8/8/8/8/4P3/4K3 b - - 0 34'
  expect(moveNumber(0, fen)).toBe('34...')
  expect(moveNumber(1, fen)).toBe('35.')
  const repeated = parsePgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8')
  expect(positionAt(repeated, 8).isThreefoldRepetition()).toBe(true)
})
it('retains special moves through replay', () => {
  expect(positionAt(parsePgn('1. e4 a6 2. e5 d5 3. exd6'), 5).get('d5')).toBeUndefined()
  expect(positionAt(parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O'),7).get('g1')?.type).toBe('k')
  for (const piece of ['R','Q','B','N']) {
    const game = parsePgn(`[SetUp "1"]\n[FEN "8/P7/8/8/8/4k3/8/4K3 w - - 0 34"]\n\n34. a8=${piece}`)
    expect(positionAt(game, 1).get('a8')?.type).toBe(piece.toLowerCase())
  }
})

it('rejects positions that cannot occur in a game', () => {
  expect(() => validateFen('8/8/8/8/8/8/4k3/4K3 w - - 0 1')).toThrow('in check')
  expect(() => validateFen('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toThrow('in check')
  expect(() => validateFen('4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1')).toThrow('Castling')
  expect(() => parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4R3/4K3 w - - 0 1"]\n\n1. Rd2')).toThrow('in check')
  for (const fen of ['4k3/8/8/8/8/8/4R3/4K3 b - - 0 1','r3k2r/8/8/8/8/8/8/R3K2R w Kq - 0 1']) expect(validateFen(fen)).toBe(fen)
})

it('does not treat a PGN without moves as a game', () => {
  expect(() => parsePgn('[Event "No moves"]')).toThrow('No moves found')
  expect(() => parsePgn('{Only a comment}')).toThrow('No moves found')
  expect(parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4R3/4K3 b - - 0 1"]\n\n*').moves).toEqual([])
})

it('rejects impossible piece counts, checks and en passant squares', () => {
  const bad: [string, string][] = [
    ['4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1','too many pieces'],
    ['4k3/8/8/8/8/N7/PPPPPPPP/RNBQKBNR w KQ - 0 1','too many pieces'],
    ['4k3/8/8/8/8/8/4P3/4K3 w - d6 0 12','en passant'],
    ['4r2k/8/8/8/1b6/8/8/r3K3 w - - 0 1','More than two pieces'],
  ]
  for (const [fen, message] of bad) {
    expect(() => validateFen(fen)).toThrow(message)
    expect(() => parsePgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`)).toThrow(message)
  }
  // Legal controls: promotions, double check, castling, a usable and an unusable en passant square.
  for (const fen of ['NNNNN3/NNNNN3/8/8/8/8/8/K6k w - - 0 1','4r2k/8/8/8/1b6/8/8/4K3 w - - 0 1','r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1','4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 12']) expect(validateFen(fen)).toBe(fen)
  expect(() => validateFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).not.toThrow()
})
