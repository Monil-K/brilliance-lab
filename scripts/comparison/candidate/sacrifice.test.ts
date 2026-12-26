import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { analyzeMove, type Engine } from './analysis'
import { delaysSacrifice, exposedPiece, regainsAtOnce } from './sacrifice'

const find = (board: Chess, uci: string) => board.moves({verbose:true}).find(m => m.lan === uci)!
const score = (depth: number, centipawns: number, pv: string[], mate: number | null = null) => ({centipawns, mate, depth, bestMove:pv[0], pv})
const uci = (board: Chess, sans: string[]) => { const b = new Chess(board.fen()); return sans.map(s => b.move(s).lan) }

// eFdYjlig, 22.Rd5. The knight can take the rook. The queen can too, but only by giving itself up.
const rookOffer = 'r5k1/pp1bpp1p/3p1npQ/4q3/4P1P1/1N1R1P2/P1P5/1K5R w - - 3 22'

it('keeps an offer open when one of the captures loses a queen', () => {
  const board = new Chess(rookOffer), move = find(board, 'd3d5')
  expect(exposedPiece(board, move, [{square:'d5', value:5, piece:'r', moved:true}])).toBe(true)
  expect(board.history()).toEqual([])
})

it('still treats a protected piece that can be traded evenly as no offer', () => {
  const board = new Chess('4k3/8/8/3r4/8/4P3/3R4/3RK3 w - - 0 1'), move = find(board, 'd2d4')
  expect(exposedPiece(board, move, [{square:'d4', value:5, piece:'r', moved:true}])).toBe(false)
})

it('verifies the declined rook offer against the real capture only', async () => {
  const board = new Chess(rookOffer), move = find(board, 'd3d5')
  const declined = uci(board, ['Rd5','Qc3','e5','dxe5','Rxd7'])
  const run = async (accept: number) => {
    const asked: string[] = []
    const engine: Engine = {async analyze(_, depth, only) {
      if (only === 'f6d5') { asked.push(only + depth); return score(depth, accept, ['f6d5','h6h7']) }
      if (only) return score(depth, -20, ['h1h3'])
      return score(depth, 310, declined)
    }}
    return {result: await analyzeMove(engine, board, move), asked}
  }
  const sound = await run(-300)
  expect(sound.asked).toEqual(['f6d515','f6d518'])
  expect(sound.result.label).toBe('Brilliant')
  expect((await run(0)).result.label).not.toBe('Brilliant')
})

// kW9r55NR, 20...Rxh4. The rival check Nh3+ wins only because Rxh4 follows.
const delayed = 'r6r/pp3pk1/2pqbp2/8/3P1npN/2PB2P1/PPQ2P2/3RR1K1 b - - 0 20'
const rival = ['Nh3+','Kg2','Rxh4','gxh4','Bd5+','Be4']

it('looks past a rival that plays the same sacrifice a move later', async () => {
  const board = new Chess(delayed), move = find(board, 'h8h4')
  const main = uci(board, ['Rxh4','gxh4','Rh8','Be4','Nh3+','Kg2','Rxh4'])
  const run = async (independent: number) => {
    let searches = 0
    const engine: Engine = {async analyze(_, depth, only) {
      if (!only) return score(depth, 317, main)
      searches++
      expect(only.split(' ')).not.toContain('h8h4')
      return only.split(' ').includes('f4h3') ? score(depth, 303, uci(board, rival)) : score(depth, independent, ['a8e8'])
    }}
    return {result: await analyzeMove(engine, board, move), searches}
  }
  const only = await run(101)
  expect(only.searches).toBe(2)
  expect(only.result.label).toBe('Brilliant')
  const another = await run(320)
  expect(another.result.label).toBe('Best')
  expect(another.result.evidenceGap).toMatch(/another decisive/)
})

it('counts checks that only repeat the position, but not a different later use of the move', () => {
  // BlKSRxxG, 26.Rxf5+
  const board = new Chess('2b2k1r/r1q5/2pN2Q1/p1pnNp2/P7/1P6/2P3PP/3R1RK1 w - - 3 26'), move = find(board, 'f1f5')
  expect(delaysSacrifice(board, move, uci(board, ['Qe8+','Kg7','Qg6+','Kf8','Rxf5+','Ke7']))).toBe(true)
  expect(delaysSacrifice(board, move, uci(board, ['Nxc8','Qxc8','Qxf5+']))).toBe(false)
  // Kl1xag8n, 19.Nxf7. After d6 has opened the position, the knight is no longer given up.
  const other = new Chess('r2qr1k1/2p1npb1/p6p/2BPNbp1/2Q5/2N5/1PP2PPP/2KRR3 w - - 0 19'), knight = find(other, 'e5f7')
  expect(delaysSacrifice(other, knight, uci(other, ['d6','cxd6','Nxf7','Qa5','Nxd6+']))).toBe(false)
  expect(board.history()).toEqual([])
})

// hcEaKZk8, 25.Rxe7
it('does not override another win for a tactic that regains its material at once', () => {
  const board = new Chess('2r1r1k1/3Rbbp1/pqp2p2/1p2pQ2/2P5/1P2PNBP/P4PP1/3R2K1 w - - 2 25'), move = find(board, 'd7e7')
  expect(move.san).toBe('Rxe7')
  expect(regainsAtOnce(board, uci(board, ['Rxe7','Rxe7','Qxc8+','Re8']))).toBe(true)
  const real = new Chess(delayed)
  expect(regainsAtOnce(real, uci(real, ['Rxh4','gxh4','Rh8','Be4']))).toBe(false)
})
