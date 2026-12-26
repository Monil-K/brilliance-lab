import { Chess, type Move, type PieceSymbol } from 'chess.js'
import type { Engine } from './analysis'
import type { BrillianceEvidence } from './brilliance'
import type { MoveAnalysis } from './labels'

const value: Record<PieceSymbol, number> = {p:1,n:3,b:3,r:5,q:9,k:0}
type Offers = BrillianceEvidence['sacrifice']['offered']

// A free recapture cancels the offer even if the PV later trades the same piece.
// Use legal replies, so pinned recaptures do not erase a real investment.
export function exposedPiece(before: Chess, move: Move, offers: Offers) {
  if (move.promotion || !offers.some(o => o.moved && o.value >= 2)) return false
  const board = new Chess(before.fen())
  board.move(move.lan)
  const captures = board.moves({verbose:true}).filter(c => c.to === move.to && c.captured)
  const cost = value[move.piece] - (move.captured ? value[move.captured] : 0)
  return captures.length > 0 && captures.every(c => {
    if (value[c.promotion ?? c.piece] < cost) return true
    board.move(c.lan)
    const recapture = board.moves({verbose:true}).some(r => r.to === move.to && r.captured)
    board.undo()
    return !recapture
  })
}

// Attribute the deficit to the actual offered piece. An unrelated pawn loss
// elsewhere in the line cannot turn an equal trade into a sacrifice.
export function investedOffer(before: Chess, move: Move, offers: Offers, line: string[]) {
  const targets = new Set(offers.filter(o => o.value >= 2).map(o => o.square))
  if (!targets.size || line[0] !== move.lan || move.promotion) return false
  const board = new Chess(before.fen())
  let balance = 0
  for (let i=0; i<Math.min(8,line.length); i++) {
    const m = board.move(line[i])
    const gain = (m.captured ? value[m.captured] : 0) + (m.promotion ? value[m.promotion]-1 : 0)
    balance += m.color === move.color ? gain : -gain
    if (m.color === move.color) {
      if (i && targets.delete(m.from)) targets.add(m.to)
      continue
    }
    if (!m.captured || !targets.delete(m.to)) continue
    if (!line[i+1] && board.moves({verbose:true}).some(r=>r.to===m.to && r.captured)) return false
    const recapture = line[i+1]?.slice(2,4) === m.to
    const recovered = recapture ? value[m.promotion ?? m.piece] : 0
    if (balance + recovered < 0 && value[m.captured] > recovered) return true
  }
  return false
}

export function winning(result: MoveAnalysis) {
  return result.bestMate != null ? result.bestMate > 0 : result.bestScore >= 300
}

// A win on the board may only exist because the player found this move.
// Exclude it and ask Stockfish about the strongest remaining option.
export async function alternativeWins(engine: Engine, board: Chess, move: Move, result: MoveAnalysis) {
  const others = board.moves({verbose:true}).map(m=>m.lan).filter(m=>m!==move.lan)
  if (!others.length) return true
  const alt = await engine.analyze(board,15,others.join(' '))
  if (alt.depth < 15 || !others.includes(alt.bestMove) || alt.pv[0] !== alt.bestMove) {
    throw new Error('Incomplete alternative search.')
  }
  if (alt.mate !== null) return alt.mate > 0
  return !(result.mate && result.mate > 0) && alt.centipawns >= 300
}
