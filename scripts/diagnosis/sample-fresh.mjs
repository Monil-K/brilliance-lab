// Same eligibility rules as scripts/sample-player-games.mjs, over several months.
// Excludes both earlier samples by game ID and full move sequence.
// node scripts/diagnosis/sample-fresh.mjs DATA_DIR OUTPUT.json PER_MONTH MONTH...
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {Chess} from 'chess.js'
const [data,out,per,...months]=process.argv.slice(2)
const earlier=['benchmarks/runs/player-games/sample.json','benchmarks/runs/thousand/sample.json'].flatMap(f=>JSON.parse(fs.readFileSync(f)).games)
const seen=new Set(earlier.flatMap(g=>[g.id,g.moves.join(' ')]))
const games=[],sources=[]
for(const month of months){
  const file=`${data}/${month}.pgn`, reasons={}, skip=r=>{reasons[r]=(reasons[r]??0)+1}
  let taken=0,read=0
  for(const pgn of fs.readFileSync(file,'utf8').split(/(?=^\[Event )/m).slice(0,-1)){
    if(taken===Number(per)) break
    read++
    if(!/^\[Event "Rated (Blitz|Rapid) game"/.test(pgn)){skip('time control or event');continue}
    if(!pgn.includes('[%eval')){skip('no archived evaluation');continue}
    const tags=Object.fromEntries(Array.from(pgn.matchAll(/^\[(\w+) "(.+)"\]/gm),m=>[m[1],m[2]]))
    if(!['1-0','0-1','1/2-1/2'].includes(tags.Result)||!pgn.trim().endsWith(tags.Result)||tags.FEN||tags.WhiteTitle==='BOT'||tags.BlackTitle==='BOT'){skip('incomplete, custom start or bot');continue}
    const id=tags.Site.split('/').at(-1)
    if(seen.has(id)){skip('earlier game');continue}
    if(!(tags.UTCDate??tags.Date)?.startsWith(month.replace('-','.'))){skip('date');continue}
    const board=new Chess();board.loadPgn(pgn)
    const history=board.history({verbose:true}),moves=history.map(m=>m.lan)
    if(moves.length<24){skip('short');continue}
    if(seen.has(moves.join(' '))){skip('earlier move sequence');continue}
    const comments=new Map(board.getComments().map(c=>[c.fen,c.comment]))
    const evaluation=history.map(m=>comments.get(m.after)?.match(/\[%eval ([^\]]+)\]/)?.[1]??null)
    if(evaluation.filter(Boolean).length<moves.length-2){skip('evaluations missing');continue}
    const index=12+createHash('sha256').update('pilot-1/'+id).digest().readUInt32BE()%(moves.length-14)
    const position=history[index].before.split(' ').slice(0,4).join(' ')
    if(seen.has(position)){skip('repeated sampled position');continue}
    seen.add(id).add(position).add(moves.join(' '))
    games.push({id,event:tags.Event,white:+tags.WhiteElo,black:+tags.BlackElo,time:tags.TimeControl,result:tags.Result,index,moves,evaluation})
    taken++
  }
  if(taken!==Number(per)) throw new Error('Insufficient games in '+month)
  sources.push({month,url:`https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`,prefixBytes:fs.statSync(`${data}/${month}.zst`).size,
    prefixSHA256:createHash('sha256').update(fs.readFileSync(`${data}/${month}.zst`)).digest('hex'),recordsRead:read,taken,skipped:reasons})
}
fs.mkdirSync(out.replace(/\/[^/]*$/,''),{recursive:true})
fs.writeFileSync(out,JSON.stringify({source:'Lichess open database',license:'CC0',sources,games})+'\n',{flag:'wx'})
console.log(JSON.stringify({games:games.length,plies:games.reduce((n,g)=>n+g.moves.length,0),blitz:games.filter(g=>g.event.includes('Blitz')).length,sources},null,1))
