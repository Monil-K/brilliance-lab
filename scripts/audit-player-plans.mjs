// Recheck every displayed recommendation with the larger Stockfish 18 NNUE build.
import {depth,evaluate,search} from './full-engine-judge.mjs'
import { Chess } from 'chess.js'
import fs from 'node:fs'
const [directory,output]=process.argv.slice(2)
const games=JSON.parse(fs.readFileSync('benchmarks/runs/player-games/sample.json')).games
const rows=fs.readFileSync(directory+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
if(JSON.parse(fs.readFileSync(directory+'/complete.json')).total!==rows.length) throw new Error('Incomplete set')
const checked=[]
for(const {id,index,search:result} of rows){
  if(!result?.plan) continue
  const {move,kind,responses,defense}=result.plan
  const game=games.find(g=>g.id===id)
  const history=game.moves.slice(0,index)
  const board=new Chess()
  for(const m of history) board.move(m)
  const entry={id,index,kind,move,san:board.move(move).san,root:await evaluate(history,move,20)}
  const reply=responses.filter(r=>r.verifiedBrilliant && r.continuation)
    .sort((a,b)=>Number(b.source==='engine')-Number(a.source==='engine')||b.probability-a.probability)[0]
  if(reply){
    const after=[...history,move]
    entry.defense=await search(after)
    entry.defenseMatches=entry.defense.pv[0]===defense
    entry.reply=reply.move
    entry.replySan=board.move(reply.move).san
    entry.targetSan=board.move(reply.continuation).san
    entry.target=await evaluate([...after,reply.move],reply.continuation,25)
  }
  checked.push(entry)
  console.log(id,entry.san,entry.root.safe,entry.defenseMatches,entry.target?.safe)
}
fs.writeFileSync(output,JSON.stringify({engine:'Stockfish 18 full single',depth,checked},null,2)+'\n',{flag:'wx'})
