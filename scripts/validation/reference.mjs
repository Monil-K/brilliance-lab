// Same rule as scripts/comparison/reference.mjs, for any run folder.
// Identify material investments from the actual game, without detector output.
// This deliberately narrow proxy covers immediate, accepted sacrifices only.
import { Chess } from 'chess.js'
import fs from 'node:fs'
import { loadOpeningBook, identifyBookMove } from '../../src/lib/openingBook.ts'

const root=process.argv[2].replace(/\/?$/,'/')
const games=JSON.parse(fs.readFileSync(root+'sample.json')).games
await loadOpeningBook(fs.readFileSync('public/data/lichess-openings.tsv','utf8'))
const values = {k:0,q:9,r:5,b:3,n:3,p:1}
const examples=[]
let taken=0
for(const game of games){
  const board=new Chess()
  for(const [i,uci] of game.moves.entries()){
    const played=board.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]})
    const next=game.moves[i+1]
    if(!next || !'nbrq'.includes(played.piece) || next.slice(2,4)!==played.to) continue
    const cost=values[played.piece]-(values[played.captured]??0)
    if(cost<2) continue
    const before=new Chess(played.before)
    if(identifyBookMove(before,played) || before.moves().length<2)continue
    const after=new Chess(board.fen())
    const reply=after.move(next)
    const recapture=after.moves({verbose:true}).some(m=>m.captured && m.to===reply.to)
    if(recapture && values[reply.promotion??reply.piece]>=cost) continue
    taken++
    // Avoid counting obvious blunders or desperate moves. Archive scores
    // are White-relative, with mate signs kept separate from pawn scores.
    const sign=i%2?-1:1
    const score=s=>s==null?NaN:s.startsWith('#')?sign*Math.sign(Number(s.slice(1)))*Infinity:sign*Number(s)
    const a=score(game.evaluation[i-1]), b=score(game.evaluation[i])
    if(!(a>=-1 && b>=-1 && b>=a-0.25-1e-8)) continue
    examples.push({id:game.id,index:i,uci,san:played.san,reply:reply.san,
      prior:game.evaluation[i-1],after:game.evaluation[i],winning:a>=3})
  }
}
fs.writeFileSync(root+'reference.json',JSON.stringify({taken,examples},null,2)+'\n',{flag:'wx'})
console.log({taken,selected:examples.length,competitive:examples.filter(r=>!r.winning).length})
