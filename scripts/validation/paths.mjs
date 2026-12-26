// Position-only coach runs on identical roots, engine-only and Maia-assisted.
// The browser receives moves up to the decision point and nothing after it.
// node scripts/validation/paths.mjs SAMPLE.json OUTPUT_DIR ordinary|tactical|ROOTS.json COUNT [IDS]
// COACH=/src/lib (default) or /scripts/comparison/frozen selects the detector and planner.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
const [sample,out,cohort,count,ids]=process.argv.slice(2)
// cohort may also be a JSON file of [{id,index}], for positions chosen some other way.
const listed=cohort?.endsWith('.json')&&new Map(JSON.parse(fs.readFileSync(cohort)).map(r=>[r.id,r.index]))
assert((listed||['ordinary','tactical'].includes(cohort))&&out)
const modes=(process.env.MODES??'engine,maia').split(','), coach=process.env.COACH??'/src/lib'
const roots=[]
for(const g of JSON.parse(fs.readFileSync(sample)).games){
  if(ids&&!ids.split(',').includes(g.id)) continue
  // Tactical roots use only the opponent's previous error, as in the January run.
  const index=listed?listed.get(g.id)??-1:cohort==='ordinary'?g.index:g.moves.findIndex((_,i)=>{
    if(i<12||i===g.index||i+2>=g.moves.length) return false
    const [a,b]=g.evaluation.slice(i-2,i).map(v=>v==null?NaN:Number(v))
    return Math.abs(a)<=2&&(b-a)*(i%2?-1:1)>=2
  })
  if(index>=0) roots.push({id:g.id,index,history:g.moves.slice(0,index),elo:Math.min(2800,Math.max(800,index%2?g.white:g.black))})
  if(roots.length===Number(count)) break
}
const files=dir=>fs.readdirSync(dir).filter(f=>f.endsWith('.ts')&&!f.endsWith('.test.ts')).sort().map(f=>dir+'/'+f)
const fingerprint=()=>{const h=createHash('sha256').update(JSON.stringify({roots,modes,coach,cohort}))
  for(const f of [import.meta.filename,'public/engine/stockfish-18-lite-single.wasm','public/engine/stockfish-18-lite-single.js',...files('.'+coach)])h.update(fs.readFileSync(f));return h.digest('hex')}
const identity=fingerprint(), log=out+'/observations.jsonl', done=new Set()
if(fs.existsSync(out+'/run.json')){
  assert.equal(JSON.parse(fs.readFileSync(out+'/run.json')).identity,identity)
  if(fs.existsSync(log)) for(const l of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean)) done.add(JSON.parse(l).id)
}else{
  let maia=null
  if(modes.includes('maia')){maia=await (await fetch('http://127.0.0.1:8000/health')).json();assert(maia.model_loaded,'Maia is not ready')}
  fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(out+'/run.json',JSON.stringify({identity,sample,cohort,modes,coach,creativity:50,budget:20,roots:roots.length,maia,started:new Date()},null,2)+'\n')
}
const todo=roots.filter(r=>!done.has(r.id)), port=Number(process.env.PORT||4199)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}})
await server.listen()
const browser=await chromium.launch()
let cursor=0
const worker=async()=>{
  const page=await browser.newPage()
  await page.route('**/paths',r=>r.fulfill({contentType:'text/html',body:'<title>Paths</title>'}))
  await page.goto(`http://127.0.0.1:${port}/paths`)
  await page.evaluate(async coach=>{await (await import(coach+'/openingBook.ts')).loadOpeningBook()},coach)
  while(cursor<todo.length){
    const {id,index,history,elo}=todo[cursor++], row={id,index,elo}
    for(const mode of modes){
      const start=Date.now()
      row[mode]=await page.evaluate(async({history,elo,useMaia,coach})=>{
        const {StockfishClient}=await import(coach+'/stockfish.ts'),{searchPosition}=await import(coach+'/coach.ts'),{positionAt}=await import(coach+'/game.ts')
        const board=positionAt({moves:[]},0)
        for(const m of history) board.move(m)
        const engine=new StockfishClient()
        try{return await searchPosition(engine,board,{elo,creativity:50,useMaia})}catch(e){return {error:e.message}}finally{engine.destroy()}
      },{history,elo,useMaia:mode==='maia',coach})
      row[mode].ms=Date.now()-start
    }
    fs.appendFileSync(log,JSON.stringify(row)+'\n');done.add(id)
    console.log(done.size+'/'+roots.length,id,modes.map(m=>row[m].error??row[m].plan?.kind??'-').join(' '))
  }
  await page.close()
}
await Promise.all(Array.from({length:Math.min(Number(process.env.WORKERS||5),todo.length)},worker))
await browser.close();await server.close()
assert.equal(fingerprint(),identity,'Sources changed during the run.')
fs.writeFileSync(out+'/complete.json',JSON.stringify({completed:new Date(),roots:roots.length,identity})+'\n')
console.log('Complete',done.size)
