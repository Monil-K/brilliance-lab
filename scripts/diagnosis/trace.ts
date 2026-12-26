// Explain one played-move verdict without changing how it is reached.
// The live analyzeMove runs first on a recording engine. Every stage is then
// recomputed from exactly those searches, and must reproduce the live label.
import { Chess, type Move, type PieceSymbol } from 'chess.js'
import { analyzeMove, checkMove, engineMove, type Engine } from '../../src/lib/analysis'
import { defaultBrillianceConfig as cfg } from '../../src/lib/brilliance'
import { evidenceGap } from '../../src/lib/candidateEvidence'
import { exposedPiece, investedOffer, winning } from '../../src/lib/sacrifice'
import type { EngineScore } from '../../src/lib/stockfish'

const value: Record<PieceSymbol, number> = {p:1,n:3,b:3,r:5,q:9,k:0}
export type Query = {fen:string, depth:number, only:string|null, ms:number} & EngineScore

export function recorder(engine: Engine) {
  const queries: Query[] = []
  return {queries, engine: {async analyze(board: string | Chess, depth: number, only?: string) {
    const start = performance.now()
    const score = await engine.analyze(board, depth, only)
    queries.push({fen: typeof board === 'string' ? board : board.fen(), depth, only: only ?? null, ms: Math.round(performance.now() - start), ...score})
    return score
  }} as Engine}
}

const short = (s: EngineScore) => ({cp: s.mate === null ? s.centipawns : null, mate: s.mate, depth: s.depth, best: s.bestMove, pv: s.pv})

export function sanLine(board: Chess, line: string[]) {
  const copy = new Chess(board.fen())
  return line.map(uci => engineMove(copy, uci).san)
}

// Material from the mover's side, before the move and after each half-move.
export function materialPath(board: Chess, line: string[], limit = 12) {
  const copy = new Chess(board.fen())
  const color = copy.turn()
  const count = () => copy.board().flat().reduce((n, p) => n + (p ? (p.color === color ? 1 : -1) * value[p.type] : 0), 0)
  const path = [count()]
  for (const uci of line.slice(0, limit)) { engineMove(copy, uci); path.push(count()) }
  return path
}

export function captures(board: Chess, move: Move) {
  const after = new Chess(board.fen())
  engineMove(after, move.lan)
  const cost = value[move.piece] - (move.captured ? value[move.captured] : 0)
  return after.moves({verbose:true}).filter(m => m.to === move.to && m.captured).map(m => {
    after.move(m.lan)
    const recapture = after.moves({verbose:true}).filter(r => r.to === move.to && r.captured).map(r => r.san)
    after.undo()
    const taker = value[m.promotion ?? m.piece]
    return {uci:m.lan, san:m.san, recapture, cost, net: recapture.length ? cost - taker : cost}
  })
}

export async function trace(engine: Engine, board: Chess, move: Move) {
  const log = recorder(engine)
  const live = await analyzeMove(log.engine, board, move)
  const fen = board.fen()
  const seen = new Map(log.queries.map(q => [JSON.stringify([q.fen, q.depth, q.only]), q]))
  const replay: Engine = {async analyze(b, depth, only) {
    const q = seen.get(JSON.stringify([typeof b === 'string' ? b : b.fen(), depth, only ?? null]))
    if (!q) throw new Error('Diagnosis asked for a search the detector never ran.')
    return q
  }}
  const describe = async (depth: number) => {
    const c = await checkMove(replay, board, move, depth)
    const a = c.analysis, line = a.line ?? []
    return {depth, loss:a.loss, best:a.bestMove, bestScore:a.bestScore, bestMate:a.bestMate ?? null, playedScore:a.playedScore,
      mate:a.mate ?? null, score:c.proof.assessment.score, heuristicLabel:c.proof.assessment.label, failure:c.proof.failure,
      candidate:c.candidate, routine:c.routine, book:!!c.book, bareKing:c.bareKing,
      pvSacrifice:c.proof.evidence.proof.sacrificeRealized, offered:c.proof.evidence.sacrifice.offered,
      invested:investedOffer(board, move, c.proof.evidence.sacrifice.offered, line),
      evidenceGap:evidenceGap(board, line), winning:winning(a), line:sanLine(board, line), material:materialPath(board, line),
      eligible:!c.routine && (a.mate ?? 0) >= 0 && a.playedScore >= -100 && a.loss <= cfg.maxSoundLoss}
  }
  const screen = await describe(12)
  const exposed = exposedPiece(board, move, screen.offered)
  const legal = board.moves().length
  const deep = log.queries.some(q => q.fen === fen && q.depth >= 15)
  const offer = screen.offered.some(o => o.value >= 2)
  const shortlist = screen.book || screen.bareKing ? null
    : screen.candidate ? 'candidate' : screen.heuristicLabel === 'Brilliant' ? 'heuristic label'
    : exposed && screen.loss <= 40 && screen.playedScore >= -100 ? 'exposed piece'
    : screen.loss <= cfg.exactBestLoss && screen.score >= cfg.brilliantThreshold - 5 && offer ? 'near threshold' : null
  if ((!!shortlist && legal > 1) !== deep) throw new Error('Shortlist reconstruction differs from the live path.')
  const pair = deep ? [await describe(15), await describe(18)] : []
  const alternative = log.queries.find(q => q.fen === fen && q.only?.includes(' ')) ?? null
  const sound = pair.length === 2 && pair.every(p => p.eligible) && !move.san.endsWith('#')
  const invested = sound && pair.every(p => p.invested)
  const stage = live.label === 'Brilliant' ? 'awarded'
    : screen.book ? 'book' : legal === 1 ? 'only legal move'
    : !deep ? 'depth-12 screen'
    : !sound ? 'soundness at 15/18'
    : alternative ? 'another winning move'
    : live.evidenceGap?.startsWith('Already winning') ? 'winning without confirmed investment'
    : 'sacrifice evidence at 15/18'
  if (stage === 'another winning move' && live.evidenceGap !== 'Stockfish found another decisive continuation.') throw new Error('Alternative reconstruction differs.')
  return {fen, san:move.san, uci:move.lan, label:live.label, gap:live.evidenceGap, confirmation:live.confirmation, confirmedCost:live.confirmedCost,
    checks:live.checks, acceptance:live.acceptance, stage, legal, exposed, shortlist, screen, deep:pair, sound, invested,
    captures:captures(board, move), alternative:alternative && {...short(alternative), line:sanLine(board, alternative.pv), material:materialPath(board, alternative.pv)},
    searches:log.queries.map(q => ({depth:q.depth, only:q.only && (q.only.includes(' ') ? 'others' : q.only), after:q.fen !== fen, ms:q.ms}))}
}

// Searches the detector did not make. A separate cold engine keeps them from
// touching the search state that later live verdicts depend on.
export async function extras(engine: Engine, board: Chess, move: Move, done: Awaited<ReturnType<typeof trace>>) {
  const others = board.moves({verbose:true}).map(m => m.lan).filter(m => m !== move.lan).join(' ')
  const out: Record<string, unknown> = {}
  const view = (b: Chess, s: EngineScore) => ({...short(s), line:sanLine(b, s.pv), material:materialPath(b, s.pv)})
  for (const depth of [15,18]) {
    if (others) out['alternative' + depth] = view(board, await engine.analyze(board, depth, others))
    if (!done.deep.length) out['played' + depth] = view(board, await engine.analyze(board, depth, move.lan))
  }
  const after = new Chess(board.fen())
  engineMove(after, move.lan)
  for (const c of done.captures.slice(0, 3)) out['accept ' + c.uci] = view(after, await engine.analyze(after, 18, c.uci))
  return out
}
