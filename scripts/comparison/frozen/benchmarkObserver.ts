import { Chess } from 'chess.js'
import { checkMove } from './analysis'
import { loadOpeningBook } from './openingBook'
import { StockfishClient } from './stockfish'

export type DepthObservation = {
  depth: number
  predictedBrilliant: boolean
  confidence: number
  move: string | null
  score: number
  analyzedMoves: number
  failedMoves: number
}

export async function observeBrillianceAtDepth(fen: string, depth: number, candidateMove?: string): Promise<DepthObservation> {
  const board = new Chess(fen)
  if (board.isGameOver()) return { depth, predictedBrilliant: false, confidence: 0, move: null, score: 0, analyzedMoves: 0, failedMoves: 0 }
  const legalMoves = board.moves({ verbose: true })
  const candidates = candidateMove ? legalMoves.filter((move) => move.lan === candidateMove) : legalMoves
  if (candidateMove && candidates.length !== 1) throw new Error(`Benchmark candidate is not legal: ${candidateMove}`)

  await loadOpeningBook()
  const engine = new StockfishClient()
  let completed = 0
  let achieved = Infinity
  let failedMoves = 0
  try {
    const best = await engine.analyze(fen, depth)
    let strongest = { verified: false, score: 0, move: null as string | null }
    for (const move of candidates) {
      try {
        const {analysis,proof,candidate} = await checkMove(engine,board,move,depth,best)
        achieved = Math.min(achieved,analysis.depth)
        completed++
        if (proof.assessment.score > strongest.score || candidate || !strongest.move) {
          strongest = {verified:candidate, score:proof.assessment.score, move:move.lan}
        }
        if (candidate) break
      } catch {
        failedMoves++
      }
    }
    return {
      depth: completed ? achieved : 0, predictedBrilliant: strongest.verified,
      confidence: strongest.verified ? strongest.score / 100 : 0,
      move: strongest.move, score: strongest.score,
      analyzedMoves: completed, failedMoves,
    }
  } finally {
    engine.destroy()
  }
}
