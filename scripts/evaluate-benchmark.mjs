import fs from 'node:fs'
import { evaluateObservations } from './benchmark-metrics.mjs'

const [observationFile = 'benchmarks/observations.json'] = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync(new URL('../benchmarks/manifest.json', import.meta.url), 'utf8'))
if (!fs.existsSync(observationFile)) {
  console.error(`No observation file found at ${observationFile}. Generate real multi-depth observations before claiming metrics.`)
  process.exit(2)
}
const observations = JSON.parse(fs.readFileSync(observationFile, 'utf8'))
const report = evaluateObservations(manifest, observations.observations ?? observations)
console.log(JSON.stringify(report, null, 2))
if (!report.releaseAssessment.pass) process.exitCode = 1
