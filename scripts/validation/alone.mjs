// Grade chosen moves on their own with a new engine each, and compare with a whole-game run.
// node scripts/validation/alone.mjs SAMPLE RUN_DIR KEY REFERENCE.json OUTPUT.json   (KEY: base or current)
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
const [sample,run,key,reference,out]=process.argv.slice(2)
const games=new Map(JSON.parse(fs.readFileSync(sample)).games.map(g=>[g.id,g]))
const played=fs.readFileSync(run+'/games.jsonl','utf8').trim().split('\n').map(JSON.parse), ids=new Set(played.map(g=>g.id))
const expected=new Map(played.flatMap(g=>g.rows.map(r=>[g.id+'/'+r.index,r[key].label])))
for(const r of JSON.parse(fs.readFileSync(reference)).examples) if(ids.has(r.id)&&!expected.has(r.id+'/'+r.index)) expected.set(r.id+'/'+r.index,null)
const queue=[...expected], rows=[], port=Number(process.env.PORT||4230)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch()
const worker=async()=>{
  const page=await browser.newPage()
  await page.route('**/alone',r=>r.fulfill({contentType:'text/html',body:'<title>Alone</title>'}));await page.goto(`http://127.0.0.1:${port}/alone`)
  await page.evaluate(async()=>{await (await import('/src/lib/openingBook.ts')).loadOpeningBook()})
  while(queue.length){
    const [k,label]=queue.shift(), [id,index]=k.split('/')
    const r=await page.evaluate(async moves=>{
      const {ReviewEngine}=await import('/src/reviewEngine.ts'),{analyzeMove,engineMove}=await import('/src/lib/analysis.ts'),{positionAt}=await import('/src/lib/game.ts')
      const uci=moves.pop(), board=positionAt({initialFen:undefined,moves:[]},0);for(const m of moves) engineMove(board,m)
      const engine=new ReviewEngine()
      try{const move=board.moves({verbose:true}).find(m=>m.lan===uci);return {san:move.san,label:(await analyzeMove(engine,board,move)).label}}catch(e){return {error:e.message}}finally{engine.destroy()}
    },games.get(id).moves.slice(0,+index+1))
    // Unlisted reference moves only recorded that they were not Brilliant.
    rows.push({id,index:+index,...r,wholeGame:label,agree:r.error?null:label===null?r.label!=='Brilliant':r.label===label})
  }
  await page.close()
}
await Promise.all(Array.from({length:Number(process.env.WORKERS||6)},worker))
await browser.close();await server.close()
fs.writeFileSync(out,JSON.stringify(rows,null,1)+'\n')
console.log('moves',rows.length,'agree',rows.filter(r=>r.agree).length,'errors',rows.filter(r=>r.error).length)
for(const r of rows.filter(r=>r.agree===false||r.error)) console.log(JSON.stringify(r))
