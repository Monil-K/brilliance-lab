import { Chess, type Move } from 'chess.js'
import { defaultBrillianceConfig, verifyBrilliance } from '../../../src/lib/brilliance'
import { checkDeclinedOffer, evidenceGap } from './candidateEvidence'
import { alternativeWins, exposedPiece, investedOffer, winning } from './sacrifice'
import { classifyMove, type MoveAnalysis } from '../../../src/lib/labels'
import { identifyBookMove } from '../../../src/lib/openingBook'
import type { EngineScore, StockfishClient } from '../../../src/lib/stockfish'

export type Engine = Pick<StockfishClient, 'analyze'>

export function engineMove(board: Chess, uci: string) {
  return board.move({from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4]})
}

// Centipawn arithmetic is meaningful only for two non-mate evaluations.
export function compareScores(best: EngineScore, played: EngineScore) {
  if (best.mate === null && played.mate === null) return classifyMove(best.centipawns, played.centipawns)
  if ((best.mate ?? 0) > 0 && (played.mate ?? 0) <= 0) return classifyMove(300, 0)
  if ((played.mate ?? 0) < 0 && (best.mate ?? 0) >= 0) return classifyMove(300, 0)
  return classifyMove(0, 0)
}

export async function checkMove(engine: Engine, board: Chess, move: Move, depth: number, baseline?: EngineScore) {
  const best = baseline ?? await engine.analyze(board, depth)
  const played = best.bestMove === move.lan ? best : await engine.analyze(board, depth, move.lan)
  const actual = Math.min(best.depth, played.depth)
  if (actual < depth || played.bestMove !== move.lan || played.pv[0] !== move.lan) {
    throw new Error('Incomplete Stockfish result. Retry analysis.')
  }
  const replay = new Chess(board.fen())
  for (const uci of played.pv) engineMove(replay, uci)
  const analysis: MoveAnalysis = {
    ...compareScores(best, played), depth: actual, bestMove: best.bestMove, bestScore: best.centipawns,
    playedScore: played.centipawns, mate: played.mate, bestMate: best.mate, line: played.pv,
  }
  const proof = verifyBrilliance(board, move, analysis, played.pv)
  const book = identifyBookMove(board, move)
  // Routine conversions against a bare king are negative controls, even with a long mating PV.
  const bareKing = board.board().flat().every(p => !p || p.color === move.color || p.type === 'k')
  // A forced reply or collecting an undefended major piece is insufficient
  // evidence of creativity even if the engine eventually wins more material.
  const routine = proof.verified && (board.moves().length === 1 || move.san.endsWith('#')
    || ((move.captured === 'q' || move.captured === 'r') && !proof.evidence.proof.sacrificeRealized
      && !repliesToCapture(board, move)))
  const candidate = !book && !bareKing && !routine && (played.mate ?? 0) >= 0 && proof.verified
  return { analysis, proof, candidate, book, routine, bareKing }
}

function repliesToCapture(board: Chess, move: Move) {
  const after = new Chess(board.fen())
  engineMove(after, move.lan)
  return after.moves({verbose:true}).some(reply => reply.to === move.to && reply.captured)
}

type Check = Awaited<ReturnType<typeof checkMove>>

function needsConfirmation(result: Check, exposed: boolean) {
  const {analysis, proof, book, bareKing} = result
  if (book || bareKing) return false
  if (result.candidate || proof.assessment.label === 'Brilliant') return true
  // Allow a noisy shallow score on a real piece offer. Deep limits stay fixed.
  if (exposed && analysis.loss <= 40 && analysis.playedScore >= -100) return true
  const cfg = defaultBrillianceConfig
  return analysis.loss <= cfg.exactBestLoss && proof.assessment.score >= cfg.brilliantThreshold - 5
    && proof.evidence.sacrifice.offered.some(offer => offer.value >= 2)
}

function eligible(result: Check) {
  const a = result.analysis
  return !result.routine && (a.mate ?? 0) >= 0 && a.playedScore >= -100
    && a.loss <= defaultBrillianceConfig.maxSoundLoss
}

export async function analyzeMove(engine: Engine, board: Chess, move: Move, baseline?: EngineScore) {
  const screen = await checkMove(engine, board, move, 12, baseline)
  const checks = [{depth:screen.analysis.depth, candidate:screen.candidate}]
  const exposed = exposedPiece(board, move, screen.proof.evidence.sacrifice.offered)
  let result = screen
  let confirmation: MoveAnalysis['confirmation'] = 'screened'
  let confirmedCost = screen.analysis.loss
  let acceptance: MoveAnalysis['acceptance'] = null
  let gap: string | null = null
  let accepted = false
  let invested = false
  // A sole legal response cannot receive a brilliance label. Its depth-12
  // score still supplies the ordinary evaluation for replay.
  const shortlisted = needsConfirmation(screen, exposed)
  const forced = shortlisted && board.moves().length === 1
  if (shortlisted && !forced) {
    const first = await checkMove(engine, board, move, 15)
    result = await checkMove(engine, board, move, 18)
    const pair = [first,result]
    confirmedCost = Math.max(...pair.map(r=>r.analysis.loss))
    const sound = pair.every(eligible) && !move.san.endsWith('#')
    const investments = pair.map(r=>investedOffer(board,move,r.proof.evidence.sacrifice.offered,r.analysis.line ?? []))
    invested = sound && investments.every(Boolean)
    const declined = pair.every(r=>r.analysis.line?.[1]) && pair.some(r=>r.analysis.line?.[1]?.slice(2,4) !== move.to)
    if (sound && exposed && !invested && declined && confirmedCost <= defaultBrillianceConfig.exactBestLoss) {
      acceptance = await checkDeclinedOffer(engine, board, move)
    }
    const supported = pair.map((r,i)=>sound && (investments[i] || !!acceptance ||
      (r.candidate && !r.proof.evidence.proof.sacrificeRealized && !evidenceGap(board,r.analysis.line ?? []))))
    checks.push(...pair.map((r,i)=>({depth:r.analysis.depth,candidate:supported[i]})))
    confirmation = supported[0] === supported[1] ? 'stable' : 'unstable'
    accepted = supported.every(Boolean)
    if (accepted && pair.some(r=>winning(r.analysis))) {
      // A declined trap is meaningful even with other winning moves when
      // taking loses another two pawns or allows mate at both depths.
      const trap = acceptance?.every(line => {
        const root = line.depth === 15 ? first.analysis : result.analysis
        return !root.mate && (line.mate !== null ? line.mate < 0 : -(line.cp ?? 0) >= root.playedScore + 200)
      })
      const sacrifice = invested || acceptance
      if (!sacrifice) gap = 'Already winning. The line shows no confirmed piece sacrifice.'
      else if (!trap && await alternativeWins(engine, board, move, result.analysis)) {
        gap = 'Stockfish found another decisive continuation.'
      }
    }
    if (!accepted && pair.some(r=>r.candidate || r.proof.assessment.label === 'Brilliant')) {
      gap = !sound ? 'The move did not meet the soundness and position checks at both depths.'
        : 'The tactical evidence did not hold up at both depths.'
    }
    accepted &&= !gap
  }
  const {analysis,proof,book} = result
  const reasons = book ? [`Opening theory: ${book.eco} · ${book.opening}`]
    : forced ? ['This is the only legal reply.']
    : gap ? [gap]
    : acceptance ? ['Stockfish checked taking the offered piece at both depths and found compensation for the mover.']
    : invested ? ['The offered piece costs material after recaptures at both depths.', ...proof.assessment.reasons]
    : result.routine ? ['A forced move or routine conversion needs more evidence of creativity.']
    : proof.assessment.reasons
  const label = book ? 'Book' : accepted ? 'Brilliant'
    : !forced && !gap && !result.routine && proof.assessment.label && !analysis.mate ? 'Great' : analysis.label
  return { ...analysis, label, acceptance, evidenceGap:gap, confirmedCost, confirmation, checks, reasons,
    brillianceScore: accepted ? Math.max(defaultBrillianceConfig.brilliantThreshold,proof.assessment.score) : proof.assessment.score } satisfies MoveAnalysis
}

export function evaluationText(result: MoveAnalysis) {
  if (result.mate) return result.mate > 0 ? `Mate in ${result.mate}` : `Opponent mates in ${-result.mate}`
  if (result.bestMate) return result.bestMate > 0 ? 'Missed a forced mate' : 'Avoided a mating line'
  return `Lost ${(result.loss / 100).toFixed(2)} pawns`
}
