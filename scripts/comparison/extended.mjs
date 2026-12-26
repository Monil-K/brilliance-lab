// Run both policies in the same browser on the same engine evidence.
// Use one fresh review engine per game. The pilot reads from the revised
// review's per-ply cache, with a separate worker for pilot-only queries.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {observationIdentity} from '../observation-identity.mjs'

const [sample,out]=process.argv.slice(2)
if(!out) throw new Error('Supply sample.json and output directory')
const {games}=JSON.parse(fs.readFileSync(sample))
const workers=Number(process.env.WORKERS || 6)
const fingerprint=()=>observationIdentity([games,fs.readFileSync('scripts/comparison/pilot.ts','utf8'),
  fs.readFileSync('src/reviewEngine.ts','utf8')],[12,15,18],import.meta.filename)
const identity=fingerprint()
const remaining=new Set(games.map(g=>g.id))
assert.equal(remaining.size,games.length)
const log=out+'/games.jsonl'
if(fs.existsSync(out)){
  assert.equal(JSON.parse(fs.readFileSync(out+'/run.json')).identity,identity)
  if(fs.existsSync(log)) for(const row of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)){
    assert(remaining.delete(row.id))
    assert.equal(games.find(g=>g.id===row.id).moves.length,row.plies)
  }
}else{
  fs.mkdirSync(out)
  fs.writeFileSync(out+'/run.json',JSON.stringify({identity,started:new Date(),workers,engine:'Stockfish 18 lite single',count:games.length},null,2)+'\n')
}
const todo=games.filter(g=>remaining.has(g.id))
// Retain the app's first deadline and depth. Allow the cold two-line
// recovery search extra time in an offline measurement of stalled games.
const server=await createServer({plugins:[{
  name:'allow-slow-recovery',enforce:'pre',
  transform(code,id){
    if(!id.endsWith('/src/lib/stockfish.ts'))return
    const original='depth >= 15 ? 60_000 : SEARCH_TIMEOUT_MS'
    assert(code.includes(original))
    return code.replace(original,'this.multiPV === 2 ? 600_000 : ('+original+')')
  }
}],server:{host:'127.0.0.1',port:4196,strictPort:true,hmr:false}})
await server.listen()
let cursor=0,browser
try {
  browser=await chromium.launch()
  const worker=async()=>{
    const page=await browser.newPage()
    await page.route('**/compare',r=>r.fulfill({contentType:'text/html',body:'<title>Paired game review</title>'}))
    await page.goto('http://127.0.0.1:4196/compare')
    await page.evaluate(async()=>{await (await import('/src/lib/openingBook.ts')).loadOpeningBook()})
    while(cursor<todo.length){
      const {id,moves}=todo[cursor++]
      const start=Date.now()
      try {
        page.on('console',m=>console.log(m.text()))
        const result=await page.evaluate(async moves=>{
          const {ReviewEngine}=await import('/src/reviewEngine.ts')
          const current=await import('/src/lib/analysis.ts')
          const pilot=await import('/scripts/comparison/pilot.ts')
          const {positionAt}=await import('/src/lib/game.ts')
          const board=positionAt({moves:[]},0)
          const engine=new ReviewEngine()
          let extra, additional=0
          const alerts=[]
          try{
            for(const [index,uci] of moves.entries()){
              const move=board.moves({verbose:true}).find(m=>m.lan===uci)
              if(!move) throw new Error('Illegal move '+index)
              const cache=new Map()
              const key=(b,d,m)=>JSON.stringify([b.fen(),d,m])
              const revised=await current.analyzeMove({async analyze(b,d,m){
                console.log(index,uci,d,m??"-")
                const value=await engine.analyze(b,d,m)
                cache.set(key(b,d,m),value)
                return value
              }},board,move)
              const old=await pilot.analyzeMove({async analyze(b,d,m){
                const shared=cache.get(key(b,d,m))
                if(shared) return shared
                additional++
                extra??=new ReviewEngine()
                return extra.analyze(b,d,m)
              }},board,move)
              if(old.label==='Brilliant'||revised.label==='Brilliant'){
                const summarize=r=>({label:r.label,depth:r.depth,loss:r.loss,confirmedCost:r.confirmedCost,
                  gap:r.evidenceGap,line:r.line,acceptance:r.acceptance,checks:r.checks,bestScore:r.bestScore,bestMate:r.bestMate})
                alerts.push({index,uci,san:move.san,old:summarize(old),revised:summarize(revised)})
              }
              current.engineMove(board,uci)
            }
            return {plies:moves.length,alerts,additional,retries:engine.retries+(extra?.retries??0)}
          }finally{engine.destroy();extra?.destroy()}
        },moves)
        fs.appendFileSync(log,JSON.stringify({id,...result,ms:Date.now()-start})+'\n')
        remaining.delete(id)
        console.log(new Date().toISOString(),games.length-remaining.size,id,result.plies)
      }catch(error){console.error(id,error.message)}
    }
    await page.close()
  }
  await Promise.all(Array.from({length:workers},worker))
  assert.equal(fingerprint(),identity)
  assert.equal(remaining.size,0,'Incomplete run. Resume with the same command.')
  fs.writeFileSync(out+'/complete.json',JSON.stringify({completed:new Date(),browser:browser.version(),identity})+'\n')
}finally{await browser?.close();await server.close()}
