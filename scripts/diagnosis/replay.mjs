// Replay whole games so every verdict sees the same engine search history as the
// 1,000-game run, and record a full stage trace at the listed plies.
// node scripts/diagnosis/replay.mjs CASES.json OUTPUT_DIR   (cases: [{id,index}])
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {observationIdentity} from '../observation-identity.mjs'

const [casesFile,out,sample='benchmarks/runs/thousand/sample.json']=process.argv.slice(2)
if(!out) throw new Error('Supply cases.json and an output directory')
const cases=JSON.parse(fs.readFileSync(casesFile))
const byID=new Map(JSON.parse(fs.readFileSync(sample)).games.map(g=>[g.id,g]))
const wanted=new Map()
for(const c of cases) wanted.set(c.id,[...(wanted.get(c.id)??[]),c.index])
const fingerprint=()=>createHash('sha256').update(observationIdentity(cases,[12,15,18],import.meta.filename))
  .update(fs.readFileSync('scripts/diagnosis/trace.ts')).update(fs.readFileSync('src/reviewEngine.ts')).digest('hex')
const identity=fingerprint()
const log=out+'/traces.jsonl'
const done=new Set()
if(fs.existsSync(out)){
  assert.equal(JSON.parse(fs.readFileSync(out+'/run.json')).identity,identity,'Different run identity. Use a new directory.')
  if(fs.existsSync(log)) for(const l of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean)) done.add(JSON.parse(l).id)
}else{
  fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(out+'/run.json',JSON.stringify({identity,started:new Date(),cases:cases.length,games:wanted.size,sample,
    engine:'Stockfish 18 lite single',deadlines:'app defaults (20 s, 60 s, one cold two-line retry per game)'},null,2)+'\n')
}
// Short prefixes first, so a slow game cannot hold back the rest.
const todo=[...wanted].filter(([id])=>!done.has(id)).sort((a,b)=>Math.max(...a[1])-Math.max(...b[1]))
const port=Number(process.env.PORT||4197)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false}})
await server.listen()
const browser=await chromium.launch()
let cursor=0,failed=0
const worker=async()=>{
  const page=await browser.newPage()
  await page.route('**/diagnose',r=>r.fulfill({contentType:'text/html',body:'<title>Diagnosis</title>'}))
  await page.goto(`http://127.0.0.1:${port}/diagnose`)
  await page.evaluate(async()=>{await (await import('/src/lib/openingBook.ts')).loadOpeningBook()})
  while(cursor<todo.length){
    const [id,indices]=todo[cursor++]
    const start=Date.now()
    try{
      const result=await page.evaluate(async ({moves,indices})=>{
        const {ReviewEngine}=await import('/src/reviewEngine.ts')
        const {analyzeMove,engineMove}=await import('/src/lib/analysis.ts')
        const {trace,extras}=await import('/scripts/diagnosis/trace.ts')
        const {positionAt}=await import('/src/lib/game.ts')
        const board=positionAt({moves:[]},0)
        const engine=new ReviewEngine()
        const last=Math.max(...indices), traces=[], verdicts=[]
        try{
          for(let index=0;index<=last;index++){
            const move=board.moves({verbose:true}).find(m=>m.lan===moves[index])
            if(!move) throw new Error('Illegal move '+index)
            let r
            if(indices.includes(index)){
              const t=await trace(engine,board,move)
              const side=new ReviewEngine()
              try{t.extra=await extras(side,board,move,t)}catch(e){t.extraError=e.message}finally{side.destroy()}
              traces.push({index,...t}); r=t
            }else r=await analyzeMove(engine,board,move)
            if(r.label==='Brilliant'||(r.gap??r.evidenceGap)) verdicts.push({index,label:r.label,gap:r.gap??r.evidenceGap??null,cost:r.confirmedCost})
            engineMove(board,moves[index])
          }
          return {traces,verdicts,retries:engine.retries}
        }finally{engine.destroy()}
      },{moves:byID.get(id).moves,indices})
      fs.appendFileSync(log,JSON.stringify({id,...result,ms:Date.now()-start})+'\n')
      console.log(new Date().toISOString(),id,indices.join(),Date.now()-start,'ms')
    }catch(error){
      failed++
      fs.appendFileSync(out+'/failures.jsonl',JSON.stringify({id,indices,at:new Date(),error:error.message.split('\n')[0]})+'\n')
      console.error('FAILED',id,error.message.split('\n')[0])
    }
  }
  await page.close()
}
await Promise.all(Array.from({length:Number(process.env.WORKERS||5)},worker))
await browser.close();await server.close()
assert.equal(fingerprint(),identity,'Sources changed during the run.')
console.log(failed?failed+' games unresolved. Rerun the same command to retry them.':'Complete')
process.exitCode=failed?1:0
