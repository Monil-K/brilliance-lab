// Development data only. Expected answers stay in Node, outside the browser.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Chess } from 'chess.js'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const read = file => JSON.parse(fs.readFileSync('benchmarks/' + file + '.json'))
const manifest = read('manifest').cases
const games = read('review/chessbrah-100x100-sample').records
const categories = read('coverage-benchmark').categories
const puzzles = read('lichess-puzzle-sample').nonSacrificeContrasts
const seen = new Set()
const cases = []
for (const [category, group] of Object.entries(categories)) {
  for (const c of group.cases.filter(c => !seen.has(c.id)).slice(0,10)) {
    seen.add(c.id)
    cases.push({task:'puzzle',id:c.id,category,fen:c.fen,move:c.move})
  }
}
const pathOffset = Number(process.env.PATH_OFFSET ?? 0)
if (!Number.isSafeInteger(pathOffset) || pathOffset < 0) throw new Error('Invalid path offset')
const eligiblePaths = puzzles.filter(p => p.moves.length >= 6 && !seen.has(p.id))
const pathBatch = eligiblePaths.slice(pathOffset, pathOffset + 30)
if (pathBatch.length !== 30) throw new Error('Insufficient positions for a complete path batch')
for (const p of pathBatch) {
  const board = new Chess(p.fen)
  board.move(p.moves[0])
  cases.push({task:'path',id:p.id,fen:board.fen(),reference:p.moves.slice(1,4)})
}
for (const c of manifest) cases.push({task:'discovery',id:c.id,fen:c.fen,expected:c.expectedMove,scope:c.expectedOutcome})
for (const g of games) cases.push({task:'annotation',id:g.id,fen:g.fen,move:g.move,annotation:g.verdict})

const selected = cases.filter(c => !process.env.TASK || process.env.TASK.split(',').includes(c.task))
if (!selected.length) throw new Error('No evaluation cases selected')
const port = Number(process.env.PILOT_PORT ?? 4186)
const out = process.argv[2] || 'benchmarks/runs/' + Date.now()
fs.mkdirSync(out, {recursive:true})
const files = ['scripts/measure-app.mjs','package-lock.json','public/engine/stockfish-18-lite-single.wasm',
  'public/engine/stockfish-18-lite-single.js','public/data/lichess-openings.tsv','services/maia/app.py',
  ...fs.readdirSync('src/lib').filter(f=>f.endsWith('.ts') && !f.endsWith('.test.ts')).sort().map(f=>'src/lib/'+f)]
const fingerprint = () => createHash('sha256').update(JSON.stringify(selected))
  .update(files.map(f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')).join('')).digest('hex')
const settings = {elo:1500,creativity:50,useMaia:process.env.ENGINE_ONLY !== '1'}
const metadata = {head:execFileSync('git',['rev-parse','HEAD']).toString().trim(), fingerprint:fingerprint(),
  settings, pathOffset, node:process.version, platform:process.platform, arch:process.arch, count:selected.length,
  engine:'Stockfish 18 lite single', model:settings.useMaia?'Maia-2 rapid':'disabled',
  version:1, started:new Date(), note:'Development diagnostics. Puzzle solutions and annotations are not independent brilliance labels.'}
const save = (name,data) => fs.writeFileSync(out+'/'+name,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
save('run.json',metadata)
const server = await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false}})
await server.listen()
const rows = []
let browser, cursor=0
try {
  browser = await chromium.launch()
  const worker = async () => {
    const page = await browser.newPage()
    await page.route('**/diagnostic',r=>r.fulfill({contentType:'text/html',body:'<title>Analysis</title>'}))
    await page.goto(`http://127.0.0.1:${port}/diagnostic`)
    await page.evaluate(async () => {
      const {loadOpeningBook} = await import('/src/lib/openingBook.ts')
      await loadOpeningBook()
    })
    while (cursor < selected.length) {
      const entry = selected[cursor++]
      const start = Date.now()
      let result
      try {
        result = await page.evaluate(async ({fen,move,settings})=>{
          const {StockfishClient} = await import('/src/lib/stockfish.ts')
          const {positionAt} = await import('/src/lib/game.ts')
          const {analyzeMove} = await import('/src/lib/analysis.ts')
          const {searchPosition} = await import('/src/lib/coach.ts')
          const engine = new StockfishClient()
          try {
            const board = positionAt({initialFen:fen,moves:[],headers:{}},0)
            if (!move) return await searchPosition(engine,board,settings)
            const candidate = board.moves({verbose:true}).find(m=>m.lan===move)
            if (!candidate) throw new Error('Illegal move')
            return await analyzeMove(engine,board,candidate)
          } finally {engine.destroy()}
        },{fen:entry.fen,move:entry.move,settings})
      } catch (error) { result={error:error.message} }
      const row = {...entry,result,ms:Date.now()-start}
      rows.push(row)
      fs.appendFileSync(out+'/observations.jsonl',JSON.stringify(row)+'\n')
      console.log(rows.length,entry.task,entry.id,result.error || result.label || result.plan?.kind || 'none',row.ms)
    }
    await page.close()
  }
  await Promise.all(Array.from({length:2},worker))
  if (fingerprint() !== metadata.fingerprint) throw new Error('Source changed during evaluation')
  const summary = {browser:browser.version(), failures:rows.filter(r=>r.result.error).length}
  for (const task of new Set(selected.map(c=>c.task))) {
    const all = rows.filter(r=>r.task===task)
    const ok = all.filter(r=>!r.result.error)
    const labels = ok.filter(r=>r.result.label==='Brilliant')
    const immediate = ok.filter(r=>r.result.plan?.kind==='immediate')
    const paths = ok.filter(r=>r.result.plan?.kind==='setup')
    summary[task] = {total:all.length,completed:ok.length,unstable:ok.filter(r=>r.result.unstable||r.result.confirmation==='unstable').length,
      degraded:ok.filter(r=>r.result.degraded).length, candidates:labels.length, immediate:immediate.length, paths:paths.length}
    if (task==='path') {
      summary.path.setupMatch = paths.filter(r=>r.result.plan.move===r.reference[0]).length
      summary.path.lineMatch = paths.filter(r=>r.result.plan.move===r.reference[0] && r.result.plan.responses.some(v=>
        v.move===r.reference[1]&&v.verifiedBrilliant&&v.continuation===r.reference[2])).length
    }
    if(task==='annotation') for(const type of ['candidate-positive','candidate-negative']) {
      summary.annotation[type]={total:ok.filter(r=>r.annotation===type).length,detected:labels.filter(r=>r.annotation===type).length}
    }
    if(task==='discovery') {
      summary.discovery.correctImmediate=immediate.filter(r=>r.expected===r.result.plan.move).length
      summary.discovery.ordinaryAlerts=ok.filter(r=>r.scope==='no-brilliance'&&r.result.plan).length
    }
  }
  save('summary.json',summary)
  console.log(summary)
  if(summary.failures) process.exitCode=1
} finally {
  await browser?.close()
  await server.close()
}
