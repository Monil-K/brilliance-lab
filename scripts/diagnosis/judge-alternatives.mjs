// Full-network depth-19 search of the strongest move other than the one played.
// The archived audit already holds the best and played scores at this depth.
// node scripts/diagnosis/judge-alternatives.mjs CASES.json OUTPUT.jsonl
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {Chess} from 'chess.js'

if(process.argv[2]==='--worker'){
  // Same engine build, commands and depth as scripts/full-engine-judge.mjs, whose
  // reader only accepts one restricted move. This one accepts any listed move.
  const {default:init}=await import('stockfish')
  const engine=await init('single')
  const depth=19
  const deadline=Number(process.env.JUDGE_TIMEOUT_MS??600000)
  const search=(moves,only)=>new Promise((resolve,reject)=>{
    let score
    const timer=setTimeout(()=>reject(new Error('Judge timeout')),deadline)
    engine.listener=line=>{
      const m=line.match(/^info depth (\d+) .* score (cp|mate) (-?\d+) .* pv (.+)$/)
      if(m) score={depth:+m[1],unit:m[2],value:+m[3],pv:m[4].trim().split(' ')}
      if(!line.startsWith('bestmove ')) return
      clearTimeout(timer)
      const best=line.split(' ')[1]
      if(!score||score.depth<depth||score.pv[0]!==best||!only.includes(best)) reject(new Error('Insufficient judge search'))
      else resolve(score)
    }
    engine.sendCommand('ucinewgame')
    engine.sendCommand('position startpos moves '+moves.join(' '))
    engine.sendCommand('go depth '+depth+' searchmoves '+only.join(' '))
  })
  process.on('message',async ({id,index,history,uci,exclude=[]})=>{
    const board=new Chess()
    for(const m of history) board.move(m)
    const others=board.moves({verbose:true}).map(m=>m.lan).filter(m=>m!==uci&&!exclude.includes(m))
    try{ process.send({id,index,uci,exclude,depth,alternative:others.length?await search(history,others):null}) }
    catch(e){ process.send({id,index,uci,error:e.message}) }
  })
}else{
  const [casesFile,out,sample='benchmarks/runs/thousand/sample.json']=process.argv.slice(2)
  const games=new Map(JSON.parse(fs.readFileSync(sample)).games.map(g=>[g.id,g]))
  const key=r=>r.id+'/'+r.index
  const done=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').trim().split('\n').filter(Boolean).map(l=>key(JSON.parse(l))):[])
  const queue=JSON.parse(fs.readFileSync(casesFile)).filter(c=>!done.has(key(c)))
  let failed=0
  await Promise.all(Array.from({length:Math.min(Number(process.env.WORKERS||5),queue.length)},()=>new Promise((resolve,reject)=>{
    const child=fork(import.meta.filename,['--worker'])
    const next=()=>{
      const c=queue.shift()
      if(!c) return child.disconnect()
      const moves=games.get(c.id).moves
      child.send({...c,uci:moves[c.index],history:moves.slice(0,c.index)})
    }
    child.on('message',row=>{
      if(row.error){failed++;console.error('FAILED',key(row),row.error)}
      else{assert(!done.has(key(row)));fs.appendFileSync(out,JSON.stringify(row)+'\n')}
      next()
    })
    child.on('error',reject);child.on('exit',code=>code?reject(new Error('Judge worker exit '+code)):resolve())
    next()
  })))
  console.log('Saved',games.size&&fs.readFileSync(out,'utf8').trim().split('\n').length,'failed',failed)
  process.exitCode=failed?1:0
}
