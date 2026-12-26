// Unblinded diagnostic list for investigating misses. Scores are in the mover's frame.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'

const root='benchmarks/runs/thousand/'
const read=name=>JSON.parse(fs.readFileSync(root+name))
const rows=name=>fs.readFileSync(root+name,'utf8').trim().split('\n').map(JSON.parse)
const games=new Map(read('sample.json').games.map(g=>[g.id,g]))
const audit=new Map(rows('audit.jsonl').map(a=>[a.id+'/'+a.index,a]))
const decisions=new Map(rows('paired/games.jsonl').flatMap(g=>g.alerts.map(a=>[g.id+'/'+a.index,a])))
const output=[['Game','Ply','Move','Reply','Already winning','Previous alert','Revised alert','Judge unit','Judge score','FEN before move']]
const totals=read('results.json').investments.confirmed
for(const r of read('reference.json').examples){
  const k=r.id+'/'+r.index
  const judged=audit.get(k)
  if(!judged.safe || (judged.played.unit==='cp' && judged.played.value < -100))continue
  const moves=games.get(r.id).moves
  const board=new Chess()
  for(const uci of moves.slice(0,r.index))board.move(uci)
  const fen=board.fen()
  assert.equal(board.move(moves[r.index]).san,r.san)
  assert.equal(board.move(moves[r.index+1]).san,r.reply)
  const a=decisions.get(k)
  output.push(['https://lichess.org/'+r.id+'#'+r.index,r.index+1,r.san,r.reply,r.winning,
    a?.old.label==='Brilliant',a?.revised.label==='Brilliant',judged.played.unit,judged.played.value,fen])
}
assert.equal(output.length-1,totals.total)
assert.equal(output.slice(1).filter(r=>r[5]).length,totals.old)
assert.equal(output.slice(1).filter(r=>r[6]).length,totals.revised)
console.log(output.map(row=>row.map(field=>'"'+String(field).replaceAll('"','""')+'"').join(',')).join('\n'))
