// List every verdict a variant changed, from a saved paired run.
// node scripts/comparison/changes.mjs RUN_DIR [VARIANT]
import fs from 'node:fs'
import {Chess} from 'chess.js'
const [dir,only]=process.argv.slice(2)
const run=JSON.parse(fs.readFileSync(dir+'/run.json'))
const rows=fs.readFileSync(dir+'/games.jsonl','utf8').trim().split('\n').map(JSON.parse)
const games=new Map(JSON.parse(fs.readFileSync(run.sample)).games.map(g=>[g.id,g]))
const hit=r=>r?.label==='Brilliant'
const san=(fen,pv)=>{const b=new Chess(fen);return pv.slice(0,8).map(u=>b.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}).san).join(' ')}
console.log('games',rows.length,'plies',rows.reduce((n,r)=>n+r.plies,0),'baseline alerts',rows.flatMap(r=>r.rows).filter(r=>hit(r.base)).length,
  'baseline minutes',(rows.reduce((n,r)=>n+r.baseMs,0)/6e4).toFixed(1),'retries',rows.reduce((n,r)=>n+r.retries+r.extraRetries,0))
for(const name of only?[only]:Object.keys(run.variants)){
  const all=rows.flatMap(g=>g.rows.map(r=>({...r,id:g.id})))
  const variant=r=>r[name]??r.base
  const added=all.filter(r=>hit(variant(r))&&!hit(r.base)), removed=all.filter(r=>!hit(variant(r))&&hit(r.base))
  const cost=rows.map(r=>r.added[name]).filter(Boolean).reduce((o,a)=>({searches:o.searches+a.searches,ms:o.ms+a.ms,moves:o.moves+a.moves}),{searches:0,ms:0,moves:0})
  console.log(`\n${name}: alerts ${all.filter(r=>hit(variant(r))).length}, added ${added.length}, removed ${removed.length}, extra`,cost)
  for(const [kind,list] of [['+',added],['-',removed]]) for(const r of list){
    const board=new Chess();for(const m of games.get(r.id).moves.slice(0,r.index))board.move(m)
    const v=variant(r)
    console.log(kind,r.id,r.index,r.san,'|',v.mate!=null?'#'+v.mate:v.playedScore,'archive',games.get(r.id).evaluation[r.index-1],'|',san(board.fen(),v.line),'|',r.base.gap,'->',v.gap??'award',
      '|',(v.queries??[]).map(q=>q.depth+(q.after?'@':':')+san(q.after?new Chess(board.move(r.san).after).fen():board.fen(),q.pv).split(' ').slice(0,4).join(' ')+(q.after?(board.undo(),''):'')+'='+(q.cp??'#'+q.mate)).join(' ; '))
  }
}
