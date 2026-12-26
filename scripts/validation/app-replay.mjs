// Load real games in the finished app, grade them there, and read the labels on screen.
// node scripts/validation/app-replay.mjs OUTPUT_DIR
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from '@playwright/test'
import {Chess} from 'chess.js'
const out=process.argv[2];fs.mkdirSync(out,{recursive:true})
const games=new Map(JSON.parse(fs.readFileSync('benchmarks/runs/thousand/sample.json')).games.map(g=>[g.id,g]))
const cases=[['UV0325pL',45,'found before and after'],['BlKSRxxG',50,'withheld before and after'],['eFdYjlig',42,'recovered'],['kW9r55NR',39,'recovered']]
const port=Number(process.env.PORT||4204)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch()
const rows=await Promise.all(cases.map(async([id,index,expected])=>{
  const b=new Chess();for(const m of games.get(id).moves.slice(0,index+3)) b.move(m)
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:2}), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.getByRole('button',{name:'ON',exact:true}).click()
  await page.getByLabel('PGN game').fill(b.pgn())
  await page.getByRole('button',{name:'Load and replay'}).click()
  await page.getByRole('button',{name:'Analyze game'}).click()
  const cell=page.locator('.move-list em').nth(index)
  await page.waitForFunction(i=>!/Not analyzed/.test(document.querySelectorAll('.move-list em')[i]?.textContent??'Not analyzed'),index,{timeout:600000})
  const label=await cell.textContent()
  await cell.click()
  await page.getByRole('button',{name:'Try a variation'}).click()
  const practice=await page.getByRole('button',{name:'Return to game'}).isVisible()
  await page.getByRole('button',{name:'Return to game'}).click()
  const after=await cell.textContent()
  await page.screenshot({path:`${out}/${id}.png`})
  await page.close()
  return {id,index,san:b.history()[index],expected,label,practice,afterVariation:after,errors}
}))
await browser.close();await server.close()
fs.writeFileSync(out+'/labels.json',JSON.stringify(rows,null,1)+'\n')
for(const r of rows) console.log(JSON.stringify(r))
