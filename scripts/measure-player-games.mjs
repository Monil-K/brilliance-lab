import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {observationIdentity} from './observation-identity.mjs'
import {execFileSync} from 'node:child_process'

const [mode,out] = process.argv.slice(2)
if (!['sample','full','tactics'].includes(mode) || !out) throw new Error('Usage: node scripts/measure-player-games.mjs sample|full|tactics NEW_DIRECTORY')
const {games} = JSON.parse(fs.readFileSync('benchmarks/runs/player-games/sample.json'))
const roots = []
for (const g of games) {
  // Enriched cohort uses only the opponent's previous error, never the upcoming moves.
  const index = mode !== 'tactics' ? g.index : g.moves.findIndex((_,i)=>{
    if (i<12 || i===g.index || i+2>=g.moves.length) return false
    const [a,b]=g.evaluation.slice(i-2,i).map(v=>v==null?NaN:Number(v))
    return Math.abs(a)<=2 && (b-a)*(i%2?-1:1)>=2
  })
  if(index>=0 && (!process.env.GAME_IDS || process.env.GAME_IDS.split(',').includes(g.id))) roots.push({...g,index})
}
if(!roots.length) throw new Error('No games selected')
const workers=Number(process.env.WORKERS||4)
const port=Number(process.env.PILOT_PORT||4192)
const settings={useMaia:process.env.ENGINE_ONLY!=='1', creativity:50}
const identity=()=>observationIdentity({mode,settings,roots},[12,15,18],import.meta.filename)
const fingerprint=identity()
fs.mkdirSync(out)
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false}})
await server.listen()
let cursor=0, failures=0, browser
try {
  browser=await chromium.launch()
  fs.writeFileSync(out+'/run.json',JSON.stringify({mode,settings,fingerprint,count:roots.length,workers,started:new Date(),
    revision:execFileSync('git',['rev-parse','HEAD']).toString().trim(),browser:browser.version(),node:process.version,
    engine:'Stockfish 18 lite single',dirty:!!execFileSync('git',['status','--short']).length},null,2)+'\n')
  const worker=async()=>{
    const page=await browser.newPage()
    await page.route('**/pilot',r=>r.fulfill({contentType:'text/html',body:'<title>Game checks</title>'}))
    await page.goto('http://127.0.0.1:'+port+'/pilot')
    await page.evaluate(async()=>{await (await import('/src/lib/openingBook.ts')).loadOpeningBook()})
    while(cursor<roots.length){
      const g=roots[cursor++], start=Date.now()
      const row={id:g.id,index:mode==='full'?0:g.index}
      try {
        // Blind search receives only prior moves. The historical move goes to a separate engine later.
        const history=g.moves.slice(0,g.index)
        if(mode!=='full') row.search=await page.evaluate(async({history,settings})=>{
          const {StockfishClient}=await import('/src/lib/stockfish.ts')
          const {searchPosition}=await import('/src/lib/coach.ts')
          const {positionAt}=await import('/src/lib/game.ts')
          const board=positionAt({moves:[]},0)
          for(const move of history) board.move(move)
          const engine=new StockfishClient()
          try {return await searchPosition(engine,board,settings)} finally {engine.destroy()}
        },{history,settings:{...settings,elo:Math.min(2800,Math.max(800,g.index%2?g.white:g.black))}})
        row.played=await page.evaluate(async({prior,moves})=>{
          const {StockfishClient}=await import('/src/lib/stockfish.ts')
          const {analyzeMove}=await import('/src/lib/analysis.ts')
          const {positionAt}=await import('/src/lib/game.ts')
          const board=positionAt({moves:[]},0)
          for(const move of prior) board.move(move)
          const engine=new StockfishClient()
          const result=[]
          try {
            for(const uci of moves){
              const move=board.moves({verbose:true}).find(m=>m.lan===uci)
              if (!move) throw new Error('Illegal recorded move '+uci)
              const r=await analyzeMove(engine,board,move)
              result.push({label:r.label,loss:r.loss,depth:r.depth,confirmation:r.confirmation,...(r.evidenceGap?{withheld:r.evidenceGap}:{}),
                ...(r.label==='Brilliant'?{line:r.line,acceptance:r.acceptance,reasons:r.reasons,checks:r.checks}:{})})
              board.move(uci)
            }
            return result
          }finally {engine.destroy()}
        },mode==='full'?{prior:[],moves:g.moves}:{prior:history,moves:[g.moves[g.index]]})
      }catch(e){row.error=e.message; failures++}
      row.ms=Date.now()-start
      fs.appendFileSync(out+'/observations.jsonl',JSON.stringify(row)+'\n')
      console.log(g.id,row.ms,row.error||row.search?.plan?.kind||'-',row.played?.length)
    }
    await page.close()
  }
  await Promise.all(Array.from({length:workers},worker))
  if(identity()!==fingerprint) throw new Error('Code changed during run')
  fs.writeFileSync(out+'/complete.json',JSON.stringify({total:roots.length,failures})+'\n')
  if(failures) process.exitCode=1
}finally{await browser?.close();await server.close()}
