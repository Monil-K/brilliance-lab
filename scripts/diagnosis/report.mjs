// One row per diagnostic case, built only from saved traces and judge records.
// node scripts/diagnosis/report.mjs [RUN_DIR] prints a summary and writes misses.csv + summary.json
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'

const root='benchmarks/runs/thousand/', dir=process.argv[2]||'benchmarks/runs/miss-audit'
const lines=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[]
const key=r=>r.id+'/'+r.index
const games=new Map(JSON.parse(fs.readFileSync(root+'sample.json')).games.map(g=>[g.id,g]))
const reference=new Map(JSON.parse(fs.readFileSync(root+'reference.json')).examples.map(r=>[key(r),r]))
const judge=new Map(lines(root+'audit.jsonl').map(r=>[key(r),r]))
const archived=new Map(lines(root+'paired/games.jsonl').flatMap(g=>g.alerts.map(a=>[g.id+'/'+a.index,a])))
const rivals=new Map(lines(dir+'/judge-alternatives.jsonl').map(r=>[key(r),r.alternative]))
const independent=new Map(lines(dir+'/judge-independent.jsonl').map(r=>[key(r),r.alternative]))
const notes=JSON.parse(fs.readFileSync(dir+'/assessments.json'))
const number=s=>!s?NaN:s.unit==='mate'?Math.sign(s.value)*1e5:s.value
const cases=JSON.parse(fs.readFileSync(dir+'/cases.json'))
const traces=new Map(lines(dir+'/baseline/traces.jsonl').flatMap(g=>g.traces.map(t=>[g.id+'/'+t.index,t])))
const score=s=>!s?'':s.mate!=null?'#'+s.mate:String(s.cp)
const judged=s=>!s?'':s.unit==='mate'?'#'+s.value:String(s.value)

// Does the rival line play this very sacrifice later, and from the same board?
export function deferred(fen,uci,pv){
  const board=new Chess(fen), start=board.fen().split(' ').slice(0,4).join(' ')
  const moved=board.get(uci.slice(0,2))
  for(const [i,m] of pv.entries()){
    if(i && i%2===0 && m===uci){
      const p=board.get(uci.slice(0,2))
      if(p?.type===moved.type) return {ply:i,sameBoard:board.fen().split(' ').slice(0,4).join(' ')===start}
    }
    board.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]})
  }
  return null
}

// Assessments are the auditor's reading of the evidence, not engine output or a
// human label. Hand-written notes exist only where the general rule is too coarse.
function assess(c,t,ref,hit){
  if(hit) return {}
  const own=notes[key(c)]
  if(own) return {assessment:own[0],assessmentReason:own[1]}
  const rival=number(independent.get(key(c))??rivals.get(key(c)))
  assert(ref.winning && rival>=300,'Needs a written assessment: '+key(c))
  return t.stage==='another winning move'
    ?{assessment:'justified',assessmentReason:'A different move also wins at depth 19.'}
    :{assessment:'justified outcome, weak reason',assessmentReason:'A different move also wins at depth 19, but the detector rejected this earlier ('+t.stage+').'}
}

const table=[]
for(const c of cases){
  const t=traces.get(key(c)), ref=reference.get(key(c)), j=judge.get(key(c)), old=archived.get(key(c))
  assert.equal(games.get(c.id).moves[c.index],ref.uci)
  if(!t){table.push({...c,id:c.id,index:c.index,san:ref.san,stage:'unresolved search',winning:ref.winning});continue}
  assert.equal(t.uci,ref.uci)
  const historical=old?.revised.label==='Brilliant'
  const d=t.deep, rival=t.alternative
  const later=rival&&deferred(t.fen,t.uci,rival.pv)
  const x=t.extra??{}
  const later18=x.alternative18&&deferred(t.fen,t.uci,x.alternative18.pv)
  const wins=s=>s?(s.mate!=null?s.mate>0:s.cp>=300):null
  table.push({id:c.id,index:c.index,ply:c.index+1,san:t.san,reply:ref.reply,winning:ref.winning,missed:!historical,
    replayLabel:t.label,agrees:historical===(t.label==='Brilliant'),stage:t.stage,shortlist:t.shortlist??'none',
    screenScore:t.screen.score,screenLoss:t.screen.loss,screenFailure:t.screen.failure,exposed:t.exposed,
    loss15:d[0]?.loss??'not run',loss18:d[1]?.loss??'not run',
    played15:d[0]?score({cp:d[0].mate!=null?null:d[0].playedScore,mate:d[0].mate}):'extra '+score(x.played15),
    played18:d[1]?score({cp:d[1].mate!=null?null:d[1].playedScore,mate:d[1].mate}):'extra '+score(x.played18),
    best18:d[1]?score({cp:d[1].bestMate!=null?null:d[1].bestScore,mate:d[1].bestMate}):'not run',
    invested15:d[0]?.invested??'not run',invested18:d[1]?.invested??'not run',
    captures:t.captures.map(k=>k.san+(k.recapture.length?' then '+k.recapture.join('/'):'')+' net '+k.net).join('; '),
    acceptance:t.acceptance?'verified':'not established or not run',
    alternative:rival?rival.line[0]:'not run',alternativeScore:score(rival),alternativeLine:rival?.line.join(' ')??'',
    coldAlternative15:score(x.alternative15),coldAlternative18:score(x.alternative18),coldAlternative18Move:x.alternative18?.line[0]??'',
    coldAlternative18Line:x.alternative18?.line.join(' ')??'',
    alternativeWins18:wins(x.alternative18),
    sameSacrificeLater:later?(later.sameBoard?'yes, same board at +'+later.ply:'yes, at +'+later.ply):rival?'no':'',
    sameSacrificeLater18:later18?(later18.sameBoard?'yes, same board at +'+later18.ply:'yes, at +'+later18.ply):'no',
    judgeBest:judged(j?.best),judgeBestMove:j?.best.pv[0],judgePlayed:judged(j?.played),judgeLoss:j?.loss??'mate',
    judgeAlternative:judged(rivals.get(key(c))),judgeAlternativeMove:rivals.get(key(c))?.pv[0]??'',
    judgeWithoutSameIdea:judged(independent.get(key(c))),
    rivalWinsAtJudge:number(independent.get(key(c))??rivals.get(key(c)))>=300,
    ...assess(c,t,ref,historical),
    playedLine:(d[1]??t.screen).line.join(' '),gap:t.gap??'',fen:t.fen,extraError:t.extraError??''})
}
const misses=table.filter(r=>r.missed!==false)
const cols=[...new Set(misses.flatMap(Object.keys))]
const csv=v=>'"'+String(v??'').replaceAll('"','""')+'"'
fs.writeFileSync(dir+'/misses.csv',[cols,...misses.map(r=>cols.map(c=>r[c]))].map(r=>r.map(csv).join(',')).join('\n')+'\n')
const tally=(rows,f)=>rows.reduce((o,r)=>{const k=f(r);o[k]=(o[k]??0)+1;return o},{})
const winners=table.filter(r=>r.winning), split=(rows)=>({total:rows.length,flagged:rows.filter(r=>!r.missed).length})
const summary={assessments:tally(misses,r=>r.assessment),
  // 'Already winning' in the archive assumes best play, which can be the sacrifice itself.
  alreadyWinningSplit:{anotherMoveWins:split(winners.filter(r=>r.rivalWinsAtJudge)),onlyTheSacrificeWins:split(winners.filter(r=>!r.rivalWinsAtJudge))},
  flaggedDespiteAnotherWin:winners.filter(r=>r.rivalWinsAtJudge&&!r.missed).map(r=>key(r)+' '+r.san+' '+r.judgePlayed+' vs '+r.judgeAlternative),
  rivalStillWinsAt18:{checked:misses.filter(r=>r.stage==='another winning move').length,wins:misses.filter(r=>r.stage==='another winning move'&&r.alternativeWins18).length},cases:cases.length,traced:table.filter(r=>r.stage!=='unresolved search').length,misses:misses.length,
  disagreements:table.filter(r=>r.agrees===false).map(r=>key(r)+' '+r.san+' now '+r.replayLabel),
  stages:tally(misses,r=>(r.winning?'winning: ':'outside: ')+r.stage),
  rivalWasSameSacrifice:misses.filter(r=>r.sameSacrificeLater?.startsWith('yes')).map(r=>key(r)+' '+r.san+' '+r.sameSacrificeLater)}
fs.writeFileSync(dir+'/summary.json',JSON.stringify(summary,null,2)+'\n')
fs.writeFileSync(dir+'/table.json',JSON.stringify(table,null,1)+'\n')
console.log(JSON.stringify(summary,null,2))
