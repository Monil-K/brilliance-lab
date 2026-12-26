// Compare the frozen detector with candidate variants on identical positions,
// histories and searches. The frozen policy drives one engine per game. Variants
// reuse its per-move results and send anything extra to a separate worker.
// node scripts/comparison/paired.mjs SAMPLE.json OUTPUT_DIR [CASES.json]
// With CASES only the listed games are played, up to their last listed move.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'

const [sample,out,casesFile]=process.argv.slice(2)
if(!out) throw new Error('Supply sample.json and an output directory')
const variants=JSON.parse(process.env.VARIANTS??'{"both":{"captures":true,"delayed":true,"confirm18":false}}')
const only=casesFile&&JSON.parse(fs.readFileSync(casesFile))
const limit=new Map()
for(const c of only??[]) limit.set(c.id,Math.max(limit.get(c.id)??0,c.index+1))
const games=JSON.parse(fs.readFileSync(sample)).games.filter(g=>!only||limit.has(g.id)).map(g=>({id:g.id,moves:g.moves.slice(0,limit.get(g.id)??undefined)}))
const offset=Number(process.env.OFFSET||0), count=Number(process.env.COUNT||games.length)
const slice=games.slice(offset,offset+count)
const tree=dir=>fs.readdirSync(dir).filter(f=>f.endsWith('.ts')&&!f.endsWith('.test.ts')).sort().map(f=>dir+'/'+f)
const fingerprint=()=>{
  const h=createHash('sha256').update(JSON.stringify({games,variants}))
  for(const f of [import.meta.filename,'package-lock.json','public/engine/stockfish-18-lite-single.wasm','public/engine/stockfish-18-lite-single.js',
    'public/data/lichess-openings.tsv',...tree('scripts/comparison/frozen'),...tree('scripts/comparison/candidate'),...tree('src/lib')]) h.update(f).update(fs.readFileSync(f))
  return h.digest('hex')
}
const identity=fingerprint(), log=out+'/games.jsonl', done=new Set()
if(fs.existsSync(out+'/run.json')){
  assert.equal(JSON.parse(fs.readFileSync(out+'/run.json')).identity,identity,'Different run identity. Use a new directory.')
  if(fs.existsSync(log)) for(const l of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean)){
    const r=JSON.parse(l);assert(!done.has(r.id));assert.equal(r.plies,games.find(g=>g.id===r.id).moves.length);done.add(r.id)
  }
}else{
  fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(out+'/run.json',JSON.stringify({identity,started:new Date(),sample,games:games.length,variants,engine:'Stockfish 18 lite single',depths:[12,15,18]},null,2)+'\n')
}
const todo=slice.filter(g=>!done.has(g.id)), port=Number(process.env.PORT||4198)
const budgetMs=Number(process.env.GAME_BUDGET_MS||0)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}})
await server.listen()
const browser=await chromium.launch()
let cursor=0,failed=0
const worker=async()=>{
  let page
  const open=async()=>{
    page=await browser.newPage()
    await page.route('**/paired',r=>r.fulfill({contentType:'text/html',body:'<title>Paired policies</title>'}))
    await page.goto(`http://127.0.0.1:${port}/paired`)
    await page.evaluate(async()=>{
      await (await import('/scripts/comparison/frozen/openingBook.ts')).loadOpeningBook()
      await (await import('/src/lib/openingBook.ts')).loadOpeningBook()
    })
  }
  await open()
  while(cursor<todo.length){
    const game=todo[cursor++], start=Date.now()
    let timer
    try{
      const run=page.evaluate(async ({moves,variants})=>{
        const {ReviewEngine}=await import('/scripts/comparison/frozen/reviewEngine.ts')
        const frozen=await import('/scripts/comparison/frozen/analysis.ts')
        const candidate=await import('/scripts/comparison/candidate/analysis.ts')
        const {features}=await import('/scripts/comparison/candidate/sacrifice.ts')
        const {positionAt}=await import('/scripts/comparison/frozen/game.ts')
        const board=positionAt({initialFen:undefined,moves:[]},0)
        const engine=new ReviewEngine(), rows=[]
        let extra, plies=0, baseMs=0
        const added={}
        const view=r=>({label:r.label,gap:r.evidenceGap,cost:r.confirmedCost,loss:r.loss,line:r.line,best:r.bestMove,bestScore:r.bestScore,bestMate:r.bestMate,
          playedScore:r.playedScore,mate:r.mate,acceptance:r.acceptance?.map(a=>[a.depth,a.reply,a.cp,a.mate])??null})
        try{
          for(const [index,uci] of moves.entries()){
            const move=board.moves({verbose:true}).find(m=>m.lan===uci)
            if(!move) throw new Error('Illegal move '+index)
            const cache=new Map(), key=(b,d,m)=>JSON.stringify([b.fen(),d,m])
            let t=performance.now()
            const base=await frozen.analyzeMove({async analyze(b,d,m){const v=await engine.analyze(b,d,m);cache.set(key(b,d,m),v);return v}},board,move)
            baseMs+=performance.now()-t
            const row={index,uci,san:move.san,base:view(base)}
            let keep=base.label==='Brilliant'
            for(const [name,flags] of Object.entries(variants)){
              Object.assign(features,flags)
              const queries=[]
              t=performance.now()
              const r=await candidate.analyzeMove({async analyze(b,d,m){
                const k=key(b,d,m)
                const hit=cache.get(k)
                if(hit) return hit
                extra??=new ReviewEngine()
                const v=await extra.analyze(b,d,m)
                cache.set(k,v)
                queries.push({depth:d,after:b.fen()!==board.fen(),only:m?.includes(' ')?'others':m??null,cp:v.mate===null?v.centipawns:null,mate:v.mate,pv:v.pv})
                return v
              }},board,move)
              const a=added[name]??={searches:0,ms:0,moves:0}
              if(queries.length){a.moves++;a.searches+=queries.length;a.ms+=Math.round(performance.now()-t)}
              if(r.label!==base.label||r.evidenceGap!==base.evidenceGap||queries.length||r.label==='Brilliant'){row[name]={...view(r),queries};keep=true}
            }
            if(keep) rows.push(row)
            frozen.engineMove(board,uci);plies++
          }
          return {plies,rows,added,baseMs:Math.round(baseMs),retries:engine.retries,extraRetries:extra?.retries??0}
        }finally{engine.destroy();extra?.destroy()}
      },{moves:game.moves,variants})
      const result=await (budgetMs?Promise.race([run,new Promise((_,no)=>{timer=setTimeout(()=>no(new Error('Game budget exceeded')),budgetMs)})]):run)
      fs.appendFileSync(log,JSON.stringify({id:game.id,...result,ms:Date.now()-start})+'\n');done.add(game.id)
      console.log(new Date().toISOString(),done.size+'/'+games.length,game.id,result.plies,Date.now()-start,'ms')
    }catch(e){
      failed++
      const error=e.message.split('\n')[0]
      fs.appendFileSync(out+'/failures.jsonl',JSON.stringify({id:game.id,at:new Date(),ms:Date.now()-start,error})+'\n')
      console.error('UNRESOLVED',game.id,error)
      if(error==='Game budget exceeded'){run_closed(page);await open()}
    }finally{clearTimeout(timer)}
  }
  await page.close()
}
function run_closed(page){page.close().catch(()=>{})}
await Promise.all(Array.from({length:Math.min(Number(process.env.WORKERS||5),todo.length)},worker))
await browser.close();await server.close()
assert.equal(fingerprint(),identity,'Sources changed during the run.')
if(done.size===games.length) fs.writeFileSync(out+'/complete.json',JSON.stringify({completed:new Date(),identity,browser:browser.version()})+'\n')
console.log('Completed',done.size,'of',games.length,'games. Unresolved this pass:',failed)
process.exitCode=done.size===games.length?0:1
