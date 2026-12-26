// Full-network depth-19 judge for the union of alerts and reference sacrifices
// in a paired run, plus the best move other than the one played.
// node scripts/validation/audit.mjs RUN_FOLDER PAIRED_DIR VARIANT   (resumable)
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {Chess} from 'chess.js'
if(process.argv[2]==='--worker'){
  const {default:init}=await import('stockfish')
  const engine=await init('single'), depth=19, deadline=Number(process.env.JUDGE_TIMEOUT_MS??300000)
  // Commands, engine and depth match scripts/full-engine-judge.mjs.
  const search=(moves,only)=>new Promise((resolve,reject)=>{
    let score
    const timer=setTimeout(()=>{reject(new Error('Judge timeout'))},deadline)
    engine.listener=line=>{
      const m=line.match(/^info depth (\d+) .* score (cp|mate) (-?\d+) .* pv (.+)$/)
      if(m) score={depth:+m[1],unit:m[2],value:+m[3],pv:m[4].trim().split(' ')}
      if(!line.startsWith('bestmove ')) return
      clearTimeout(timer)
      const best=line.split(' ')[1]
      if(!score||score.depth<depth||score.pv[0]!==best||(only&&!only.includes(best))) reject(new Error('Insufficient judge search'))
      else resolve(score)
    }
    engine.sendCommand('ucinewgame')
    engine.sendCommand('position startpos moves '+moves.join(' '))
    engine.sendCommand('go depth '+depth+(only?' searchmoves '+only.join(' '):''))
  })
  process.on('message',async ({id,index,uci,history})=>{
    try{
      const board=new Chess();for(const m of history) board.move(m)
      const others=board.moves({verbose:true}).map(m=>m.lan).filter(m=>m!==uci)
      const best=await search(history), played=best.pv[0]===uci?best:await search(history,[uci])
      const rival=!others.length?null:await search(history,others)
      const loss=best.unit==='cp'&&played.unit==='cp'?Math.max(0,best.value-played.value):null
      process.send({id,index,uci,depth,best,played,rival,loss,budget:25,safe:loss!==null?loss<=25:played.unit==='mate'&&played.value>0})
    }catch(e){process.send({id,index,uci,error:e.message});if(e.message==='Judge timeout')process.exit(3)}
  })
}else{
  const [root,paired,variant]=process.argv.slice(2)
  const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[]
  const key=r=>r.id+'/'+r.index
  const games=new Map(JSON.parse(fs.readFileSync(JSON.parse(fs.readFileSync(paired+'/run.json')).sample)).games.map(g=>[g.id,g]))
  const seen=read(paired+'/games.jsonl'), ids=new Set(seen.map(g=>g.id))
  const alerts=seen.flatMap(g=>g.rows.filter(r=>r.base.label==='Brilliant'||r[variant]?.label==='Brilliant').map(r=>({id:g.id,index:r.index,uci:r.uci})))
  const reference=JSON.parse(fs.readFileSync(root+'/reference.json')).examples.filter(r=>ids.has(r.id)).map(({id,index,uci})=>({id,index,uci}))
  const log=paired+'/audit.jsonl', done=new Set(read(log).map(key))
  const queue=[...new Map([...alerts,...reference].map(r=>[key(r),r])).values()].filter(r=>!done.has(key(r)))
  console.log('alerts',alerts.length,'reference',reference.length,'to judge',queue.length)
  let failed=0
  const lane=async()=>{while(queue.length) await new Promise((resolve,reject)=>{
    const child=fork(import.meta.filename,['--worker'],{stdio:['ignore','ignore','inherit','ipc']})
    const next=()=>{const c=queue.shift();if(!c){child.disconnect();return}
      const moves=games.get(c.id).moves;assert.equal(moves[c.index],c.uci);child.send({...c,history:moves.slice(0,c.index)})}
    child.on('message',row=>{
      if(row.error){failed++;console.error('UNRESOLVED',key(row),row.error);if(row.error==='Judge timeout')return}
      else fs.appendFileSync(log,JSON.stringify(row)+'\n')
      next()
    })
    child.on('error',reject);child.on('exit',()=>resolve())
    next()
  })}
  await Promise.all(Array.from({length:Number(process.env.WORKERS||6)},lane))
  console.log('Judged',read(log).length,'unresolved',failed);process.exitCode=failed?1:0
}
