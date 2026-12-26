// Input: decompressed prefix of the public Lichess archive. Ignore the final partial record.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { Chess } from 'chess.js'

const [file,output,mode] = process.argv.slice(2)
if (mode && mode !== 'thousand') throw new Error('Unknown sample')
const target = mode ? 1000 : 100
const month = mode ? '2024-02' : '2024-01'
const source = `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`
const previous = mode ? JSON.parse(fs.readFileSync('benchmarks/runs/player-games/sample.json')).games : []
const records = fs.readFileSync(file,'utf8').split(/(?=^\[Event )/m).slice(0,-1)
const games = []
const unique = new Set(previous.flatMap(g => [g.id, g.moves.join(' ')]))
for (const pgn of records) {
  if (!/^\[Event "Rated (Blitz|Rapid) game"/.test(pgn) || !pgn.includes('[%eval')) continue
  const tags = Object.fromEntries(Array.from(pgn.matchAll(/^\[(\w+) "(.+)"\]/gm),m=>[m[1],m[2]]))
  if (!['1-0','0-1','1/2-1/2'].includes(tags.Result) || !pgn.trim().endsWith(tags.Result)
      || tags.FEN || tags.WhiteTitle==='BOT' || tags.BlackTitle==='BOT') continue
  const id = tags.Site.split('/').at(-1)
  if (unique.has(id)) continue
  if (!tags.Date?.startsWith(month.replace('-', '.'))) continue
  const board = new Chess()
  board.loadPgn(pgn)
  const history = board.history({verbose:true})
  const moves = history.map(m=>m.lan)
  if (moves.length<24 || unique.has(moves.join(' '))) continue
  const evaluation = []
  const comments = new Map(board.getComments().map(({fen,comment})=>[fen,comment]))
  for (const [i,m] of history.entries()) evaluation[i] = comments.get(m.after)?.match(/\[%eval ([^\]]+)\]/)?.[1] ?? null
  if (evaluation.filter(Boolean).length < moves.length - 2) continue
  const index = 12 + createHash('sha256').update('pilot-1/'+id).digest().readUInt32BE() % (moves.length-14)
  const key = history[index].before.split(' ').slice(0,4).join(' ')
  if (unique.has(key)) continue
  unique.add(id)
  unique.add(key)
  unique.add(moves.join(' '))
  games.push({id,event:tags.Event,white:+tags.WhiteElo,black:+tags.BlackElo,time:tags.TimeControl,result:tags.Result,index,moves,evaluation})
  if (games.length===target) break
}
if (games.length!==target) throw new Error('Insufficient complete games')
fs.writeFileSync(output,JSON.stringify({source,license:'CC0',games})+'\n',{flag:'wx'})
console.log('Games',games.length,'plies',games.reduce((n,g)=>n+g.moves.length,0))
