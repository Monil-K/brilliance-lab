// Run one cold full-network check for every candidate, including mates.
import fs from 'node:fs'
import {fork} from 'node:child_process'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'

const root='benchmarks/runs/player-games/'
const [out,slot]=process.argv.slice(2)
if(!out) throw new Error('Supply a new output folder')
const games=JSON.parse(fs.readFileSync(root+'sample.json')).games
const cases=[]
const workers=4
const seen=new Set()
for(const dir of ['played','recovered']){
  const rows=fs.readFileSync(root+dir+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
  for(const row of rows){
    const game=games.find(g=>g.id===row.id)
    assert(!seen.has(game.id))
    seen.add(game.id)
    assert.equal(row.played.length,game.moves.length)
    for(const [index,m] of row.played.entries()){
      if(m.label==='Brilliant') cases.push({id:game.id,index,move:game.moves[index],history:game.moves.slice(0,index)})
    }
  }
}
assert.equal(seen.size,games.length)
if(slot!==undefined){
  const {evaluate,depth}=await import('./full-engine-judge.mjs')
  for(const [i,{id,index,move,history}] of cases.entries()){
    if(i%workers!==Number(slot)) continue
    const board=new Chess()
    for(const m of history)board.move(m)
    const san=board.move(move).san
    const result=await evaluate(history,move,25)
    const entry={id,index,move,san,depth,...result}
    fs.appendFileSync(out+'/'+slot+'.jsonl',JSON.stringify(entry)+'\n')
    console.log(id,index,san,result.loss,result.safe)
  }
}else{
  fs.mkdirSync(out)
  await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const child=fork(import.meta.filename,[out,String(i)])
    child.on('exit',code=>code===0?resolve():reject(new Error('Audit worker failed '+i)))
  })))
  const rows=Array.from({length:workers},(_,i)=>fs.readFileSync(out+'/'+i+'.jsonl','utf8').trim().split('\n').map(JSON.parse)).flat()
  assert.equal(rows.length,cases.length)
  const summary={engine:'Stockfish 18 full single',depth:19,total:rows.length,
    sameBest:rows.filter(r=>r.best.pv[0]===r.move).length,withinBudget:rows.filter(r=>r.safe).length,
    mates:rows.filter(r=>r.played.unit==='mate'&&r.played.value>0).length,
    discrepancies:rows.filter(r=>!r.safe).map(({id,index,move,san,loss,best,played})=>({id,index,move,san,loss,best:best.pv[0],bestUnit:best.unit,playedUnit:played.unit}))}
  fs.writeFileSync(out+'/summary.json',JSON.stringify(summary,null,2)+'\n',{flag:'wx'})
  console.log(summary)
}
