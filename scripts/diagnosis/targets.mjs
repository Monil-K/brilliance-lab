// Why does the detector accept or refuse a displayed path target? Runs both
// detectors on the position after the setup and reply.
// node scripts/diagnosis/targets.mjs SAMPLE CASES.json OUTPUT.json   cases: {id,index,line:[setup,reply,target]}
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
const [sample,casesFile,out]=process.argv.slice(2)
const games=new Map(JSON.parse(fs.readFileSync(sample)).games.map(g=>[g.id,g]))
const cases=JSON.parse(fs.readFileSync(casesFile)).map(c=>({...c,history:games.get(c.id).moves.slice(0,c.index)}))
const port=Number(process.env.PORT||4203)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch()
const rows=await Promise.all(cases.map(async c=>{
  const page=await browser.newPage()
  await page.route('**/targets',r=>r.fulfill({contentType:'text/html',body:'<title>Targets</title>'}));await page.goto(`http://127.0.0.1:${port}/targets`)
  const result=await page.evaluate(async({history,line})=>{
    const out={}
    for(const [name,dir] of [['handoff','/scripts/comparison/frozen'],['current','/src/lib']]){
      const {StockfishClient}=await import(dir+'/stockfish.ts'),{analyzeMove}=await import(dir+'/analysis.ts'),{positionAt}=await import(dir+'/game.ts'),{loadOpeningBook}=await import(dir+'/openingBook.ts')
      await loadOpeningBook()
      const board=positionAt({moves:[]},0);for(const m of [...history,...line.slice(0,2)]) board.move(m)
      const move=board.moves({verbose:true}).find(m=>m.lan===line[2]),engine=new StockfishClient()
      const others=board.moves({verbose:true}).map(m=>m.lan).filter(m=>m!==move.lan)
      try{const r=await analyzeMove(engine,board,move);const alt=await engine.analyze(board,18,others.join(' '))
        out[name]={fen:board.fen(),san:move.san,label:r.label,gap:r.evidenceGap,played:r.playedScore,mate:r.mate,cost:r.confirmedCost,line:r.line?.slice(0,8),bestOther:{move:alt.bestMove,cp:alt.centipawns,mate:alt.mate,pv:alt.pv.slice(0,6)}}
      }finally{engine.destroy()}
    }
    return out
  },c)
  await page.close();return {id:c.id,index:c.index,shown:c.line,...result}
}))
await browser.close();await server.close()
fs.writeFileSync(out,JSON.stringify(rows,null,1)+'\n')
for(const r of rows) for(const n of ['handoff','current']) console.log(r.id,n,r[n].san,r[n].label,r[n].gap,r[n].played,'other',r[n].bestOther.move,r[n].bestOther.cp,r[n].bestOther.mate,r[n].bestOther.pv.join(' '))
