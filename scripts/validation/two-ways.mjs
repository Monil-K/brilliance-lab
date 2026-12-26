// Grade the last move of a game on its own, then again with a whole-game review, in the finished app.
// node scripts/validation/two-ways.mjs SAMPLE OUTPUT.json id:index ...
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {Chess} from 'chess.js'
const [sample,out,...list]=process.argv.slice(2)
const games=new Map(JSON.parse(fs.readFileSync(sample)).games.map(g=>[g.id,g]))
const port=Number(process.env.PORT||4210)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch(), rows=[]
const worker=async()=>{while(list.length){
  const [id,index]=list.shift().split(':'), b=new Chess();for(const m of games.get(id).moves.slice(0,+index+1)) b.move(m)
  const page=await browser.newPage()
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.getByLabel('Use Maia for replies').uncheck()
  await page.getByLabel('PGN game').fill(b.pgn())
  await page.getByRole('button',{name:'Load and replay'}).click()
  const cell=page.locator('.move-list em').nth(+index), graded=()=>page.waitForFunction(i=>!/Not analyzed/.test(document.querySelectorAll('.move-list em')[i]?.textContent??'Not analyzed'),+index,{timeout:600000})
  await graded();const alone=await cell.textContent()
  await page.getByRole('button',{name:'ON',exact:true}).click()
  // Load it again, because a review keeps grades it already has.
  await page.getByRole('button',{name:'Load and replay'}).click()
  await page.waitForFunction(i=>/Not analyzed/.test(document.querySelectorAll('.move-list em')[i]?.textContent),+index)
  const start=Date.now()
  await page.getByRole('button',{name:'Analyze game'}).click()
  await graded()
  rows.push({id,index:+index,san:b.history().at(-1),alone,wholeGame:await cell.textContent(),reviewSeconds:Math.round((Date.now()-start)/1000)});console.log(JSON.stringify(rows.at(-1)))
  await page.close()
}}
await Promise.all([worker(),worker(),worker(),worker(),worker()])
await browser.close();await server.close();fs.writeFileSync(out,JSON.stringify(rows,null,1)+'\n')
