import { Chess, type Move, type PieceSymbol } from 'chess.js'
import type { Engine } from './analysis'
import type { BrillianceEvidence } from '../../../src/lib/brilliance'
import type { MoveAnalysis } from '../../../src/lib/labels'

const value: Record<PieceSymbol, number> = {p:1,n:3,b:3,r:5,q:9,k:0}
// Switches exist only so each change can be measured on its own.
export const features = {captures: true, delayed: true, confirm18: false}
type Offers = BrillianceEvidence['sacrifice']['offered']

// The opponent picks which capture to play. One that gives up a more valuable
// piece for the offer is no reply to it, so it cannot cancel a real offer.
export function offerCaptures(after: Chess, move: Move) {
  const cost = value[move.piece] - (move.captured ? value[move.captured] : 0)
  return after.moves({verbose:true}).filter(c => c.to === move.to && c.captured).map(c => {
    after.move(c.lan)
    const recapture = after.moves({verbose:true}).some(r => r.to === move.to && r.captured)
    after.undo()
    return {move: c, recapture, taker: value[c.promotion ?? c.piece], cost}
  }).filter(c => !features.captures || !(c.recapture && c.taker > c.cost))
}

// A free recapture cancels the offer even if the PV later trades the same piece.
// Use legal replies, so pinned recaptures do not erase a real investment.
export function exposedPiece(before: Chess, move: Move, offers: Offers) {
  if (move.promotion || !offers.some(o => o.moved && o.value >= 2)) return false
  const board = new Chess(before.fen())
  board.move(move.lan)
  const captures = offerCaptures(board, move)
  return captures.length > 0 && captures.every(c => c.taker < c.cost || !c.recapture)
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

// Does this line reach the same sacrifice later? The piece must still be taken
// at a net loss there, unless checks only repeated the original position.
// Playing the move after the idea has changed is not enough.
export function delaysSacrifice(before: Chess, move: Move, line: string[]) {
  const board = new Chess(before.fen())
  const position = (b: Chess) => b.fen().split(' ').slice(0,4).join(' ')
  const start = position(board)
  for (const [i, uci] of line.entries()) {
    if (i && uci === move.lan && board.turn() === move.color && board.get(move.from)?.type === move.piece) {
      const later = board.moves({verbose:true}).find(m => m.lan === uci)
      if (!later) return false
      if (position(board) === start) return true
      const cost = value[later.piece] - (later.captured ? value[later.captured] : 0)
      return investedOffer(board, later, [{square:later.to, value:cost, piece:later.piece, moved:true}], line.slice(i))
    }
    board.move(uci)
  }
  return false
}

// A two-move tactic that wins the material straight back on another square is
// not an investment worth overriding another win for.
export function regainsAtOnce(before: Chess, line: string[]) {
  const board = new Chess(before.fen())
  let balance = 0
  for (const [i, uci] of line.slice(0,4).entries()) {
    const m = board.move(uci)
    const gain = (m.captured ? value[m.captured] : 0) + (m.promotion ? value[m.promotion]-1 : 0)
    if (i === 3 && m.to !== line[2].slice(2,4)) break
    balance += i % 2 ? -gain : gain
  }
  return line.length > 2 && balance >= 0
}

// A win on the board may only exist because the player found this move.
// Exclude it and ask Stockfish about the strongest remaining option. A rival
// that only wins by playing the same sacrifice a few checks later is not an
// easier route, so set it aside and look again. Give up after four rivals.
export async function alternativeWins(engine: Engine, board: Chess, move: Move, result: MoveAnalysis) {
  let others = board.moves({verbose:true}).map(m=>m.lan).filter(m=>m!==move.lan)
  if (!others.length) return true
  for (let i=0; i<4 && others.length; i++) {
    const alt = await engine.analyze(board,15,others.join(' '))
    if (alt.depth < 15 || !others.includes(alt.bestMove) || alt.pv[0] !== alt.bestMove) {
      throw new Error('Incomplete alternative search.')
    }
    const wins = alt.mate !== null ? alt.mate > 0 : !(result.mate && result.mate > 0) && alt.centipawns >= 300
    if (!wins) return false
    if (features.confirm18) {
      const deep = await engine.analyze(board,18,others.join(' '))
      if (deep.mate !== null ? deep.mate < 0 : (result.mate && result.mate > 0) || deep.centipawns < 300) return false
    }
    if (!features.delayed) return true
    if (!delaysSacrifice(board, move, alt.pv) || regainsAtOnce(board, result.line ?? [])) return true
    others = others.filter(m=>m!==alt.bestMove)
  }
  return others.length > 0
}
