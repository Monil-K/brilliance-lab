import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { analyzeMove, type Engine } from './analysis'
import { extendImmediate } from './coach'

it('checks a declined near-threshold offer but withholds it if taking holds', async () => {
  const board = new Chess('r1bqr1k1/ppp1p1bp/2n2pp1/3pN2n/3P1P2/2PBP3/PP1N2PP/R1BQ1RK1 w - - 0 10')
  const move = board.moves({verbose:true}).find(m=>m.lan==='e5g6')!
  const calls:number[]=[]
  const engine:Engine = {async analyze(_,depth,only) {
    calls.push(depth)
    if (only) return {centipawns:0,mate:null,depth,bestMove:only,pv:[only,'d3g6']}
    return {centipawns:0,mate:null,depth,bestMove:move.lan,pv:[move.lan,'e7e5']}
  }}
  const result = await analyzeMove(engine,board,move)
  expect(calls).toEqual([12,15,18,15])
  expect(result.label).not.toBe('Brilliant')
})

it('requires the same best defense twice before displaying a separately confirmed target', async () => {
  const board = new Chess('r5kr/pp1qb1p1/2p4p/3pP2Q/3Pb3/2P1B3/PP4PP/R4RK1 w - - 2 18')
  const move = board.moves({verbose:true}).find(m=>m.lan==='h5f7')!
  const result = {label:'Brilliant' as const,acceptance:null,evidenceGap:null,confirmedCost:0,loss:0,bestMove:move.lan,bestScore:0,playedScore:0,
    line:['h5f7','g8h7','f1f6'],confirmation:'stable' as const,checks:[],depth:18,brillianceScore:80,reasons:[]}
  let changes=false
  const engine:Engine={async analyze(pos,depth){
    const defending=typeof pos!=='string' && pos.turn()==='b'
    const pv=defending?[changes && depth===18?'g8h8':'g8h7']:['f1f6','e7f6','f7d7']
    return {centipawns:0,mate:null,depth,bestMove:pv[0],pv}
  }}
  expect((await extendImmediate(engine,board,move,result)).responses[0]?.continuation).toBe('f1f6')
  changes=true
  expect((await extendImmediate(engine,board,move,result)).responses).toEqual([])
  expect(board.history()).toEqual([])
})

import { checkDeclinedOffer, evidenceGap } from './candidateEvidence'

it('requires a real deficit even if an offered piece is traded away later', () => {
  const board = new Chess('r1b1k2r/ppp2ppp/2qp1n2/8/4P3/2N1PQ2/PPP3PP/R3KB1R w KQkq - 0 10')
  expect(evidenceGap(board, ['f1b5','c8d7','b5c6','d7c6'])).toMatch(/investment/)
  const evergreen = new Chess('1r2k1r1/pbppnp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3RR1K1 w - - 0 20')
  expect(evidenceGap(evergreen,['e1e7','e8d8','e7d7','d8c8','d7d8','c8d8'])).toBeNull()
})

it('withholds a routine finish in an existing mating sequence', () => {
  const board = new Chess('8/p3r1kp/5p2/1B3qp1/1pP5/6K1/P5P1/3R4 b - - 8 35')
  expect(evidenceGap(board,['f5f4','g3h3','f4h4'])).toMatch(/mating finish/)
})

it('verifies a declined sacrifice only if taking it fails at both depths from the defender perspective', async () => {
  const board = new Chess('r1bqr1k1/ppp1p1bp/2n2pp1/3pN2n/3P1P2/2PBP3/PP1N2PP/R1BQ1RK1 w - - 0 10')
  const move=board.moves({verbose:true}).find(m=>m.lan==='e5g6')!
  let deep=-400
  const engine:Engine={async analyze(_,depth,only) {
    expect(only).toBe('h7g6')
    return {centipawns:depth===15?-410:deep,depth,mate:null,bestMove:'h7g6',pv:['h7g6','d3g6']}
  }}
  expect(await checkDeclinedOffer(engine,board,move)).toHaveLength(2)
  deep=300
  expect(await checkDeclinedOffer(engine,board,move)).toBeNull()
  expect(board.history()).toHaveLength(0)
})

it('recovers a fully declined sacrifice when neither main line takes the piece', async () => {
  const board = new Chess('r1bqr1k1/ppp1p1bp/2n2pp1/3pN2n/3P1P2/2PBP3/PP1N2PP/R1BQ1RK1 w - - 0 10')
  const move = board.moves({verbose:true}).find(m=>m.lan==='e5g6')!
  const engine:Engine = {async analyze(_,depth,only){
    const pv = only ? ['h7g6','d3g6'] : [move.lan,'e7e5','g6h4']
    return {centipawns:only ? -250 : 10,mate:null,depth,bestMove:pv[0],pv}
  }}
  const result = await analyzeMove(engine,board,move)
  expect(result.label).toBe('Brilliant')
  expect(result.acceptance?.map(r=>r.depth)).toEqual([15,18])
  expect(board.history()).toHaveLength(0)
})

it('distinguishes a unique mating sacrifice from another available mate', async () => {
  const board = new Chess('7r/pp1k1pp1/4p3/3pP3/N2b1P2/P1B3pP/1Pr3P1/R6K b - - 6 24')
  const move = board.moves({verbose:true}).find(m=>m.lan==='h8h3')!
  let otherMate:number|null = 4
  const engine:Engine = {async analyze(_,depth,only){
    if (only) {
      expect(only.split(' ')).toContain('d4e3')
      expect(only.split(' ')).not.toContain(move.lan)
      return {centipawns:500,mate:otherMate,depth,bestMove:'d4e3',pv:['d4e3']}
    }
    return {centipawns:99800,mate:2,depth,bestMove:move.lan,pv:[move.lan,'g2h3','c2h2']}
  }}
  const routine = await analyzeMove(engine,board,move)
  expect(routine.label).toBe('Best')
  expect(routine.evidenceGap).toMatch(/another decisive/)
  otherMate = null
  expect((await analyzeMove(engine,board,move)).label).toBe('Brilliant')
})

it('keeps the deep loss limit even for a real offer missed by the shallow screen', async () => {
  const board = new Chess('rnbq1rk1/ppp2ppp/4p3/b2p4/3P1Pn1/2PBPN2/PP1N2PP/R1BQK2R w KQ - 5 8')
  const move = board.moves({verbose:true}).find(m=>m.lan==='d3h7')!
  let loss = 26
  const engine:Engine = {async analyze(_,depth,only){
    if(!only) return {centipawns:100,mate:null,depth,bestMove:'b2b4',pv:['b2b4']}
    const delta=depth===12 ? 35 : depth===15 ? 15 : loss
    return {centipawns:100-delta,mate:null,depth,bestMove:only,pv:[only,'g8h7','f3g5']}
  }}
  const weak=await analyzeMove(engine,board,move)
  expect(weak.depth).toBe(18)
  expect(weak.label).not.toBe('Brilliant')
  loss=25
  expect((await analyzeMove(engine,board,move)).label).toBe('Brilliant')
})

it('does not count a later capture of the offered bishop after winning a queen', async () => {
  const { investedOffer } = await import('./sacrifice')
  const board = new Chess('r1b1k2r/ppp2ppp/2qp1n2/8/4P3/2N1PQ2/PPP3PP/R3KB1R w KQkq - 0 10')
  const move = board.moves({verbose:true}).find(m=>m.lan==='f1b5')!
  const offer = [{piece:'b' as const, value:3, square:move.to, moved:true}]
  expect(investedOffer(board,move,offer,['f1b5','c8d7','b5c6','d7c6'])).toBe(false)
  expect(board.history()).toHaveLength(0)
})

it('withholds a routine win without a sacrifice even when the line reaches checkmate', async () => {
  const board = new Chess('8/1p6/8/8/8/6k1/5q2/7K b - - 0 1')
  const move = board.moves({verbose:true}).find(m=>m.lan==='f2h2')!
  const engine:Engine = {async analyze(_,depth){
    return {centipawns:99900,mate:1,depth,bestMove:move.lan,pv:[move.lan]}
  }}
  expect((await analyzeMove(engine,board,move)).label).toBe('Best')
})

it('avoids costly confirmation of 29.Rxf2, the sole legal reply in the timed-out game', async () => {
  const board = new Chess('6k1/p1q2pBp/8/1p1b4/6n1/6P1/P1P2b2/Q3NRK1 w - - 0 29')
  const moves = board.moves({verbose:true})
  expect(moves.map(m=>m.lan)).toEqual(['f1f2'])
  const engine:Engine = {async analyze(_,depth){
    expect(depth).toBe(12)
    return {centipawns:-639,mate:null,depth,bestMove:'f1f2',
      pv:['f1f2','c7g3','f2g2','d5g2','e1g2','g3h2','g1f1']}
  }}
  const result = await analyzeMove(engine,board,moves[0])
  expect(result.label).toBe('Best')
  expect(result.confirmation).toBe('screened')
  expect(result.reasons[0]).toMatch(/only legal/)
})
