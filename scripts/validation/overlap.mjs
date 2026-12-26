// Positions (with the move played) shared between a new sample and earlier ones.
// node scripts/validation/overlap.mjs NEW_SAMPLE EARLIER_SAMPLE...
import fs from 'node:fs'
import {Chess} from 'chess.js'
const load=f=>JSON.parse(fs.readFileSync(f)).games
const key=b=>b.fen().split(' ').slice(0,4).join(' ')
const seen=new Map()
for(const f of process.argv.slice(3)) for(const g of load(f)){const b=new Chess();g.moves.forEach(m=>{seen.set(key(b)+'|'+m,g.id);b.move(m)})}
let plies=0,shared=0;const deep=[];const byPly={}
const alerts=new Map(fs.readFileSync('benchmarks/runs/fresh/paired/games.jsonl','utf8').trim().split('\n').map(JSON.parse).map(g=>[g.id,new Set(g.rows.filter(r=>r.base.label==='Brilliant'||r.both?.label==='Brilliant').map(r=>r.index))]))
let alertShared=[]
for(const g of load(process.argv[2])){const b=new Chess();g.moves.forEach((m,i)=>{plies++;const s=seen.get(key(b)+'|'+m);if(s){shared++;const k=Math.floor(i/10)*10;byPly[k]=(byPly[k]??0)+1;if(i>=24)deep.push(g.id+'#'+i+'='+s);if(alerts.get(g.id)?.has(i))alertShared.push(g.id+'#'+i+'='+s)};b.move(m)})}
console.log(JSON.stringify({plies,shared,byPly,deepCount:deep.length,deep:deep.slice(0,20),alertShared}))
