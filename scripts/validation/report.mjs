// Paired results for a run that has been audited. Reads saved evidence only.
// node scripts/validation/report.mjs RUN_FOLDER PAIRED_DIR VARIANT
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [root,dir,variant]=process.argv.slice(2)
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[]
const run=JSON.parse(fs.readFileSync(dir+'/run.json')), key=r=>r.id+'/'+r.index
const games=new Map(JSON.parse(fs.readFileSync(run.sample)).games.map(g=>[g.id,g]))
const played=read(dir+'/games.jsonl'), ids=new Set(played.map(g=>g.id))
assert.equal(ids.size,played.length)
const judge=new Map(read(dir+'/audit.jsonl').map(r=>[key(r),r]))
const hit=r=>r?.label==='Brilliant'
const rows=played.flatMap(g=>g.rows.map(r=>({id:g.id,index:r.index,san:r.san,uci:r.uci,base:hit(r.base),next:hit(r[variant]??r.base)}))).filter(r=>r.base||r.next)
const flags=new Map(rows.map(r=>[key(r),r]))
for(const r of rows){const j=judge.get(key(r));assert(j&&j.uci===r.uci&&games.get(r.id).moves[r.index]===r.uci,'Missing audit '+key(r))}
const wins=s=>s?s.unit==='mate'?s.value>0:s.value>=300:false
const reference=JSON.parse(fs.readFileSync(root+'/reference.json')).examples.filter(r=>ids.has(r.id)).filter(r=>{
  const j=judge.get(key(r));assert(j,'Missing audit '+key(r))
  return j.safe&&(j.played.unit==='mate'?j.played.value>0:j.played.value>=-100)})
  .map(r=>({...r,group:!r.winning?'outside winning positions':wins(judge.get(key(r)).rival)?'winning, another move also wins':'winning, only the sacrifice wins'}))
const wilson=(k,n)=>{if(!n)return null;const z=1.96,p=k/n,d=1+z*z/n,c=p+z*z/2/n,h=z*Math.sqrt(p*(1-p)/n+z*z/4/n/n);return [c-h,c+h].map(x=>+(100*x/d).toFixed(1))}
const rate=(k,n)=>({count:k,of:n,percent:n?+(100*k/n).toFixed(1):null,wilson95:wilson(k,n)})
const plies=played.reduce((n,g)=>n+g.plies,0)
const summary=which=>{const a=rows.filter(r=>r[which]);return {alerts:a.length,per1000Moves:+(1000*a.length/plies).toFixed(2),gamesWithAlert:new Set(a.map(r=>r.id)).size,
  supported:rate(a.filter(r=>judge.get(key(r)).safe).length,a.length),exactBest:rate(a.filter(r=>judge.get(key(r)).best.pv[0]===r.uci).length,a.length)}}
const groups=[...new Set(reference.map(r=>r.group))].sort()
const cover=(list,which)=>rate(list.filter(r=>flags.get(key(r))?.[which]).length,list.length)
// Whole-game resampling keeps both policies' results on a game together.
const stats=new Map(played.map(g=>[g.id,new Float64Array(8)]))
for(const r of rows){const s=stats.get(r.id);if(r.base){s[0]++;s[2]+=judge.get(key(r)).safe}if(r.next){s[1]++;s[3]+=judge.get(key(r)).safe}}
for(const r of reference){const s=stats.get(r.id),f=flags.get(key(r));s[4]++;s[5]+=(f?.next??false)-(f?.base??false);if(r.group!=='winning, another move also wins'){s[6]++;s[7]+=(f?.next??false)-(f?.base??false)}}
const data=[...stats.values()];let state=73019
const draws={alertsPer1000Games:[],engineSupport:[],coverageAll:[],coverageWhereItMatters:[]}
for(let i=0;i<5000;i++){const t=new Float64Array(8)
  for(let j=0;j<data.length;j++){state=(Math.imul(1664525,state)+1013904223)>>>0;const d=data[Math.floor(state/4294967296*data.length)];for(let k=0;k<8;k++)t[k]+=d[k]}
  draws.alertsPer1000Games.push(10*(t[1]-t[0])/data.length)
  if(t[0]&&t[1])draws.engineSupport.push(t[3]/t[1]-t[2]/t[0])
  if(t[4])draws.coverageAll.push(t[5]/t[4]);if(t[6])draws.coverageWhereItMatters.push(t[7]/t[6])}
const intervals=Object.fromEntries(Object.entries(draws).map(([k,v])=>{v.sort((a,b)=>a-b);return [k,[.025,.975].map(p=>+(100*v[Math.floor(p*v.length)]).toFixed(2))]}))
const show=r=>{const j=judge.get(key(r)),f=s=>!s?null:s.unit==='mate'?'#'+s.value:s.value;return {game:'https://lichess.org/'+r.id+'#'+r.index,move:r.san,played:f(j.played),bestOther:f(j.rival),loss:j.loss,safe:j.safe}}
const extra=played.map(g=>g.added[variant]).filter(Boolean)
const failures=read(dir+'/failures.jsonl')
console.log(JSON.stringify({games:{planned:games.size,completed:played.length,unresolved:[...games.keys()].filter(id=>!ids.has(id)).length,failedAttempts:failures.length},plies,
  baseline:summary('base'),candidate:summary('next'),
  added:rows.filter(r=>r.next&&!r.base).map(show),removed:rows.filter(r=>r.base&&!r.next).map(show),
  unsupported:rows.filter(r=>!judge.get(key(r)).safe).map(r=>({...show(r),baseline:r.base,candidate:r.next})),
  coverage:Object.fromEntries([['all',reference],...groups.map(g=>[g,reference.filter(r=>r.group===g)])].map(([g,l])=>[g,{baseline:cover(l,'base'),candidate:cover(l,'next')}])),
  pairedChange95pp:intervals,
  cost:{baselineMinutes:+(played.reduce((n,g)=>n+g.baseMs,0)/6e4).toFixed(1),extraSeconds:+(extra.reduce((n,a)=>n+a.ms,0)/1e3).toFixed(1),extraSearches:extra.reduce((n,a)=>n+a.searches,0),movesWithExtra:extra.reduce((n,a)=>n+a.moves,0),
    retries:played.reduce((n,g)=>n+g.retries,0),extraRetries:played.reduce((n,g)=>n+g.extraRetries,0)}},null,2))
