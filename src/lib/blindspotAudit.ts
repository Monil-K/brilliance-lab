import { Chess } from 'chess.js'
import { classifyMove } from './labels'
import { verifyBrilliance } from './brilliance'
import { StockfishClient } from './stockfish'

export type BlindspotAuditResult = {
  fen: string
  candidateMove: string
  best: {
    bestMove: string
    centipawns: number
    mate: number | null
    depth: number
    pv: string[]
  }
  played: {
    bestMove: string
    centipawns: number
    mate: number | null
    depth: number
    pv: string[]
  }
  classification: ReturnType<typeof classifyMove>
  verification: ReturnType<typeof verifyBrilliance>
}

export async function auditBlindspotCase(fen: string, candidateMove: string, depth = 15): Promise<BlindspotAuditResult> {
  const board = new Chess(fen)
  const move = board.moves({ verbose: true }).find((candidate) => candidate.lan === candidateMove)
  if (!move) throw new Error(`Candidate move is not legal in this position: ${candidateMove}`)

  const engine = new StockfishClient()
  try {
    const best = await engine.analyze(fen, depth)
    const played = best.bestMove === candidateMove ? best : await engine.analyze(fen, depth, candidateMove)
    const classification = classifyMove(best.centipawns, played.centipawns)
    const verification = verifyBrilliance(board, move, {
      ...classification,
      bestMove: best.bestMove,
      bestScore: best.centipawns,
      playedScore: played.centipawns,
      depth: Math.min(best.depth, played.depth),
    }, played.pv)

    return {
      fen,
      candidateMove,
      best,
      played,
      classification,
      verification,
    }
  } finally {
    engine.destroy()
  }
}
