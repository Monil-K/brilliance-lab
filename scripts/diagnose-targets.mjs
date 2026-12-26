// Post-hoc only. Give the detector the known continuation AFTER blind search is frozen.
import fs from 'node:fs'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { observationIdentity } from './observation-identity.mjs'

const [dir] = process.argv.slice(2)
if (!dir || !fs.existsSync(dir+'/summary.json')) throw new Error('Supply a completed app evaluation directory')
const rows = fs.readFileSync(dir+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
const targets = rows.filter(row => row.task==='path' || row.annotation==='candidate-positive')
const identity = observationIdentity(targets,[12,15,18],import.meta.filename)
const server = await createServer({server:{host:'127.0.0.1',port:4188,strictPort:true,hmr:false}})
const results=[]
let browser
try {
  await server.listen()
  browser = await chromium.launch()
  const page=await browser.newPage()
  await page.route('**/probe',r=>r.fulfill({contentType:'text/html',body:'<title>Target checks</title>'}))
  await page.goto('http://127.0.0.1:4188/probe')
  for(const {id,fen,task,reference,move,result:original} of targets) {
    const result=await page.evaluate(async ({fen,reference,move,probeSetup})=>{
      const {positionAt}=await import('/src/lib/game.ts')
      const {StockfishClient}=await import('/src/lib/stockfish.ts')
      const {checkMove,analyzeMove}=await import('/src/lib/analysis.ts')
      const {loadOpeningBook}=await import('/src/lib/openingBook.ts')
      await loadOpeningBook()
      const board=positionAt({initialFen:fen,moves:[]},0)
      const engine=new StockfishClient()
      try {
        if (reference) {
          board.move(reference[0])
          board.move(reference[1])
          const target=board.moves({verbose:true}).find(m=>m.lan===reference[2])
          const assessment=await analyzeMove(engine,board,target)
          if (!probeSetup || assessment.label !== 'Brilliant') return assessment
          // Counterfactual only. Was a skipped setup safe against the engine?
          // Recreate the root independently so the supplied target does not warm its search.
          const fresh=new StockfishClient()
          try {
            const root=positionAt({initialFen:fen,moves:[]},0)
            const setup=root.moves({verbose:true}).find(m=>m.lan===reference[0])
            const reply=positionAt({initialFen:fen,moves:[setup]},1)
            const setupChecks=[]
            for (const depth of [12,15,18]) {
              const {analysis}=await checkMove(fresh,root,setup,depth)
              const bestDefense=await fresh.analyze(reply,depth)
              setupChecks.push({depth,loss:analysis.loss,mate:analysis.mate,bestMate:analysis.bestMate,
                defense:bestDefense.bestMove,matches:bestDefense.bestMove===reference[1]})
            }
            return {...assessment,setupChecks}
          } finally {fresh.destroy()}
        }
        const candidate=board.moves({verbose:true}).find(m=>m.lan===move)
        const checks=[]
        for (const depth of [12,15,18]) {
          const value=await checkMove(engine,board,candidate,depth)
          checks.push({depth,loss:value.analysis.loss,accepted:value.candidate,reason:value.proof.failure})
        }
        return {checks}
      } finally {engine.destroy()}
    },{fen,reference,move,probeSetup:task==="path" && !original.plan})
    results.push({id,task,result})
    console.log(results.length,id,result.label ?? result.checks.map(c=>c.accepted))
  }
  fs.writeFileSync(dir+'/targets.json',JSON.stringify({identity,results},null,2)+'\n',{flag:'wx'})
} finally {
  await browser?.close()
  await server.close()
}
