import fs from 'node:fs'
import path from 'node:path'
import { importAnnotatedPgn } from './import-annotated-pgn.mjs'

const output = process.argv[2] ?? 'benchmarks/review/chessbrah-speedrun-intake.json'
const sources = [
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/building-habits-original.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/building-habits-v2.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/erics-e4-speedrun.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/french-defense.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/king-indian-attack.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/king-indian-defense.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/queens-gambit.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/stonewall-black.pgn',
  'https://raw.githubusercontent.com/Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant/main/pgn/stonewall-white.pgn',
]

const records = []
const issues = []
for (const source of sources) {
  const response = await fetch(source)
  if (!response.ok) throw new Error(`Failed to fetch ${source}: ${response.status}`)
  const text = await response.text()
  const result = importAnnotatedPgn(text, source)
  records.push(...result.records)
  issues.push(...result.issues)
}

const artifact = {
  version: 1,
  generatedAt: new Date().toISOString(),
  source: 'Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant',
  note: 'Public annotated coaching-study intake. These labels remain unreviewed and do not count as locked expert benchmark truth.',
  records,
  issues,
}

fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, `${JSON.stringify(artifact, null, 2)}\n`)
console.log(`Wrote ${records.length} intake records with ${issues.length} issues to ${output}.`)

