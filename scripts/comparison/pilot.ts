// Freeze the decision policy used in the 100-game pilot. The shared depth
// checks, original evidenceGap and checkDeclinedOffer are unchanged.
import type { Chess, Move } from 'chess.js'
import { checkMove, type Engine } from '../../src/lib/analysis'
import { defaultBrillianceConfig } from '../../src/lib/brilliance'
import { checkDeclinedOffer, evidenceGap } from '../../src/lib/candidateEvidence'
import type { MoveAnalysis } from '../../src/lib/labels'
import type { EngineScore } from '../../src/lib/stockfish'

function needsConfirmation(result: Awaited<ReturnType<typeof checkMove>>) {
  const {analysis, proof, book, bareKing} = result
  if (book || bareKing) return false
  if (result.candidate || proof.assessment.label === 'Brilliant') return true
  // Expand the shortlist, never the conditions for awarding a candidate.
  const cfg = defaultBrillianceConfig
  return analysis.loss <= cfg.exactBestLoss && proof.assessment.score >= cfg.brilliantThreshold - 5
    && proof.evidence.sacrifice.offered.some(offer => offer.value >= 2)
}

export async function analyzeMove(engine: Engine, board: Chess, move: Move, baseline?: EngineScore) {
  let result = await checkMove(engine, board, move, 12, baseline)
  const checks = [{depth:result.analysis.depth, candidate: result.candidate}]
  let confirmation: MoveAnalysis['confirmation'] = 'screened'
  // Only confirmed moves can become candidates. Never promote an unstable line.
  let confirmedCost = result.analysis.loss
  if (needsConfirmation(result) && board.moves().length > 1) {
    const first = await checkMove(engine, board, move, 15)
    result = await checkMove(engine, board, move, 18)
    confirmedCost = Math.max(first.analysis.loss, result.analysis.loss)
    checks.push({depth:first.analysis.depth, candidate:first.candidate}, {depth:result.analysis.depth,candidate:result.candidate})
    confirmation = first.candidate === result.candidate ? 'stable' : 'unstable'
  }
  const { analysis, proof, book } = result
  const confirmed = confirmation === 'stable' && result.candidate
  let gap = confirmed ? evidenceGap(board, analysis.line ?? []) : null
  const acceptance = gap && proof.evidence.proof.sacrificeRealized
      && confirmedCost <= defaultBrillianceConfig.exactBestLoss && analysis.line?.[1]?.slice(2,4) !== move.to
    ? await checkDeclinedOffer(engine, board, move) : null
  if (acceptance) gap = null
  const accepted = confirmed && !gap
  const reasons = book ? [`Opening theory: ${book.eco} · ${book.opening}`]
    : confirmation === 'unstable' ? ['Depths 15 and 18 disagree. Brilliance is unconfirmed.']
    : acceptance ? ['The strongest line declines the offer. Stockfish favors the mover if the opponent takes the piece at both checked depths.']
    : gap ? [gap]
    : result.routine ? ['A forced move or routine conversion needs more evidence of creativity.']
    : proof.assessment.reasons
  const label = book ? 'Book' : accepted ? 'Brilliant'
    : !gap && !result.routine && proof.assessment.label && !analysis.mate ? 'Great' : analysis.label
  return { ...analysis, label, acceptance, evidenceGap:gap, confirmedCost, confirmation, checks, reasons, brillianceScore: proof.assessment.score } satisfies MoveAnalysis
}

