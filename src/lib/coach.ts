import type { Chess, Move } from 'chess.js'
import { analyzeMove, checkMove, compareScores, engineMove, type Engine } from './analysis'
import { copyBoard } from './game'
import { humanResponsePressure } from './humanDifficulty'
import { predictHumanMoves, type HumanMovePrediction } from './maia'
import { buildResponseSet, creativityLossBudget, selectSetup, type SetupCandidate } from './planner'
import type { EngineScore } from './stockfish'

export type Plan = {
  kind: 'immediate' | 'setup'
  move: string
  accuracyCost: number
  responses: SetupCandidate['responses']
  defense?: string
  line?: string[]
}
type Settings = { elo: number, creativity: number, useMaia: boolean, signal?: AbortSignal }
type Option = { move: Move, loss: number, score: number, evaluation: number }

function safe(best: EngineScore, played: EngineScore, budget: number) {
  if (best.mate && best.mate > 0) return (played.mate ?? 0) > 0
  if ((played.mate ?? 0) < 0) return false
  return compareScores(best, played).loss <= budget
}

function legalMove(moves: Move[], uci: string) {
  const move = moves.find(m => m.lan === uci)
  if (!move) throw new Error('Stockfish returned an illegal move.')
  return move
}

async function findTarget(engine: Engine, future: Chess, suggested?: string) {
  const best = await engine.analyze(future, 12)
  const legal = future.moves({verbose:true})
  const moves = [legalMove(legal, best.bestMove)]
  // A previous PV may point to a different, still sound target.
  const alternative = legal.find(m => m.lan === suggested && m.lan !== best.bestMove)
  if (alternative) moves.push(alternative)
  for (const move of moves) {
    const result = await analyzeMove(engine, future, move, best)
    if (result.label === 'Brilliant') return { continuation: move.lan, brilliance: result.brillianceScore, line: result.line, checks: result.checks }
  }
  return { continuation: undefined, brilliance: 0 }
}

async function repliesFor(engine: Engine, after: Chess, defense: EngineScore, human: HumanMovePrediction[], defenseOnly = false) {
  const forcing = after.moves({verbose:true}).filter(m => m.captured || /[+#]/.test(m.san)).map(m => m.lan)
  const replies = buildResponseSet(human, defense.bestMove, forcing, defenseOnly ? 1 : 5)
  const responses = []
  for (const reply of replies) {
    const future = copyBoard(after)
    engineMove(future, reply.move)
    const target = future.isGameOver() ? {continuation: undefined, brilliance: 0}
      : await findTarget(engine, future, reply.source === 'engine' ? defense.pv[1] : undefined)
    responses.push({...reply, ...target, verifiedBrilliant: !!target.continuation})
  }
  return responses
}

// A PV is a preview. Only show a separate target after confirming the reply
// at both depths and running the normal detector from the resulting board.
export async function extendImmediate(engine: Engine, board: Chess, move: Move,
  result: Awaited<ReturnType<typeof analyzeMove>>): Promise<Plan> {
  const base: Plan = {kind:'immediate',move:move.lan,accuracyCost:result.confirmedCost,responses:[],line:result.line}
  const after = copyBoard(board)
  engineMove(after, move.lan)
  if (after.isGameOver() || !result.line || result.line.length < 3) return base
  const future = copyBoard(after)
  engineMove(future, result.line[1])
  if (future.isGameOver()) return base
  const target = await findTarget(engine, future, result.line[2])
  if (!target.continuation) return base
  for (const depth of [15,18]) {
    const defense = await engine.analyze(after, depth)
    if (defense.depth < depth) throw new Error('Incomplete defense search.')
    if (defense.bestMove !== result.line[1]) return base
  }
  return {...base, defense:result.line[1], responses:[{...target, move:result.line[1],
    verifiedBrilliant:true, probability:0, source:'engine'}]}
}

// Shared by the UI and the blind discovery runner. No expected move is accepted.
export async function searchPosition(engine: Engine, board: Chess, settings: Settings) {
  let degraded = false
  let unstable = false
  const rejected: string[] = []
  // Keep search diagnostics independent of any puzzle or annotated move.
  const setups: {move:string, score:number, defense?:string, targets?:string[], rejection?:string}[] = []
  const finish = (plan: Plan | null) => ({ plan, degraded, unstable, rejected, setups })
  if (board.isGameOver()) return finish(null)
  const budget = creativityLossBudget(settings.creativity)
  const legal = board.moves({verbose:true})
  const best = await engine.analyze(board, 12)
  const first = legalMove(legal, best.bestMove)
  const direct = await analyzeMove(engine, board, first, best)
  if (direct.label === 'Brilliant' && direct.confirmedCost <= budget) {
    return finish(await extendImmediate(engine, board, first, direct))
  }
  unstable = direct.confirmation === 'unstable'

  const quick = await engine.analyze(board, 6)
  const preliminary: Option[] = []
  for (const move of legal) {
    const {analysis, proof} = await checkMove(engine, board, move, 6, quick)
    preliminary.push({move, loss: analysis.loss, score:proof.assessment.score, evaluation:analysis.playedScore})
  }
  // Always include the baseline. A worse evaluation cannot increase priority.
  const pool = preliminary.filter(x => x.move.lan !== first.lan)
    .sort((a,b) => (b.score - b.loss) - (a.score - a.loss))
  const options: Option[] = [{move:first,loss:0,score:direct.brillianceScore,evaluation:best.centipawns}]
  for (const {move} of pool.slice(0, 4 + Math.floor(settings.creativity / 25))) {
    const result = await analyzeMove(engine, board, move, best)
    unstable ||= result.confirmation === 'unstable'
    if (result.confirmedCost > budget || (result.mate ?? 0) < 0) continue
    if (result.label === 'Brilliant') {
      return finish(await extendImmediate(engine, board, move, result))
    }
    options.push({move,loss:result.loss,score:result.brillianceScore,evaluation:result.playedScore})
  }

  const candidates: SetupCandidate[] = []
  const shortlist = [options[0], ...options.slice(1).sort((a,b) => (b.score-b.loss)-(a.score-a.loss)).slice(0,2)]
  for (const option of shortlist) {
    const trace: typeof setups[number] = {move:option.move.lan,score:option.score}
    setups.push(trace)
    const after = copyBoard(board)
    engineMove(after, option.move.lan)
    if (after.isGameOver()) {
      trace.rejection = 'terminal'
      continue
    }
    let human: HumanMovePrediction[] = []
    if (settings.useMaia && !degraded) {
      try {
        const prediction = await predictHumanMoves(after.fen(), settings.elo, settings.elo, settings.signal)
        human = prediction.moves
      } catch {
        settings.signal?.throwIfAborted()
        degraded = true
      }
    }
    // A quiet engine-best setup can lead to a creative continuation.
    // For this extra search only consider the strongest defense.
    const quiet = option.score < 45
    if (quiet && option.move.lan !== first.lan) {
      trace.rejection = 'setup score'
      continue
    }
    const defense = await engine.analyze(after, 12)
    const responses = await repliesFor(engine, after, defense, human, quiet)
    trace.defense = defense.bestMove
    trace.targets = responses.filter(r => r.verifiedBrilliant).map(r => r.move)
    if (!trace.targets.length) {
      trace.rejection = 'no verified target'
      continue
    }
    candidates.push({
      move:option.move.lan, evaluation:option.evaluation, setupBrilliance:option.score,
      practicalPressure:human.length ? humanResponsePressure(human) : 0, responses,
    })
  }

  // Confirm every qualifying setup against the strongest defense at both depths.
  // A rejected favorite must not hide another eligible candidate.
  const confirmed: SetupCandidate[] = []
  const baselines = new Map<number,EngineScore>()
  for (const candidate of candidates) {
    const after = copyBoard(board)
    engineMove(after, candidate.move)
    let valid = true
    let maxCost = 0
    for (const depth of [15,18]) {
      const reference = baselines.get(depth) ?? await engine.analyze(board, depth)
      baselines.set(depth, reference)
      const played = reference.bestMove === candidate.move ? reference : await engine.analyze(board,depth,candidate.move)
      const defense = await engine.analyze(after,depth)
      if (Math.min(reference.depth, played.depth, defense.depth) < depth) throw new Error('Incomplete setup search.')
      if (!safe(reference, played, budget) || defense.bestMove !== candidate.responses.find(r => r.source === 'engine')?.move) {
        const trace = setups.find(row => row.move === candidate.move)
        if (trace) trace.rejection = 'safety or defense changed at depth ' + depth
        rejected.push(candidate.move)
        unstable = true
        valid = false
        break
      }
      maxCost = Math.max(maxCost,compareScores(reference,played).loss)
      // Compare worst losses against a common zero. A later rejected setup
      // must never shift a confirmed setup onto a shallower baseline.
      candidate.evaluation = -maxCost
    }
    if (valid) confirmed.push(candidate)
  }
  const selected = selectSetup(confirmed, 0, budget)
  if (!selected) return finish(null)
  return finish({kind:'setup',move:selected.move,accuracyCost:Math.max(0,-selected.evaluation),
    responses:selected.responses,defense:selected.responses.find(r => r.source === 'engine')?.move})
}
