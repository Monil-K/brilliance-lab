import fs from 'node:fs'

const files = process.argv.slice(2)
if (!files.length) {
  console.error('Usage: node scripts/report-corpus.mjs REVIEW.json [...]')
  process.exit(2)
}

const records = []
const issues = []
for (const file of files) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  records.push(...(data.records ?? []))
  issues.push(...(data.issues ?? []).map((issue) => ({ file, ...issue })))
}
const byVerdict = Object.fromEntries(['candidate-positive', 'candidate-negative'].map((verdict) => [verdict, records.filter((record) => record.verdict === verdict).length]))
const byStatus = Object.fromEntries([...new Set(records.map((record) => record.status))].map((status) => [status, records.filter((record) => record.status === status).length]))
const uniquePositions = new Set(records.map((record) => `${record.fen.split(' ').slice(0, 4).join(' ')}|${record.move}`)).size
const report = { files: files.length, records: records.length, uniquePositions, duplicates: records.length - uniquePositions, byVerdict, byStatus, issues: issues.length }
console.log(JSON.stringify(report, null, 2))
if (issues.length || report.duplicates) process.exitCode = 1
