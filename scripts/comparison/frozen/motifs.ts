import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

const pieceValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function materialBalance(board: Chess, color: Color): number {
  return board.board().flat().reduce((total, piece) => {
    if (!piece || piece.type === 'k') return total
    return total + (piece.color === color ? pieceValue[piece.type] : -pieceValue[piece.type])
  }, 0)
}

function kingZonePressure(board: Chess, attacker: Color): number {
  const enemyKing = board.board().flat().find((piece) => piece && piece.color !== attacker && piece.type === 'k')
  if (!enemyKing) return 0
  const file = enemyKing.square.charCodeAt(0) - 97
  const rank = Number(enemyKing.square[1]) - 1
  let pressure = 0
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) {
    const f = file + df
    const r = rank + dr
    if (f >= 0 && f < 8 && r >= 0 && r < 8 && board.isAttacked(`${String.fromCharCode(97 + f)}${r + 1}` as Square, attacker)) pressure += 1
  }
  return pressure
}

function replayPrincipalVariation(before: Chess, move: Move, principalVariation: string[]): Chess | null {
  const board = new Chess(before.fen())
  board.move({ from: move.from, to: move.to, promotion: move.promotion })
  const continuation = principalVariation[0] === move.lan ? principalVariation.slice(1) : principalVariation
  for (const uci of continuation) {
    try {
      board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      return null
    }
  }
  return board
}

function newlyAttackedTargets(before: Chess, after: Chess, attacker: Color): PieceSymbol[] {
  return after.board().flat().flatMap((piece) => {
    if (!piece || piece.color === attacker || piece.type === 'k') return []
    return !before.isAttacked(piece.square, attacker) && after.isAttacked(piece.square, attacker) ? [piece.type] : []
  })
}

export type MotifEvidence = {
  motifs: string[]
  goal: string | null
  goalAchieved: boolean
  evidence: string[]
}

export function detectMotifs(before: Chess, move: Move, principalVariation: string[] = []): MotifEvidence {
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  const motifs = new Set<string>()
  const evidence: string[] = []

  if (after.isCheckmate()) {
    motifs.add('mating net')
    evidence.push('move immediately checkmates')
  } else if (after.inCheck()) {
    motifs.add('forcing check')
  }

  const pressureGain = kingZonePressure(after, move.color) - kingZonePressure(before, move.color)
  if (pressureGain >= 3) motifs.add('king-pressure lift')
  const newTargets = newlyAttackedTargets(before, after, move.color)
  const valuableTargets = newTargets.filter((piece) => pieceValue[piece] >= 3)
  if (valuableTargets.length >= 2) motifs.add('fork or multi-threat')
  else if (!move.captured && valuableTargets.some((piece) => piece === 'q' || piece === 'r')) motifs.add('quiet tactical threat')

  if (move.captured) {
    if (after.inCheck() || pressureGain > 0) motifs.add('deflection or removing defender')
    if (principalVariation.length > 1) motifs.add('forcing capture sequence')
  }

  const finalBoard = replayPrincipalVariation(before, move, principalVariation)
  const materialGain = finalBoard ? materialBalance(finalBoard, move.color) - materialBalance(before, move.color) : 0
  let goal: string | null = null
  let goalAchieved = false
  if (finalBoard?.isCheckmate() && finalBoard.turn() !== move.color) {
    goal = 'force mate'
    goalAchieved = true
    evidence.push('principal variation ends in checkmate')
  } else if (materialGain >= 5) {
    goal = 'win decisive material'
    goalAchieved = true
    evidence.push(`principal variation gains ${materialGain} material points`)
  } else if (pressureGain >= 3) {
    goal = 'increase king attack'
    goalAchieved = true
    evidence.push(`king-zone pressure increases by ${pressureGain}`)
  } else if (materialGain >= 3) {
    goal = 'convert material advantage'
    goalAchieved = true
    evidence.push(`principal variation gains ${materialGain} material points`)
  }

  return { motifs: [...motifs], goal, goalAchieved, evidence }
}

export function motifReasonSummary(evidence: MotifEvidence): string[] {
  const reasons = evidence.motifs.map((motif) => `Motif detected: ${motif}`)
  if (evidence.goal && evidence.goalAchieved) reasons.push(`Goal detected: ${evidence.goal}`)
  return reasons
}
