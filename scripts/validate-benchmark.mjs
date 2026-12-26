import fs from 'node:fs'
import { Chess } from 'chess.js'

const manifest = JSON.parse(fs.readFileSync(new URL('../benchmarks/manifest.json', import.meta.url), 'utf8'))
const allowedOutcomes = new Set(['brilliant-now', 'future-opportunity', 'no-brilliance', 'not-brilliant'])
const allowedSplits = new Set(['tuning', 'validation', 'locked'])
const ids = new Set()

if (manifest.version !== 1 || !Array.isArray(manifest.cases) || manifest.cases.length === 0) {
  throw new Error('Benchmark manifest must use version 1 and contain cases.')
}

for (const entry of manifest.cases) {
  if (!entry.id || ids.has(entry.id)) throw new Error(`Invalid or duplicate benchmark id: ${entry.id}`)
  ids.add(entry.id)
  if (!allowedSplits.has(entry.split)) throw new Error(`Invalid split for ${entry.id}`)
  if (!allowedOutcomes.has(entry.expectedOutcome)) throw new Error(`Invalid expected outcome for ${entry.id}`)
  if (!entry.category || !entry.source || !Array.isArray(entry.evidence) || entry.evidence.length === 0) {
    throw new Error(`Missing benchmark metadata for ${entry.id}`)
  }
  const board = new Chess(entry.fen)
  for (const field of ['candidateMove', 'expectedMove']) {
    const move = entry[field]
    if (!move) continue
    const played = board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    if (!played) throw new Error(`Illegal ${field} in ${entry.id}: ${move}`)
    board.undo()
  }
}

const locked = manifest.cases.filter((entry) => entry.split === 'locked')
const positives = locked.filter((entry) => entry.expectedOutcome === 'brilliant-now' || entry.expectedOutcome === 'future-opportunity')
const negatives = locked.filter((entry) => entry.expectedOutcome === 'no-brilliance' || entry.expectedOutcome === 'not-brilliant')
if (positives.length === 0 || negatives.length === 0) throw new Error('Locked benchmark requires positive and negative cases.')
const categories = new Set(locked.map((entry) => entry.category))
if (categories.size < 6) throw new Error(`Locked benchmark requires at least 6 categories; found ${categories.size}.`)
if (negatives.length < positives.length * 5) throw new Error('Locked benchmark must strongly stress false-positive prevention.')

console.log(`Benchmark manifest valid: ${manifest.cases.length} cases across ${categories.size} categories (${positives.length} locked positive, ${negatives.length} locked negative).`)
