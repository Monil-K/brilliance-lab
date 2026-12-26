import { createHash } from 'node:crypto'
import fs from 'node:fs'

export function observationIdentity(input, depths, runner) {
  const digest = createHash('sha256').update(JSON.stringify({input, depths}))
  const sources = fs.readdirSync('src/lib').filter(f=>f.endsWith('.ts') && !f.endsWith('.test.ts')).sort()
  for (const file of [runner,'package-lock.json','public/engine/stockfish-18-lite-single.wasm',
    'public/engine/stockfish-18-lite-single.js','public/data/lichess-openings.tsv',...sources.map(f=>'src/lib/'+f)]) {
    digest.update(fs.readFileSync(file))
  }
  return digest.digest('hex')
}

export function resumeObservations(output, fresh, records) {
  if (!fs.existsSync(output)) return fresh
  const existing = JSON.parse(fs.readFileSync(output,'utf8'))
  if (!fresh.identity || existing.identity !== fresh.identity) {
    throw new Error('Run identity differs. Choose a fresh output path to preserve the previous observations.')
  }
  const remaining = new Set(records.map(r=>r.id))
  for (const row of existing.observations) {
    if (!remaining.delete(row.id) || row.depths.length !== fresh.depths.length ||
        row.depths.some((d,i)=>d.depth!==fresh.depths[i])) {
      throw new Error('Duplicate, unknown or inconsistent observation: '+row.id)
    }
  }
  return existing
}
