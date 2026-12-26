import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
if (args.length < 2) {
  console.error('Usage: node scripts/select-review-sample.mjs INPUT.json OUTPUT.json [--positives=100] [--negatives=100]')
  process.exit(2)
}

const [input, output, ...flags] = args
const requestedPositives = Number(flags.find((flag) => flag.startsWith('--positives='))?.split('=')[1] ?? 100)
const requestedNegatives = Number(flags.find((flag) => flag.startsWith('--negatives='))?.split('=')[1] ?? 100)
const data = JSON.parse(fs.readFileSync(input, 'utf8'))
const records = data.records ?? []

function roundRobinSelect(pool, count) {
  const bySource = new Map()
  for (const record of pool) {
    const key = record.source?.file ?? 'unknown'
    const list = bySource.get(key) ?? []
    list.push(record)
    bySource.set(key, list)
  }
  const queues = [...bySource.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([source, list]) => ({ source, list: [...list].sort((a, b) => a.id.localeCompare(b.id)) }))
  const selected = []
  while (selected.length < count) {
    let progressed = false
    for (const queue of queues) {
      if (!queue.list.length || selected.length >= count) continue
      selected.push(queue.list.shift())
      progressed = true
    }
    if (!progressed) break
  }
  return selected
}

const positives = roundRobinSelect(records.filter((record) => record.verdict === 'candidate-positive' && record.status === 'unreviewed'), requestedPositives)
const negatives = roundRobinSelect(records.filter((record) => record.verdict === 'candidate-negative' && record.status === 'unreviewed'), requestedNegatives)
const artifact = {
  version: 1,
  generatedAt: new Date().toISOString(),
  source: input,
  requested: { positives: requestedPositives, negatives: requestedNegatives },
  selected: { positives: positives.length, negatives: negatives.length },
  shortage: { positives: Math.max(0, requestedPositives - positives.length), negatives: Math.max(0, requestedNegatives - negatives.length) },
  note: 'Selected review sample for human promotion into the benchmark. These examples remain unreviewed.',
  records: [...positives, ...negatives],
}

fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, `${JSON.stringify(artifact, null, 2)}\n`)
console.log(JSON.stringify({ requested: artifact.requested, selected: artifact.selected, shortage: artifact.shortage, total: artifact.records.length }, null, 2))

