import { observationIdentity } from './observation-identity.mjs'
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const output = process.argv[2] ?? `benchmarks/observations-${Date.now()}.json`
const baseUrl = process.env.BENCHMARK_URL ?? 'http://127.0.0.1:5173/'
const depths = (process.env.BENCHMARK_DEPTHS ?? '15,18').split(',').map(Number)
const manifest = JSON.parse(fs.readFileSync(new URL('../benchmarks/manifest.json', import.meta.url), 'utf8'))
const locked = manifest.cases.filter((entry) => entry.split === 'locked')
if (fs.existsSync(output)) throw new Error('Choose a fresh output path to preserve existing results')
const identity = observationIdentity(locked,depths,import.meta.filename)
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(baseUrl)
const observations = []

try {
  for (let index = 0; index < locked.length; index += 1) {
    const entry = locked[index]
    const candidate = entry.candidateMove
    const depthResults = []
    for (const depth of depths) {
      const result = await page.evaluate(async ({ fen, depth, candidate }) => {
        const module = await import('/src/lib/benchmarkObserver.ts')
        return module.observeBrillianceAtDepth(fen, depth, candidate)
      }, { fen: entry.fen, depth, candidate })
      depthResults.push(result)
    }
    const final = depthResults.at(-1)
    observations.push({
      id: entry.id, fen: entry.fen,
      predictedBrilliant: final.predictedBrilliant,
      confidence: final.confidence,
      predictedMove: final.move,
      depths: depthResults,
    })
    console.log(`JCODE_PROGRESS ${JSON.stringify({ current: index + 1, total: locked.length, unit: 'positions', message: `${entry.id}: ${final.predictedBrilliant ? 'brilliant' : 'not brilliant'}` })}`)
  }
} finally {
  await browser.close()
}

const artifact = {
  version: 1, identity,
  generatedAt: new Date().toISOString(),
  provenance: { engine: 'Stockfish 18 lite single-thread browser worker', verifier: 'central verifyBrilliance', depths, source: 'locked benchmark manifest', baseUrl },
  observations,
}
fs.writeFileSync(output, `${JSON.stringify(artifact, null, 2)}\n`, {flag:'wx'})
console.log(`Wrote ${observations.length} real multi-depth observations to ${output}.`)
