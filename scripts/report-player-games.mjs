import fs from 'node:fs'
import assert from 'node:assert/strict'

const root='benchmarks/runs/player-games/'
const read=name=>JSON.parse(fs.readFileSync(root+name))
const lines=name=>fs.readFileSync(root+name+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
const games=new Map(read('sample.json').games.map(g=>[g.id,g]))
assert.equal(games.size,100)
function inputs(name){
  const rows=lines(name)
  const meta=read(name+'/complete.json')
  assert.equal(rows.length,meta.total)
  assert.equal(rows.filter(r=>r.error).length,meta.failures)
  assert.equal(rows.length,new Set(rows.map(r=>r.id)).size)
  for(const row of rows) assert(games.has(row.id))
  return rows
}

const searchResults=name=>{
  const rows=inputs(name)
  if(name!=='tactics')assert.equal(rows.length,games.size)
  const actions=[]
  let failed=0,degraded=0,unstable=0
  for(const row of rows){
    const {id,index,search}=row
    const game=games.get(id)
    if(name!=='tactics')assert.equal(index,game.index)
    if(row.error){failed++;continue}
    if(search.degraded)degraded++
    if(search.unstable)unstable++
    const plan=search.plan
    if(!plan) continue
    const reply=plan.responses.filter(r=>r.verifiedBrilliant && r.continuation)
      .sort((a,b)=>Number(b.source==='engine')-Number(a.source==='engine')||b.probability-a.probability)[0]
    const actual=game.moves.slice(index,index+3)
    const recommended=reply?[plan.move,reply.move,reply.continuation]:[plan.move]
    const sameMove=actual[0]===plan.move
    const sameReply=sameMove && reply?reply.move===actual[1]:null
    actions.push({id,index,kind:plan.kind,actual,recommended,sameMove,sameReply,
      sameTarget:sameReply?actual[2]===reply.continuation:null})
  }
  return {total:rows.length,failed,degraded,unstable,immediate:actions.filter(a=>a.kind==='immediate').length,
    setups:actions.filter(a=>a.kind==='setup').length,extended:actions.filter(a=>a.kind==='immediate'&&a.recommended.length===3).length,
    noAlert:rows.length-failed-actions.length,actions}
}

// For a played move compare archived before/after evaluations in the mover's frame.
// Mate scores are categorical and never enter the centipawn denominator.
const rows=[...inputs('recovered'),...inputs('played')]
assert.equal(rows.length,games.size)
assert.equal(new Set(rows.map(r=>r.id)).size,games.size)
let reviewed=0,alerts=0,withheld=0,declined=0,unstable=0,shortMistakes=0
const candidateKeys=new Set()
const flagged=new Set(),failures=[],labels={}
const comparison=()=>({all:0,within25:0,over100:0,over200:0,excluded:0})
const all=comparison(),candidates=comparison(),outliers=[]
for(const r of rows){
  if(r.error){failures.push(r.id);continue}
  const g=games.get(r.id)
  assert.equal(r.played.length,g.moves.length)
  for(const [i,m] of r.played.entries()){
    reviewed++
    labels[m.label]=(labels[m.label]||0)+1
    if(m.confirmation==='unstable')unstable++
    if(m.withheld)withheld++
    const alert=m.label==='Brilliant'
    if(alert){
      assert(m.depth>=18 && m.confirmation==='stable')
      candidateKeys.add([g.id,i,g.moves[i]].join('/'))
      flagged.add(g.id)
      alerts++
      if(m.acceptance) declined++
    }
    const from=g.evaluation[i-1],to=g.evaluation[i]
    for(const group of alert?[all,candidates]:[all]){
      if(from==null||to==null||![Number(from),Number(to)].every(Number.isFinite)){group.excluded++;continue}
      const loss=Math.round((from-to)*(i%2?-100:100))
      group.all++
      if(loss<=25)group.within25++
      if(loss>100)group.over100++
      if(loss>200)group.over200++
      if(group===all && loss>200 && ['Blunder','Mistake'].includes(m.label))shortMistakes++
      if(group===candidates && loss>25)outliers.push({id:g.id,index:i,move:g.moves[i],loss})
    }
  }
}
// Check the audit against the actual decisions, including every rejected verdict.
const auditRows=[0,1,2,3].flatMap(i=>fs.readFileSync(root+'alert-audit/'+i+'.jsonl','utf8').trim().split('\n').map(JSON.parse))
const context={mate:0,aheadAtLeastThreePawns:0,other:0}
for(const r of auditRows){
  assert(candidateKeys.delete([r.id,r.index,r.move].join('/')))
  assert(r.best.depth>=19 && r.played.depth>=19 && r.budget===25 && r.played.pv[0]===r.move)
  const previous=games.get(r.id).evaluation[r.index-1]
  const side=r.index%2?-1:1
  if(previous?.startsWith('#') && side*Number(previous.slice(1))>0)context.mate++
  else if(previous!=null && Number(previous)*side>=3)context.aheadAtLeastThreePawns++
  else context.other++
}
assert.equal(candidateKeys.size,0)
const audit=read('alert-audit/summary.json')
assert.equal(audit.total,alerts)
assert.equal(audit.withinBudget,auditRows.filter(r=>r.safe).length)
assert.equal(audit.sameBest,auditRows.filter(r=>r.move===r.best.pv[0]).length)
function auditedSearch(name){
  const result=searchResults(name)
  const {checked}=read(name+'/audit.json')
  const recommendations=new Map(result.actions.map(a=>[a.id,a.recommended]))
  let rootsPassed=0,pathsPassed=0
  for(const entry of checked){
    const line=recommendations.get(entry.id)
    assert(line && line[0]===entry.move && entry.root.budget===20)
    recommendations.delete(entry.id)
    if(entry.root.safe)rootsPassed++
    if(line.length===3){
      assert(entry.reply===line[1] && entry.target.played.pv[0]===line[2] && entry.target.budget===25)
      if(entry.root.safe && entry.defenseMatches && entry.target.safe)pathsPassed++
    }else assert(!entry.target)
  }
  assert.equal(recommendations.size,0)
  return {...result,rootsPassed,pathsPassed}
}
const report={audit,context,games:games.size,failures,reviewed,labels,alerts,gamesWithAlerts:flagged.size,withheld,declined,unstable,
  archivedEval:{all,candidates,outliers,over200LabeledMistakeOrBlunder:shortMistakes},baseline:auditedSearch('before'),revised:auditedSearch('search'),
  tactics:auditedSearch('tactics'),maia:read('replies.json').all,maiaChoice:read('replies.json').choice}
console.log(JSON.stringify(report,null,2))
