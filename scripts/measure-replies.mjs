import fs from 'node:fs'
import { Chess } from 'chess.js'
import {createHash} from 'node:crypto'

const dir='benchmarks/runs/player-games'
const sample=fs.readFileSync(dir+'/sample.json')
const {games}=JSON.parse(sample)
const rows=[]
for(const game of games) {
  const {id,index,moves,white,black}=game
  const board=new Chess()
  // Predict the reply after the player's real move, regardless of what the coach recommends.
  for (const move of moves.slice(0,index+1)) board.move(move)
  const active=board.turn()==='w'?white:black
  const other=board.turn()==='w'?black:white
  const rating=n=>Math.min(2800,Math.max(800,n))
  const response=await fetch('http://127.0.0.1:8000/predict',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({fen:board.fen(),active_elo:rating(active),opponent_elo:rating(other),top_k:8}),signal:AbortSignal.timeout(30000)})
  if (!response.ok) throw new Error('Maia '+response.status+' for '+id)
  const data=await response.json()
  const legal=board.moves({verbose:true}).map(m=>m.lan)
  const forecast=data.moves.map(m=>m.move)
  if(!forecast.length || forecast.some(m=>!legal.includes(m))) throw new Error('Invalid forecast')
  const actual=moves[index+1]
  rows.push({id,index,actual,legal:legal.length,rank:forecast.includes(actual)?forecast.indexOf(actual)+1:null,forecast:data.moves})
}
const digest=data=>createHash('sha256').update(data).digest('hex')
const stats=rs=>({n:rs.length,top1:rs.filter(r=>r.rank===1).length,top3:rs.filter(r=>r.rank && r.rank<=3).length,top8:rs.filter(r=>r.rank).length})
const report={all:stats(rows),choice:stats(rows.filter(r=>r.legal>1)),sample:digest(sample),
  weights:digest(fs.readFileSync('services/maia/maia2_models/rapid_model.pt')),rows}
console.log(report.all,report.choice)
fs.writeFileSync(process.argv[2],JSON.stringify(report)+'\n',{flag:'wx'})
