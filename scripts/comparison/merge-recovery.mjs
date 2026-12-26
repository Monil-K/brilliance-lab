// Keep the recovery run and its source identity. Add its observations only if
// they cover exactly the missing games, with byte-equivalent game records.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {observationIdentity} from '../observation-identity.mjs'

const root='benchmarks/runs/thousand/'
const read=name=>JSON.parse(fs.readFileSync(root+name))
const rows=name=>fs.readFileSync(root+name+'/games.jsonl','utf8').trim().split('\n').map(JSON.parse)
const initial=read('paired/run.json')
const recovered=read('retry/complete.json')
const games=read('sample.json').games
const extra=read('retry-sample.json').games
const prior=rows('paired')
const retry=rows('retry')
assert(!fs.existsSync(root+'paired/complete.json'))
assert.equal(initial.count,games.length)
assert.equal(read('retry/run.json').identity,recovered.identity)
assert.equal(recovered.identity,observationIdentity([extra,fs.readFileSync('scripts/comparison/pilot.ts','utf8'),
  fs.readFileSync('src/reviewEngine.ts','utf8')],[12,15,18],'scripts/comparison/extended.mjs'))
const missing=new Map(games.map(g=>[g.id,g]))
for(const row of prior){
  assert.equal(row.plies,missing.get(row.id).moves.length)
  missing.delete(row.id)
}
assert.deepEqual(extra,[...missing.values()])
for(const row of retry){
  assert.equal(row.plies,missing.get(row.id).moves.length)
  missing.delete(row.id)
}
assert.equal(missing.size,0)
const supplement=retry.map(row=>JSON.stringify({...row,recoveryIdentity:recovered.identity})+'\n').join('')
fs.appendFileSync(root+'paired/games.jsonl',supplement)
fs.writeFileSync(root+'paired/complete.json',JSON.stringify({identity:initial.identity,standard:prior.length,
  recovery:recovered,additional:retry.map(r=>r.id),completed:new Date()},null,2)+'\n',{flag:'wx'})
console.log('Verified',prior.length,'standard and',retry.length,'recovered games')
