import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {observationIdentity} from './observation-identity.mjs'

const root='benchmarks/runs/player-games/'
const [id,out]=process.argv.slice(2)
const game=JSON.parse(fs.readFileSync(root+'sample.json')).games.find(g=>g.id===id)
if(!game)throw new Error('Unknown game')
fs.mkdirSync(out)
const identity=()=>observationIdentity([game,fs.readFileSync('src/reviewEngine.ts','utf8')],[12,15,18],import.meta.filename)
const fingerprint=identity()
const server=await createServer({server:{host:'127.0.0.1',port:4199,strictPort:true,hmr:false}})
await server.listen()
let browser
try{
  browser=await chromium.launch()
  const page=await browser.newPage()
  page.on('console',msg=>console.log(msg.text()))
  await page.route('**/retry',r=>r.fulfill({contentType:'text/html',body:'<title>Review retry</title>'}))
  await page.goto('http://127.0.0.1:4199/retry')
  const row=await page.evaluate(async ({id,moves})=>{
    const {ReviewEngine}=await import('/src/reviewEngine.ts')
    const {analyzeMove}=await import('/src/lib/analysis.ts')
    const {positionAt}=await import('/src/lib/game.ts')
    await (await import('/src/lib/openingBook.ts')).loadOpeningBook()
    const engine=new ReviewEngine()
    const board=positionAt({moves:[]},0)
    const played=[]
    try {
      for(const uci of moves){
        console.log(played.length+1,uci,engine.retries)
        const move=board.moves({verbose:true}).find(m=>m.lan===uci)
        const r=await analyzeMove(engine,board,move)
        played.push({...r,withheld:r.evidenceGap})
        board.move(uci)
      }
      return {id,index:0,retries:engine.retries,played}
    } finally {engine.destroy()}
  },{id,moves:game.moves})
  if(identity()!==fingerprint)throw new Error('Engine changed')
  fs.writeFileSync(out+'/observations.jsonl',JSON.stringify(row)+'\n')
  fs.writeFileSync(out+'/complete.json',JSON.stringify({total:1,failures:0,fingerprint})+'\n')
} finally {await browser?.close();await server.close()}
