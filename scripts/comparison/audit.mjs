// Recheck each distinct alert or independent sacrifice case once. Each worker
// owns a separate full-network engine. Only the parent appends completed rows.
import fs from 'node:fs'
import {fork} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

if (process.argv.includes('--worker')) {
  const {depth,evaluate}=await import('../full-engine-judge.mjs')
  process.on('message',async ({id,index,uci,history})=>{
    const judge=await evaluate(history,uci,25)
    process.send({id,index,uci,depth,...judge})
  })
} else {
  const root='benchmarks/runs/thousand/'
  const games=new Map(JSON.parse(fs.readFileSync(root+'sample.json')).games.map(g=>[g.id,g]))
  const reference=JSON.parse(fs.readFileSync(root+'reference.json')).examples
  const log=root+'audit.jsonl'
  const rows=file=>fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[]
  const key=r=>r.id+'/'+r.index
  const done=new Set()
  for(const r of rows(log)){
    assert(!done.has(key(r)) && games.get(r.id).moves[r.index]===r.uci && r.depth===19)
    done.add(key(r))
  }
  const workers=Number(process.env.WORKERS||4)
  assert(Number.isInteger(workers)&&workers>0&&workers<=8)
  while(true){
    const complete=fs.existsSync(root+'paired/complete.json')
    const paired=rows(root+'paired/games.jsonl')
    const alerts=paired.flatMap(r=>r.alerts.map(a=>({...a,id:r.id})))
    const queue=[...new Map([...alerts,...reference].map(r=>[key(r),r])).values()].filter(r=>!done.has(key(r)))
    console.log('Saved',done.size,'remaining',queue.length)
    let cursor=0
    const worker=()=>new Promise((resolve,reject)=>{
      const child=fork(import.meta.filename,['--worker'])
      let current
      function next(){
        if(cursor===queue.length) {
          child.disconnect()
          return
        }
        current=queue[cursor++]
        const {id,index,uci}=current
        const game=games.get(id)
        assert.equal(game.moves[index],uci)
        child.send({id,index,uci,history:game.moves.slice(0,index)})
      }
      child.on('message',row=>{
        assert.equal(key(row),key(current))
        assert(!done.has(key(row)))
        fs.appendFileSync(log,JSON.stringify(row)+'\n')
        done.add(key(row))
        console.log(new Date().toISOString(),done.size,row.id,row.index)
        current=null
        next()
      })
      child.on('error',reject)
      child.on('exit',code=>{
        if(code || current) reject(new Error('Audit worker stopped at '+key(current)))
        else resolve()
      })
      next()
    })
    await Promise.allSettled(Array.from({length:Math.min(workers,queue.length)},worker)).then(results=>{
      const failure=results.find(r=>r.status==='rejected')
      if(failure)throw failure.reason
    })
    if(complete){
      assert.equal(paired.length,games.size)
      break
    }
    if(!process.argv.includes('--follow')) break
    await wait(5000)
  }
}
