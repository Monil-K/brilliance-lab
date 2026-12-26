import fs from 'node:fs'
import { Chess } from 'chess.js'
import { verifyBrilliance } from '../src/lib/brilliance.ts'

const targetCases = Number(process.env.STRESS_CASES ?? process.argv.find((arg) => arg.startsWith('--cases='))?.split('=')[1] ?? 10_000)
const enforce = process.argv.includes('--enforce')
const out = process.argv.find((arg) => arg.startsWith('--out='))?.split('=')[1] ?? 'benchmarks/large-negative-stress.json'
const openingRows = fs.readFileSync('public/data/lichess-openings.tsv', 'utf8').trim().split('\n').slice(1)

function analysis(move, loss = 0, depth = 18) {
  return {
    label: loss <= 8 ? 'Best' : loss <= 25 ? 'Excellent' : 'Good',
    loss,
    bestMove: move,
    bestScore: 100,
    playedScore: 100 - loss,
    depth,
  }
}

function selectBoard(index) {
  for (let offset = 0; offset < openingRows.length; offset += 1) {
    const row = openingRows[(index * 7919 + offset * 37) % openingRows.length]
    const epd = row.split('\t')[2]
    const board = new Chess(`${epd} 0 1`)
    if (!board.isGameOver() && board.moves().length) return { board, epd }
  }
  throw new Error('No usable board found')
}

function selectMove(board, index) {
  const moves = board.moves({ verbose: true })
  return moves[(index * 104_729 + moves.length * 17) % moves.length]
}

function checkRejected(failures, id, board, move, result, reason) {
  if (!result.verified) return
  failures.push({ id, fen: board.fen(), move: move.lan, reason, assessment: result.assessment })
}

const startedAt = new Date().toISOString()
const failures = []
const sampleFailures = []
let cases = 0
let checks = 0
let positions = new Set()
let rawBrilliant = 0
let quietMoves = 0
let captureMoves = 0
let endgames = 0

for (let index = 0; index < targetCases; index += 1) {
  const { board, epd } = selectBoard(index)
  const move = selectMove(board, index)
  const id = `large-negative-${index}`
  positions.add(epd)
  cases += 1
  if (!move.captured && !move.san.includes('+') && !move.san.includes('#')) quietMoves += 1
  if (move.captured) captureMoves += 1
  if (board.board().flat().filter((piece) => piece && piece.type !== 'k').length <= 10) endgames += 1

  const exact = analysis(move.lan)
  const noProof = verifyBrilliance(board, move, exact, [])
  checkRejected(failures, id, board, move, noProof, 'accepted without principal-variation proof')
  checks += 1
  if (noProof.assessment.label === 'Brilliant') rawBrilliant += 1

  const malformed = verifyBrilliance(board, move, exact, [move.lan, 'a1a1'])
  checkRejected(failures, id, board, move, malformed, 'accepted malformed principal variation')
  checks += 1

  const unsound = verifyBrilliance(board, move, analysis(move.lan, 26), [move.lan])
  checkRejected(failures, id, board, move, unsound, 'accepted unsound move over brilliance loss budget')
  checks += 1

  const shallowProof = verifyBrilliance(board, move, analysis(move.lan, 0, 10), [move.lan], {}, {
    category: 'strategic',
    motif: 'adversarial fake strategic proof',
    goal: 'should not pass because depth is too shallow',
    counterfactualGain: 999,
    bestDefenseSurvives: true,
    depthStable: true,
  })
  checkRejected(failures, id, board, move, shallowProof, 'accepted shallow strategic proof')
  checks += 1

  const unstableProof = verifyBrilliance(board, move, exact, [move.lan], {}, {
    category: 'endgame',
    motif: 'adversarial fake endgame proof',
    goal: 'should not pass because depth stability is false',
    counterfactualGain: 999,
    bestDefenseSurvives: true,
    depthStable: false,
  })
  checkRejected(failures, id, board, move, unstableProof, 'accepted unstable endgame proof')
  checks += 1

  if (failures.length > sampleFailures.length && sampleFailures.length < 20) sampleFailures.push(failures.at(-1))
  if ((index + 1) % 1000 === 0) console.log(`JCODE_PROGRESS ${JSON.stringify({ current: index + 1, total: targetCases, unit: 'cases', message: 'Large negative stress' })}`)
}

const report = {
  version: 1,
  generatedAt: new Date().toISOString(),
  startedAt,
  source: 'public/data/lichess-openings.tsv deterministic legal-move sampling',
  targetCases,
  cases,
  checks,
  uniquePositions: positions.size,
  moveMix: { quietMoves, captureMoves, endgames },
  rawBrilliantCandidatesChallenged: rawBrilliant,
  failures: failures.length,
  sampleFailures,
  status: failures.length === 0 ? 'PASS' : 'FAIL',
  policy: 'Every sampled move must fail no-proof, malformed-PV, unsound, shallow-proof, and unstable-proof adversarial gates.',
}

fs.writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify({ status: report.status, out, cases, checks, failures: failures.length, uniquePositions: positions.size, moveMix: report.moveMix }, null, 2))
if (enforce && report.status !== 'PASS') process.exit(1)
