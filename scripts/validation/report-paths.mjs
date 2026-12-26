// Tallies for one paths run and its audit. Reads saved evidence only.
// node scripts/validation/report-paths.mjs PATHS_DIR
import fs from 'node:fs'
const dir=process.argv[2], run=JSON.parse(fs.readFileSync(dir+'/run.json'))
const rows=fs.readFileSync(dir+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
const audit=fs.existsSync(dir+'/audit.json')?JSON.parse(fs.readFileSync(dir+'/audit.json')).checked:null
const tally=list=>list.reduce((o,k)=>(o[k]=(o[k]??0)+1,o),{})
const at=(v,p)=>v.length?+(v[Math.min(v.length-1,Math.floor(p*v.length))]/1000).toFixed(1):null
const modes=Object.fromEntries(run.modes.map(mode=>{
  const r=rows.map(x=>x[mode]), ok=r.filter(x=>!x.error), ms=ok.map(x=>x.ms).sort((a,b)=>a-b)
  return [mode,{roots:r.length,errors:tally(r.filter(x=>x.error).map(x=>x.error)),immediate:ok.filter(x=>x.plan?.kind==='immediate').length,setup:ok.filter(x=>x.plan?.kind==='setup').length,
    noSuggestion:ok.filter(x=>!x.plan).length,maiaUnavailable:ok.filter(x=>x.degraded).length,unstable:ok.filter(x=>x.unstable).length,
    rejectedSetups:tally(ok.flatMap(x=>x.setups.filter(s=>s.rejection).map(s=>s.rejection))),
    audited:audit&&tally(audit.filter(a=>a.modes.includes(mode)).map(a=>a.result)),seconds:{median:at(ms,.5),p95:at(ms,.95),max:at(ms,.9999)}}]
}))
const shown=x=>x.error?'error':x.plan?JSON.stringify([x.plan.kind,x.plan.move,x.plan.responses.filter(q=>q.verifiedBrilliant).map(q=>[q.move,q.continuation])]):'none'
const differ=run.modes.length>1?rows.filter(x=>shown(x.engine)!==shown(x.maia)).map(x=>({id:x.id,index:x.index,engine:shown(x.engine),maia:shown(x.maia)})):[]
console.log(JSON.stringify({cohort:run.cohort,sample:run.sample,modes,differ,suggestions:audit?.map(({id,index,modes,kind,san,root,lines,defenses,result,playerChoseIt,actualNext})=>({game:'https://lichess.org/'+id+'#'+index,modes,kind,san,loss:root.loss,lines:lines?.map(l=>({reply:l.reply,source:l.source,maia:l.probability,target:l.target,best:l.replyIsBestDefense,safe:l.check.safe,loss:l.check.loss})),defenses,result,playerChoseIt,actualNext}))},null,1))
