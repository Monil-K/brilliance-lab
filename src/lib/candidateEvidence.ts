import { copyBoard } from './game.ts'
import type { Engine } from './analysis'
import type { Move } from 'chess.js'
import { Chess, type PieceSymbol } from 'chess.js'
import { principalVariationRealizesSacrifice } from './brilliance.ts'

const values: Record<PieceSymbol, number> = {p:1,n:3,b:3,r:5,q:9,k:0}

// Final conservative check on a depth-confirmed candidate. This pure function
// can also be applied to saved PVs without rerunning or changing the engine.
export function evidenceGap(before: Chess, line: string[]): string | null {
  const board = new Chess(before.fen())
  if (!line.length) return 'Missing continuation.'
  const root = board.move(line[0])
  const sacrifice = principalVariationRealizesSacrifice(before, root, line)
  const horizon = 8
  let balance = 0
  let invested = false
  let payoff = false
  for (let i=0; i<Math.min(horizon,line.length); i++) {
    const played = i === 0 ? root : board.move(line[i])
    const gain = (played.captured ? values[played.captured] : 0)
      + (played.promotion ? values[played.promotion] - values.p : 0)
    balance += played.color === root.color ? gain : -gain
    // Do not count a transient deficit while a same-square recapture is pending.
    const recaptured = played.captured && line[i+1]?.slice(2,4) === played.to
    const settlement = recaptured ? values[played.promotion ?? played.piece] : 0
    if (played.color !== root.color && played.captured && balance + settlement < 0) invested = true
    if (played.color === root.color && balance - settlement >= 3) payoff = true
    if (board.isCheckmate() && played.color === root.color) {
      if (i < 3 && !invested && !root.promotion) return 'Short mating finish without a material investment.'
      payoff = true
    }
  }
  if (sacrifice) {
    return invested ? null : 'The line does not show a net material investment within eight half-moves.'
  }
  if (root.promotion === 'q') return 'Queen promotion alone does not establish a creative tactic.'
  return payoff ? null : 'No concrete material gain or mating finish within eight half-moves.'
}

// A declined offer can be real even when the actual PV only contains a later
// equal trade. Check every immediate acceptance of the moved piece independently.
export async function checkDeclinedOffer(engine: Engine, before: Chess, move: Move) {
  if (move.promotion || move.piece === 'k') return null
  const after = copyBoard(before)
  after.move(move.lan)
  const captures = after.moves({verbose:true}).filter(r => r.to === move.to && r.captured)
  if (!captures.length || captures.length > 2) return null
  const investment = values[move.piece] - (move.captured ? values[move.captured] : 0)
  if (investment < 2) return null
  for (const capture of captures) {
    const taken = copyBoard(after)
    taken.move(capture.lan)
    if (taken.isGameOver()) return null
    const recapture = taken.moves({verbose:true}).some(r=>r.to===move.to && r.captured)
    if (recapture && investment <= values[capture.promotion ?? capture.piece]) return null
  }
  const lines = []
  for (const capture of captures) {
    for (const depth of [15,18]) {
      // Scores here are from the defender's side of the board.
      const score = await engine.analyze(after,depth,capture.lan)
      if (score.depth < depth || score.bestMove !== capture.lan || score.pv[0] !== capture.lan || score.pv.length < 2) {
        throw new Error('Incomplete sacrifice acceptance check.')
      }
      const replay = copyBoard(after)
      for (const uci of score.pv) replay.move(uci)
      if (score.mate !== null ? score.mate >= 0 : score.centipawns > -150) return null
      lines.push({depth, reply:capture.lan, cp:score.mate===null?score.centipawns:null, mate:score.mate, pv:score.pv})
    }
  }
  return lines
}
