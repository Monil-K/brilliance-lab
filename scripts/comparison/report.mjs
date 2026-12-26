import fs from 'node:fs'
import {pairedIntervals} from './intervals.mjs'
import assert from 'node:assert/strict'

const root='benchmarks/runs/thousand/'
const read=name=>JSON.parse(fs.readFileSync(root+name))
const rows=name=>fs.readFileSync(root+name,'utf8').trim().split('\n').map(JSON.parse)
const key=r=>r.id+'/'+r.index
const isAlert=r=>r.label==='Brilliant'
const pilot=JSON.parse(fs.readFileSync('benchmarks/runs/player-games/sample.json')).games
const games=read('sample.json').games
const paired=rows('paired/games.jsonl')
const reference=read('reference.json')
const audit=rows('audit.jsonl')
const byID=new Map(games.map(g=>[g.id,g]))
const played=new Map(paired.map(g=>[g.id,g]))
const scores=new Map(audit.map(r=>[key(r),r]))
const positives=new Map(reference.examples.map(r=>[key(r),r]))
const alerts=new Map()
const complete=read('paired/complete.json')
assert.equal(read('paired/run.json').identity,complete.identity)
if(complete.recovery){
  assert.equal(complete.recovery.identity,read('retry/complete.json').identity)
  const supplemental=paired.filter(r=>r.recoveryIdentity)
  assert.deepEqual(supplemental,rows('retry/games.jsonl').map(r=>({...r,recoveryIdentity:complete.recovery.identity})))
  assert.deepEqual(complete.additional,supplemental.map(r=>r.id))
  assert.equal(complete.standard+supplemental.length,games.length)
}
assert.equal(games.length,1000)
assert.equal(byID.size,games.length)
assert.equal(played.size,games.length)
assert.equal(paired.length,games.length)
assert.equal(new Set([...games,...pilot].map(g=>g.id)).size,games.length+pilot.length)
assert.equal(new Set([...games,...pilot].map(g=>g.moves.join(' '))).size,games.length+pilot.length)
assert.equal(audit.length,scores.size)
assert.equal(reference.examples.length,positives.size)
for(const g of games) {
  const row=played.get(g.id)
  assert.equal(row.plies,g.moves.length)
  for(const a of row.alerts){
    assert(isAlert(a.old)||isAlert(a.revised))
    const id=key({id:g.id,index:a.index})
    assert(!alerts.has(id))
    assert.equal(g.moves[a.index],a.uci)
    for(const v of [a.old,a.revised]) if(isAlert(v)){
      assert(v.depth>=18 && v.confirmedCost<=25 && v.line[0]===a.uci)
      assert(v.checks.length===3 && v.checks.slice(1).every(c=>c.candidate))
    }
    alerts.set(id,{...a,id:g.id})
  }
}
const union=new Set([...alerts.keys(),...positives.keys()])
assert.equal(union.size,scores.size)
for(const k of union){
  const r=scores.get(k)
  assert.equal(r.uci,byID.get(r.id).moves[r.index])
  if(positives.has(k))assert.equal(r.uci,positives.get(k).uci)
  assert(r.depth===19 && r.best.depth>=19 && r.played.depth>=19 && r.budget===25 && r.played.pv[0]===r.uci)
  const loss=r.best.unit==='cp' && r.played.unit==='cp'?Math.max(0,r.best.value-r.played.value):null
  assert.equal(r.loss,loss)
  assert.equal(r.safe,loss===null?r.played.unit==='mate' && r.played.value>0:loss<=25)
}
const context=a=>{
  const s=byID.get(a.id).evaluation[a.index-1]
  if(s==null)return 'missing'
  const sign=a.index%2?-1:1
  if(s.startsWith('#') && sign*Number(s.slice(1))>0)return 'mate'
  return sign*Number(s)>=3?'ahead':'other'
}
const all=[...alerts.values()]
const accepted=reference.examples.filter(a=>{
  const judge=scores.get(key(a))
  return judge.safe && (judge.played.unit==='mate'?judge.played.value>0:judge.played.value>=-100)
})
const rate=(n,d)=>d?+(100*n/d).toFixed(2):null
function summarize(list) {
  const mate=list.filter(a=>context(a)==='mate').length
  const ahead=list.filter(a=>context(a)==='ahead').length
  const checks=list.map(a=>scores.get(key(a)))
  const supported=checks.filter(r=>r.safe).length
  const best=checks.filter(r=>r.best.pv[0]===r.uci).length
  return {alerts:list.length,games:new Set(list.map(a=>a.id)).size,
    mate,ahead,winning:mate+ahead,winningPercent:rate(mate+ahead,list.length),missing:list.filter(a=>context(a)==='missing').length,
    best,bestPercent:rate(best,list.length),supported,supportedPercent:rate(supported,list.length)}
}
const hit=(a,version)=>alerts.get(key(a))?.[version].label==='Brilliant'
function coverage(list){
  const old=list.filter(a=>hit(a,'old')).length
  const revised=list.filter(a=>hit(a,'revised')).length
  return {total:list.length,old,revised,oldPercent:rate(old,list.length),revisedPercent:rate(revised,list.length),
    both:list.filter(a=>hit(a,'old') && hit(a,'revised')).length}
}
const report={
  games:games.length,blitz:games.filter(g=>g.event.includes('Blitz')).length,rapid:games.filter(g=>g.event.includes('Rapid')).length,
  plies:games.reduce((n,g)=>n+g.moves.length,0),retries:paired.reduce((n,g)=>n+g.retries,0),
  pilotOnlyQueries:paired.reduce((n,g)=>n+g.additional,0),auditSize:audit.length,
  standardOnly:{
    old:summarize(all.filter(a=>!played.get(a.id).recoveryIdentity && isAlert(a.old))),
    revised:summarize(all.filter(a=>!played.get(a.id).recoveryIdentity && isAlert(a.revised)))
  },
  old:summarize(all.filter(a=>isAlert(a.old))),
  revised:summarize(all.filter(a=>isAlert(a.revised))),
  kept:summarize(all.filter(a=>isAlert(a.old)&&isAlert(a.revised))),
  removed:summarize(all.filter(a=>!isAlert(a.revised))),
  added:summarize(all.filter(a=>!isAlert(a.old))),
  declined:all.filter(a=>isAlert(a.revised)&&a.revised.acceptance).length,
  investments:{taken:reference.taken,archive:coverage(reference.examples),confirmed:coverage(accepted),
    outsideWinningPositions:coverage(accepted.filter(a=>!a.winning)),winning:coverage(accepted.filter(a=>a.winning))},
  changeIntervals95pp:pairedIntervals(games,alerts,accepted,context,scores),
  auditFailures:all.filter(a=>isAlert(a.revised)&&!scores.get(key(a)).safe).map(key).sort(),
  recovered:accepted.filter(a=>!hit(a,'old')&&hit(a,'revised')).map(key),
  lost:accepted.filter(a=>hit(a,'old')&&!hit(a,'revised')).map(key)
}
console.log(JSON.stringify(report,null,2))
