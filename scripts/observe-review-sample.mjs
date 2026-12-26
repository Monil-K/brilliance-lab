import { observationIdentity, resumeObservations } from './observation-identity.mjs'
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const inputPath = process.argv[2] ?? process.env.REVIEW_SOURCE ?? 'benchmarks/review/chessbrah-100x100-sample.json'
const outputPath = process.argv[3] ?? process.env.REVIEW_OUTPUT ?? 'benchmarks/review/chessbrah-100x100-observations.json'
const depths = (process.env.REVIEW_DEPTHS ?? '12,15').split(',').map((value) => Number(value.trim())).filter(Boolean)
const concurrency = Math.max(1, Number(process.env.REVIEW_CONCURRENCY ?? 3))
const retries = Math.max(0, Number(process.env.REVIEW_RETRIES ?? 1))
const retryFailures = process.env.REVIEW_RETRY_FAILURES === '1'
const baseUrl = process.env.BENCHMARK_URL ?? 'http://127.0.0.1:5173/'

if (!depths.length) throw new Error('At least one REVIEW_DEPTHS value is required.')

const source = JSON.parse(fs.readFileSync(inputPath, 'utf8'))
const records = source.records ?? []
if (!records.length) throw new Error(`No review records found in ${inputPath}.`)

let artifact = {
  version: 1,
  generatedAt: new Date().toISOString(),
  source: inputPath,
  requested: source.requested,
  selected: source.selected,
  shortage: source.shortage,
  depths,
  engine: 'Stockfish 18 lite browser worker',
  note: 'Unreviewed 100x100 intake measurement. Negative false-positive rate is useful evidence. Positive detection is provisional until expert review promotes 100 true positives.',
  observations: [],
}

artifact.identity = observationIdentity(records, depths, import.meta.filename)
artifact = resumeObservations(outputPath, artifact, records)
if (retryFailures) artifact.observations = artifact.observations.filter((entry) => !entry.depths.some((result) => result.error || result.failedMoves > 0))

const completed = new Set(artifact.observations.map((entry) => entry.id))
const pendingRecords = records.filter((record) => !completed.has(record.id))
const browser = await chromium.launch({ headless: true })
let cursor = 0

async function observeRecord(page, record, depth) {
  return page.evaluate(async ({ fen, move, depth }) => {
    const observer = await import('/src/lib/benchmarkObserver.ts')
    return observer.observeBrillianceAtDepth(fen, depth, move)
  }, { fen: record.fen, move: record.move, depth })
}

try {
  await Promise.all(Array.from({ length: Math.min(concurrency, pendingRecords.length) }, async () => {
    let page = await browser.newPage()
    try {
      await page.goto(baseUrl)
      while (cursor < pendingRecords.length) {
        const record = pendingRecords[cursor]
        cursor += 1
        const depthResults = []
        for (const depth of depths) {
          let result
          let lastError
          for (let attempt = 0; attempt <= retries; attempt += 1) {
            try {
              result = await observeRecord(page, record, depth)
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
            predictedBrilliant: false,
            confidence: 0,
            move: record.move,
            score: 0,
            analyzedMoves: 0,
            failedMoves: 1,
            error: lastError instanceof Error ? lastError.message : String(lastError),
          })
        }
        artifact.observations.push({
          id: record.id,
          status: record.status,
          verdict: record.verdict,
          annotation: record.annotation,
          fen: record.fen,
          move: record.move,
          san: record.san,
          source: record.source,
          depths: depthResults,
        })
        artifact.generatedAt = new Date().toISOString()
        fs.writeFileSync(outputPath, `${JSON.stringify(artifact, null, 2)}\n`)
        const final = depthResults.at(-1)
        const outcome = final.error || final.failedMoves ? 'failed' : final.predictedBrilliant ? 'predicted-brilliant' : 'not-brilliant'
        console.log(`JCODE_PROGRESS ${JSON.stringify({ current: artifact.observations.length, total: records.length, unit: 'review cases', message: `${record.id}: ${outcome}` })}`)
      }
    } finally {
      await page.close().catch(() => {})
    }
  }))
} finally {
  await browser.close()
}

const usable = artifact.observations.filter((entry) => !entry.depths.some((depth) => depth.error || depth.failedMoves > 0))
const negatives = usable.filter((entry) => entry.verdict === 'candidate-negative')
const positives = usable.filter((entry) => entry.verdict === 'candidate-positive')
const predictedAtFinalDepth = (entry) => entry.depths.at(-1)?.predictedBrilliant === true
const falsePositives = negatives.filter(predictedAtFinalDepth)
const detectedPositives = positives.filter(predictedAtFinalDepth)
const failed = artifact.observations.length - usable.length
const depthStable = usable.filter((entry) => new Set(entry.depths.map((depth) => depth.predictedBrilliant)).size === 1)
const summary = {
  observed: artifact.observations.length,
  usable: usable.length,
  failed,
  negatives: negatives.length,
  negativeFalsePositives: falsePositives.length,
  negativeFalsePositiveRate: negatives.length ? falsePositives.length / negatives.length : null,
  provisionalPositives: positives.length,
  provisionalPositiveDetected: detectedPositives.length,
  provisionalPositiveDetectionRate: positives.length ? detectedPositives.length / positives.length : null,
  depthStable: depthStable.length,
  warning: 'This is not final accuracy because the review sample is unreviewed and has only 8 positive candidates, not 100 expert-approved positives.',
}
artifact.summary = summary
fs.writeFileSync(outputPath, `${JSON.stringify(artifact, null, 2)}\n`)
console.log(JSON.stringify(summary, null, 2))

if (failed) process.exitCode = 1
