// Review whole games in the real app with its normal deadlines and record moves it could not finish.
// node scripts/validation/slow-games.mjs SAMPLE OUTPUT.json GAME_ID...
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {Chess} from 'chess.js'
const [sample,out,...ids]=process.argv.slice(2), port=Number(process.env.PORT||4260)
const games=JSON.parse(fs.readFileSync(sample)).games.filter(g=>ids.includes(g.id))
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch()
const rows=await Promise.all(games.map(async({id,moves})=>{
  const board=new Chess();moves.forEach(m=>board.move(m))
  const page=await browser.newPage();await page.goto(`http://127.0.0.1:${port}/`)
  await page.getByRole('button',{name:'ON',exact:true}).click()
  await page.getByLabel('PGN game').fill(board.pgn())
  await page.getByRole('button',{name:'Load and replay'}).click()
  const start=Date.now()
  await page.getByRole('button',{name:'Analyze game'}).click()
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent?.includes('Analyze game')&&!b.disabled)&&(document.querySelector('[role=alert]')||![...document.querySelectorAll('.move-list em')].some(e=>e.textContent==='Not analyzed')),null,{timeout:900000,polling:1000})
  const labels=await page.locator('.move-list em').allTextContents(), alert=await page.getByRole('alert').allTextContents()
  return {id,plies:moves.length,seconds:Math.round((Date.now()-start)/1000),unfinished:labels.flatMap((l,i)=>l==='Not finished'?[i]:[]),ungraded:labels.filter(l=>l==='Not analyzed').length,alert,labels}
}))
await browser.close();await server.close()
fs.writeFileSync(out,JSON.stringify(rows,null,1)+'\n')
for(const r of rows) console.log(JSON.stringify({...r,labels:undefined}))
