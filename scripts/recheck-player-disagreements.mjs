import fs from 'node:fs'
import {evaluate} from './full-engine-judge.mjs'
const root='benchmarks/runs/player-games/'
const read=file=>JSON.parse(fs.readFileSync(root+file+'.json'))
const {games}=read('sample')
const cases=read('alert-audit/summary').discrepancies.map(row=>({...row,budget:25}))
for(const name of ['search','tactics']) {
  for(const row of read(name+'/audit').checked) {
    if(!row.root.safe)cases.push({...row,budget:20})
  }
}
const checked=[]
for(const {id,index,move,san,budget} of cases){
  const history=games.find(g=>g.id===id).moves.slice(0,index)
  const audit=await evaluate(history,move,budget,21)
  console.log(id,san,audit.loss,audit.safe)
  checked.push({id,index,san,move,...audit})
}
fs.writeFileSync(root+'recheck.json',JSON.stringify({note:'Selective follow-up only. Original depth 19 denominator and results remain frozen.',depth:21,checked},null,2)+'\n',{flag:'wx'})
