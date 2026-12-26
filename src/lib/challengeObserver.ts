import { Chess } from 'chess.js'
import { observeBrillianceAtDepth, type DepthObservation } from './benchmarkObserver'

export async function observePuzzleCandidate(
  fen: string,
  moves: string[],
  depth: number,
): Promise<DepthObservation & { positionFen: string, candidateMove: string }> {
  if (moves.length < 2) throw new Error('Puzzle requires a setup move and candidate move.')
  const board = new Chess(fen)
  const setup = moves[0]
  board.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] })
  const candidateMove = moves[1]
  return {
    positionFen: board.fen(),
    candidateMove,
    ...await observeBrillianceAtDepth(board.fen(), depth, candidateMove),
  }
}
