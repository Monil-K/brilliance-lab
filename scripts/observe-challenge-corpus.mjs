import { observationIdentity, resumeObservations } from './observation-identity.mjs'
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const sourcePath = process.env.CHALLENGE_SOURCE ?? 'benchmarks/lichess-puzzle-sample.json'
const outputPath = process.env.CHALLENGE_OUTPUT ?? 'benchmarks/challenge-observations.json'
const group = process.env.CHALLENGE_GROUP ?? 'sacrificeCandidates'
const depths = (process.env.CHALLENGE_DEPTHS ?? '12,15').split(',').map(Number)
const limit = Number(process.env.CHALLENGE_LIMIT ?? 0)
const concurrency = Math.max(1, Number(process.env.CHALLENGE_CONCURRENCY ?? 3))
const retries = Math.max(0, Number(process.env.CHALLENGE_RETRIES ?? 1))
const retryFailures = process.env.CHALLENGE_RETRY_FAILURES === '1'
const baseUrl = process.env.BENCHMARK_URL ?? 'http://127.0.0.1:5173/'
const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'))
const selected = (source[group] ?? []).slice(0, limit > 0 ? limit : undefined)
if (!selected.length) throw new Error(`No challenge records found in group ${group}.`)

let artifact = {
  version: 1,
  generatedAt: new Date().toISOString(),
  source: source.source,
  sourceUpdated: source.sourceUpdated,
  group,
  depths,
  engine: 'Stockfish 18 lite browser worker',
  note: 'Computational challenge evidence, not expert brilliance ground truth.',
  observations: [],
}
artifact.identity = observationIdentity(selected, depths, import.meta.filename)
artifact = resumeObservations(outputPath, artifact, selected)
if (retryFailures) {
  artifact.observations = artifact.observations.filter((entry) =>
    !entry.depths.some((result) => result.error || result.failedMoves > 0)
  )
}
const completed = new Set(artifact.observations.map((entry) => entry.id))
const pendingPuzzles = selected.filter((puzzle) => !completed.has(puzzle.id))
const browser = await chromium.launch({ headless: true })
let cursor = 0

try {
  await Promise.all(Array.from({ length: Math.min(concurrency, pendingPuzzles.length) }, async () => {
    let page = await browser.newPage()
    try {
      await page.goto(baseUrl)
      while (cursor < pendingPuzzles.length) {
        const puzzle = pendingPuzzles[cursor++]
        const depthResults = []
        for (const depth of depths) {
          let result
          let lastError
          for (let attempt = 0; attempt <= retries; attempt += 1) {
            try {
              result = await page.evaluate(async ({ puzzle, depth }) => {
                const observer = await import('/src/lib/challengeObserver.ts')
                return observer.observePuzzleCandidate(puzzle.fen, puzzle.moves, depth)
              }, { puzzle, depth })
              break
            } catch (error) {
              lastError = error
              await page.close().catch(() => {})
              page = await browser.newPage()
              await page.goto(baseUrl)
            }
          }
          depthResults.push(result ?? {
            depth,
            move: puzzle.moves[1],
            candidateMove: puzzle.moves[1],
            predictedBrilliant: false,
            confidence: 0,
            score: 0,
            analyzedMoves: 0,
            failedMoves: 1,
            error: lastError instanceof Error ? lastError.message : String(lastError),
          })
        }
        artifact.observations.push({
          id: puzzle.id,
          rating: puzzle.rating,
          popularity: puzzle.popularity,
          themes: puzzle.themes,
          gameUrl: puzzle.gameUrl,
          depths: depthResults,
        })
        artifact.generatedAt = new Date().toISOString()
        fs.writeFileSync(outputPath, `${JSON.stringify(artifact, null, 2)}\n`)
        const final = depthResults.at(-1)
        const outcome = final.error || final.failedMoves ? 'failed' : final.predictedBrilliant ? 'verified' : 'rejected'
        console.log(`JCODE_PROGRESS ${JSON.stringify({ current: artifact.observations.length, total: selected.length, unit: 'positions', message: `${puzzle.id}: ${outcome}` })}`)
      }
    } finally {
      await page.close().catch(() => {})
    }
  }))
} finally {
  await browser.close()
}

const verified = artifact.observations.filter((entry) => entry.depths.at(-1)?.predictedBrilliant).length
const failed = artifact.observations.filter((entry) => entry.depths.some((depth) => depth.error || depth.failedMoves > 0)).length
const stable = artifact.observations.filter((entry) =>
  entry.depths.every((depth) => !depth.error && !depth.failedMoves)
  && new Set(entry.depths.map((depth) => depth.predictedBrilliant)).size === 1
).length
console.log(JSON.stringify({ group, observed: artifact.observations.length, verified, rejected: artifact.observations.length - verified - failed, failed, depthStable: stable }, null, 2))

if (failed) process.exitCode = 1
