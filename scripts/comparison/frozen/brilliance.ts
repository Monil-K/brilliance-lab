import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { MoveAnalysis } from './labels'
import type { HumanMovePrediction } from './maia'
import { humanDifficultyEvidence, type HumanDifficultyEvidence } from './humanDifficulty.ts'
import { detectMotifs, motifReasonSummary, type MotifEvidence } from './motifs.ts'

const pieceValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export type BrillianceAssessment = {
  score: number
  label: 'Brilliant' | 'Great' | null
  reasons: string[]
}

export type BrillianceProofCategory = 'quiet-tactic' | 'forcing-tactic' | 'strategic' | 'endgame'

export type BrillianceProof = {
  category: BrillianceProofCategory
  motif: string
  goal: string
  counterfactualGain?: number
  depthStable?: boolean
  bestDefenseSurvives?: boolean
  tablebaseLike?: boolean
}

export type BrillianceEvidence = {
  objective: {
    sound: boolean
    exactBest: boolean
    loss: number
    maxSoundLoss: number
    depth: number
    bestMove: string
    bestScore: number
    playedScore: number
  }
  human: HumanDifficultyEvidence | null
  motifs: MotifEvidence
  goal: {
    type: string | null
    achieved: boolean
    evidence: string[]
  }
  proof: {
    principalVariation: string[]
    sacrificeRealized: boolean
    quietProof: boolean
    forcingProof: boolean
    strategicProof: boolean
    endgameProof: boolean
    externalProof: boolean
    category: BrillianceProofCategory | null
    counterfactualGain: number | null
    depthStable: boolean | null
    bestDefenseSurvives: boolean | null
  }
  sacrifice: {
    offered: Array<{ square: Square, value: number, piece: PieceSymbol, moved: boolean }>
    materialInvestment: number
    realized: boolean
  }
  verdict: {
    score: number
    label: BrillianceAssessment['label']
    verified: boolean
    failure: VerifiedBrilliance['failure']
    reasons: string[]
  }
}

export type VerifiedBrilliance = {
  assessment: BrillianceAssessment
  verified: boolean
  failure: 'classifier' | 'unrealized-sacrifice' | 'unproven-non-sacrifice' | null
  evidence: BrillianceEvidence
}

export type BrillianceConfig = {
  maxSoundLoss: number
  exactBestLoss: number
  soundnessWeight: number
  sacrificePerPoint: number
  sacrificeCap: number
  minimumSacrifice: number
  brilliantThreshold: number
  greatThreshold: number
  checkBonus: number
  mateBonus: number
  quietBonus: number
  pressureBonusCap: number
  developmentBonus: number
}

export const defaultBrillianceConfig: BrillianceConfig = {
  maxSoundLoss: 25,
  exactBestLoss: 8,
  soundnessWeight: 35,
  sacrificePerPoint: 8,
  sacrificeCap: 40,
  minimumSacrifice: 14,
  brilliantThreshold: 60,
  greatThreshold: 48,
  checkBonus: 10,
  mateBonus: 25,
  quietBonus: 5,
  pressureBonusCap: 12,
  developmentBonus: 5,
}

type OfferedMaterial = { square: Square, value: number, piece: PieceSymbol, moved: boolean }

function opponentColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function materialBalance(board: Chess, color: Color): number {
  return board.board().flat().reduce((total, piece) => {
    if (!piece || piece.type === 'k') return total
    return total + (piece.color === color ? pieceValue[piece.type] : -pieceValue[piece.type])
  }, 0)
}

function remainingNonKingMaterial(board: Chess): number {
  return board.board().flat().reduce((total, piece) => piece && piece.type !== 'k' ? total + pieceValue[piece.type] : total, 0)
}

function isEndgame(board: Chess): boolean {
  const queens = board.board().flat().filter((piece) => piece?.type === 'q').length
  return queens === 0 || remainingNonKingMaterial(board) <= 16
}

function quietMove(move: Move): boolean {
  return !move.captured && !move.san.includes('+') && !move.san.includes('#') && !move.promotion
}

function offeredMaterial(before: Chess, move: Move): OfferedMaterial[] {
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  const opponent = move.color === 'w' ? 'b' : 'w'
  const legalCaptureTargets = new Set(after.moves({ verbose: true }).filter((reply) => Boolean(reply.captured)).map((reply) => reply.to))
  const offered: OfferedMaterial[] = []

  for (const piece of after.board().flat()) {
    if (!piece || piece.color !== move.color || piece.type === 'k' || !legalCaptureTargets.has(piece.square)) continue
    const moved = piece.square === move.to
    if (!moved && before.isAttacked(piece.square, opponent)) continue
    const capturedValue = moved && move.captured ? pieceValue[move.captured] : 0
    const value = Math.max(0, pieceValue[piece.type] - capturedValue)
    if (value > 0) offered.push({ square: piece.square, value, piece: piece.type, moved })
  }
  return offered
}

export function principalVariationRealizesSacrifice(before: Chess, move: Move, principalVariation: string[]): boolean {
  return principalVariationRealizesOfferedSacrifice(before, move, principalVariation, offeredMaterial(before, move))
}

function principalVariationRealizesOfferedSacrifice(before: Chess, move: Move, principalVariation: string[], offered: OfferedMaterial[]): boolean {
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  const trackedSquares = new Set(offered.map((candidate) => candidate.square))
  if (trackedSquares.size === 0) return false
  const continuation = principalVariationContinuation(move, principalVariation)
  for (const [index, uci] of continuation.entries()) {
    try {
      const mover = after.turn()
      const played = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      if (mover !== move.color && trackedSquares.delete(played.to) && played.captured) {
        // A piece still on its offered square may just be exchanged several moves later.
        // If the very next move takes back equal or greater value there, no investment
        // has been demonstrated by that capture. Keep tracking any other offers.
        const next = continuation[index + 1]
        if (next && offered.some(o => o.square === played.to) && next.slice(2, 4) === played.to
          && pieceValue[played.piece] >= pieceValue[played.captured]) continue
        return true
      }
      if (mover === move.color && trackedSquares.delete(played.from)) trackedSquares.add(played.to)
    } catch {
      return false
    }
  }
  return false
}

function principalVariationContinuation(move: Move, principalVariation: string[]): string[] {
  return principalVariation[0] === move.lan ? principalVariation.slice(1) : principalVariation
}

function principalVariationContainsPromotion(before: Chess, move: Move, principalVariation: string[], color: Color): boolean {
  const board = new Chess(before.fen())
  board.move({ from: move.from, to: move.to, promotion: move.promotion })
  for (const uci of principalVariationContinuation(move, principalVariation)) {
    try {
      const mover = board.turn()
      const played = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      if (mover === color && played.promotion) return true
    } catch {
      return false
    }
  }
  return false
}

function playPrincipalVariation(before: Chess, move: Move, principalVariation: string[]): Chess | null {
  const board = new Chess(before.fen())
  board.move({ from: move.from, to: move.to, promotion: move.promotion })
  const continuation = principalVariationContinuation(move, principalVariation)
  for (const uci of continuation) {
    try {
      board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      return null
    }
  }
  return board
}

function newlyAttackedMaterial(before: Chess, after: Chess, attacker: Color): number {
  let total = 0
  for (const piece of after.board().flat()) {
    if (!piece || piece.color === attacker || piece.type === 'k') continue
    if (!before.isAttacked(piece.square, attacker) && after.isAttacked(piece.square, attacker)) total += pieceValue[piece.type]
  }
  return total
}

export function principalVariationProvesQuietTactic(before: Chess, move: Move, principalVariation: string[], offered: OfferedMaterial[] = offeredMaterial(before, move)): boolean {
  if (!quietMove(move)) return false
  if (offered.length > 0) return false
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  const newlyAttacked = newlyAttackedMaterial(before, after, move.color)
  if (newlyAttacked < 5 && kingZonePressure(after, move.color) - kingZonePressure(before, move.color) < 3) return false
  const finalBoard = playPrincipalVariation(before, move, principalVariation)
  if (!finalBoard) return false
  if (finalBoard.isCheckmate() && finalBoard.turn() !== move.color) return true
  const materialGain = materialBalance(finalBoard, move.color) - materialBalance(before, move.color)
  return materialGain >= 5
}

export function principalVariationProvesEndgameResource(before: Chess, move: Move, principalVariation: string[], offered: OfferedMaterial[] = offeredMaterial(before, move)): boolean {
  if (!isEndgame(before)) return false
  const finalBoard = playPrincipalVariation(before, move, principalVariation)
  if (!finalBoard) return false
  const continuation = principalVariationContinuation(move, principalVariation)
  if (continuation.length === 0) return false
  if (move.promotion && move.promotion !== 'q' && finalBoard.isCheckmate() && finalBoard.turn() !== move.color) return true
  if (finalBoard.isCheckmate() && finalBoard.turn() !== move.color) return true
  const materialGain = materialBalance(finalBoard, move.color) - materialBalance(before, move.color)
  const promoted = Boolean(move.promotion) || principalVariationContainsPromotion(before, move, principalVariation, move.color)
  if (promoted && materialGain >= 3) return true
  if (materialGain >= 8) return true
  return offered.length === 0 && materialGain >= 5
}

export function principalVariationProvesStrategicResource(before: Chess, move: Move, principalVariation: string[], offered: OfferedMaterial[] = offeredMaterial(before, move)): boolean {
  if (isEndgame(before)) return false
  if (offered.length > 0) return false
  const continuation = principalVariationContinuation(move, principalVariation)
  if (continuation.length === 0) return false
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  const finalBoard = playPrincipalVariation(before, move, principalVariation)
  if (!finalBoard) return false
  if (finalBoard.isCheckmate() && finalBoard.turn() !== move.color) return true
  const materialGain = materialBalance(finalBoard, move.color) - materialBalance(before, move.color)
  if (materialGain < 5) return false
  const opponent = opponentColor(move.color)
  const attackRelief = attackedMaterial(before, opponent) - attackedMaterial(after, opponent)
  const pressureRelief = kingZonePressure(before, opponent) - kingZonePressure(after, opponent)
  return pressureRelief > 0 || attackRelief >= 3
}

export function principalVariationProvesForcingTactic(before: Chess, move: Move, principalVariation: string[], offered: OfferedMaterial[] = offeredMaterial(before, move)): boolean {
  if (offered.length > 0) return false
  if (!forcingStart(before, move)) return false
  const continuation = principalVariationContinuation(move, principalVariation)
  if (continuation.length === 0) return false
  const finalBoard = playPrincipalVariation(before, move, principalVariation)
  if (!finalBoard) return false
  if (finalBoard.isCheckmate() && finalBoard.turn() !== move.color) return true
  const materialGain = materialBalance(finalBoard, move.color) - materialBalance(before, move.color)
  if (materialGain >= 5) return true
  const pressureGain = kingZonePressure(finalBoard, move.color) - kingZonePressure(before, move.color)
  return pressureGain >= 4 && materialGain >= 3
}

function attackedMaterial(board: Chess, attacker: Color): number {
  let total = 0
  board.board().flat().forEach((piece) => {
    if (piece && piece.color !== attacker && piece.type !== 'k' && board.isAttacked(piece.square, attacker)) total += pieceValue[piece.type]
  })
  return total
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

function forcingStart(before: Chess, move: Move): boolean {
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })
  if (after.isCheckmate() || after.inCheck()) return true
  const motifs = detectMotifs(before, move).motifs
  return motifs.includes('fork or multi-threat') || motifs.includes('deflection or removing defender') || motifs.includes('forcing check')
}

export function assessBrilliance(before: Chess, move: Move, analysis: MoveAnalysis, overrides: Partial<BrillianceConfig> = {}): BrillianceAssessment {
  return assessBrillianceWithEvidence(before, move, analysis, overrides, offeredMaterial(before, move))
}

function assessBrillianceWithEvidence(before: Chess, move: Move, analysis: MoveAnalysis, overrides: Partial<BrillianceConfig>, offered: OfferedMaterial[]): BrillianceAssessment {
  const config = { ...defaultBrillianceConfig, ...overrides }
  const reasons: string[] = []
  const after = new Chess(before.fen())
  after.move({ from: move.from, to: move.to, promotion: move.promotion })

  const loss = analysis.loss
  const soundness = Math.max(0, config.soundnessWeight * (1 - loss / Math.max(1, config.maxSoundLoss)))
  if (loss <= config.exactBestLoss) reasons.push('Matches the engine’s strongest play')
  else if (loss <= config.maxSoundLoss) reasons.push('Stays very close to the engine’s best move')

  const primaryOffer = offered.sort((a, b) => b.value - a.value)[0]
  const apparentInvestment = primaryOffer?.value ?? 0
  const sacrifice = Math.min(config.sacrificeCap, apparentInvestment * config.sacrificePerPoint)
  if (sacrifice >= config.minimumSacrifice && primaryOffer) {
    const name = primaryOffer.piece === 'q' ? 'queen' : primaryOffer.piece === 'r' ? 'rook' : 'piece'
    reasons.push(primaryOffer.moved ? `Offers a ${name} for tactical compensation` : `Allows a ${name} to be taken as part of a deeper tactical idea`)
  }

  let forcing = 0
  if (after.isCheckmate()) {
    forcing = config.mateBonus
    reasons.push('Forces checkmate')
  } else if (after.inCheck()) {
    forcing = config.checkBonus
    reasons.push('Creates a forcing check')
  } else if (move.captured) {
    forcing = 4
  }

  const quietBonus = !move.captured && !move.san.includes('+') && !move.san.includes('#') && apparentInvestment === 0 ? config.quietBonus : 0
  if (quietBonus) reasons.push('Uses a difficult quiet move rather than an obvious capture or check')

  const attackGain = Math.max(0, attackedMaterial(after, move.color) - attackedMaterial(before, move.color))
  const kingPressureGain = Math.max(0, kingZonePressure(after, move.color) - kingZonePressure(before, move.color))
  const pressureBonus = Math.min(config.pressureBonusCap, attackGain * 2 + kingPressureGain * 2)
  if (kingPressureGain >= 2) reasons.push('Builds a stronger attack around the enemy king')
  if (attackGain >= 3) reasons.push('Creates multiple threats or overloads an important defender')
  if (move.captured && (after.inCheck() || kingPressureGain > 0)) reasons.push('Removes a defender with tempo, a deflection-style tactical motif')

  const homeRank = move.color === 'w' ? '1' : '8'
  const developmentBonus = (move.piece === 'n' || move.piece === 'b') && move.from[1] === homeRank && move.to[1] !== homeRank
    ? config.developmentBonus
    : 0
  if (developmentBonus && kingPressureGain > 0) reasons.push('Develops a piece while increasing attacking pressure')
  motifReasonSummary(detectMotifs(before, move)).forEach((reason) => {
    if (!reasons.includes(reason)) reasons.push(reason)
  })

  const score = Math.round(Math.min(100, soundness + sacrifice + forcing + quietBonus + pressureBonus + developmentBonus))
  const isSound = loss <= config.maxSoundLoss
  const label = isSound && sacrifice >= config.minimumSacrifice && score >= config.brilliantThreshold
    ? 'Brilliant'
    : isSound && score >= config.greatThreshold
      ? 'Great'
      : null

  return { score, label, reasons }
}

function buildBrillianceEvidence(
  move: Move,
  analysis: MoveAnalysis,
  principalVariation: string[],
  assessment: BrillianceAssessment,
  config: BrillianceConfig,
  offered: OfferedMaterial[],
  motifEvidence: MotifEvidence,
  verification: {
    verified: boolean
    failure: VerifiedBrilliance['failure']
    sacrificeRealized: boolean
    quietProof: boolean
    forcingProof: boolean
    strategicProof: boolean
    endgameProof: boolean
    externalProof: boolean
  },
  proof?: BrillianceProof,
  humanPredictions: HumanMovePrediction[] = [],
): BrillianceEvidence {
  return {
    objective: {
      sound: analysis.loss <= config.maxSoundLoss,
      exactBest: analysis.loss <= config.exactBestLoss,
      loss: analysis.loss,
      maxSoundLoss: config.maxSoundLoss,
      depth: analysis.depth,
      bestMove: analysis.bestMove,
      bestScore: analysis.bestScore,
      playedScore: analysis.playedScore,
    },
    human: humanPredictions.length ? humanDifficultyEvidence(humanPredictions, move.lan) : null,
    motifs: motifEvidence,
    goal: {
      type: motifEvidence.goal,
      achieved: motifEvidence.goalAchieved,
      evidence: motifEvidence.evidence,
    },
    proof: {
      principalVariation,
      sacrificeRealized: verification.sacrificeRealized,
      quietProof: verification.quietProof,
      forcingProof: verification.forcingProof,
      strategicProof: verification.strategicProof,
      endgameProof: verification.endgameProof,
      externalProof: verification.externalProof,
      category: proof?.category ?? null,
      counterfactualGain: proof?.counterfactualGain ?? null,
      depthStable: proof?.depthStable ?? null,
      bestDefenseSurvives: proof?.bestDefenseSurvives ?? null,
    },
    sacrifice: {
      offered,
      materialInvestment: offered[0]?.value ?? 0,
      realized: verification.sacrificeRealized,
    },
    verdict: {
      score: assessment.score,
      label: assessment.label,
      verified: verification.verified,
      failure: verification.failure,
      reasons: assessment.reasons,
    },
  }
}

export function verifyBrilliance(
  before: Chess,
  move: Move,
  analysis: MoveAnalysis,
  principalVariation: string[],
  overrides: Partial<BrillianceConfig> = {},
  proof?: BrillianceProof,
  humanPredictions: HumanMovePrediction[] = [],
): VerifiedBrilliance {
  const config = { ...defaultBrillianceConfig, ...overrides }
  const offered = offeredMaterial(before, move).sort((a, b) => b.value - a.value)
  const assessment = assessBrillianceWithEvidence(before, move, analysis, overrides, offered)
  const sacrificeRealized = principalVariationRealizesOfferedSacrifice(before, move, principalVariation, offered)
  const exactAndDeep = analysis.loss <= config.exactBestLoss && analysis.depth >= 12
  const quietProof = exactAndDeep && principalVariationProvesQuietTactic(before, move, principalVariation, offered)
  const forcingProof = exactAndDeep && principalVariationProvesForcingTactic(before, move, principalVariation, offered)
  const strategicProof = exactAndDeep && principalVariationProvesStrategicResource(before, move, principalVariation, offered)
  const endgameProof = exactAndDeep && principalVariationProvesEndgameResource(before, move, principalVariation, offered)
  const externalProof = Boolean(proof
    && analysis.loss <= config.exactBestLoss
    && analysis.depth >= (proof.category === 'endgame' ? 12 : 15)
    && proof.bestDefenseSurvives
    && proof.depthStable
    && (proof.counterfactualGain ?? 0) >= (proof.category === 'strategic' ? 120 : 80))
  const needsPvMotifs = principalVariation.length > 0 && (sacrificeRealized || quietProof || forcingProof || strategicProof || endgameProof || externalProof)
  const motifEvidence = detectMotifs(before, move, needsPvMotifs ? principalVariation : [])
  const withEvidence = (
    finalAssessment: BrillianceAssessment,
    verified: boolean,
    failure: VerifiedBrilliance['failure'],
  ): VerifiedBrilliance => ({
    assessment: finalAssessment,
    verified,
    failure,
    evidence: buildBrillianceEvidence(move, analysis, principalVariation, finalAssessment, config, offered, motifEvidence, {
      verified,
      failure,
      sacrificeRealized,
      quietProof,
      forcingProof,
      strategicProof,
      endgameProof,
      externalProof,
    }, proof, humanPredictions),
  })

  if (!sacrificeRealized && (quietProof || forcingProof || strategicProof || endgameProof || externalProof)) {
    const category = proof?.category ?? (quietProof ? 'quiet-tactic' : forcingProof ? 'forcing-tactic' : strategicProof ? 'strategic' : 'endgame')
    const motif = proof?.motif ?? (quietProof ? 'quiet tactical threat' : forcingProof ? 'forcing tactical sequence' : strategicProof ? 'defensive conversion resource' : 'endgame resource')
    const goal = proof?.goal ?? (quietProof
      ? 'win decisive material after best defense'
      : forcingProof
        ? 'force mate or win decisive material after best defense'
        : strategicProof
          ? 'convert the position after neutralizing the opponent’s best practical threats'
          : 'convert the endgame by force')
    return withEvidence({
      ...assessment,
      score: Math.max(config.brilliantThreshold, assessment.score),
      label: 'Brilliant',
      reasons: [
        ...assessment.reasons,
        ...motifReasonSummary(motifEvidence),
        `Verified ${category} brilliance: ${motif}`,
        `Goal achieved: ${goal}`,
        'Non-sacrifice proof survived exact-best, depth, and principal-variation verification gates',
      ],
    }, true, null)
  }
  if (assessment.label === 'Great'
    && sacrificeRealized
    && analysis.loss <= config.exactBestLoss
    && assessment.score >= config.brilliantThreshold - 5
    && assessment.reasons.some((reason) => reason.includes('deflection') || reason.includes('forcing check'))
  ) {
    return withEvidence({
      ...assessment,
      score: Math.max(config.brilliantThreshold, assessment.score),
      label: 'Brilliant',
      reasons: [...assessment.reasons, 'Verified as a borderline brilliant sacrifice because the best line realizes the tactical investment'],
    }, true, null)
  }
  if (assessment.label !== 'Brilliant') return withEvidence(assessment, false, 'classifier')
  if (!sacrificeRealized) {
    return withEvidence(assessment, false, offered.length > 0 ? 'unrealized-sacrifice' : 'unproven-non-sacrifice')
  }
  return withEvidence(assessment, true, null)
}
