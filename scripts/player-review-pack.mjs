// Diagnostic only. All alerts and one independently sampled unflagged ply per game.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {Chess} from 'chess.js'
import assert from 'node:assert/strict'
const root='benchmarks/runs/player-games/'
const readJson=file=>JSON.parse(fs.readFileSync(root+file))
const source=readJson('sample.json')
const hash=s=>createHash('sha256').update(s).digest('hex')
const dirs=['played','recovered']
const revision=hash(dirs.map(d=>fs.readFileSync(root+d+'/observations.jsonl','utf8')).join(''))
const rows=dirs.flatMap(d=>fs.readFileSync(root+d+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse))
assert.equal(rows.length,100)
assert.equal(new Set(rows.map(r=>r.id)).size,100)
const pack={positives:[],negatives:[]},predictions=[]
for(const {id,played} of rows){
  const game=source.games.find(g=>g.id===id)
  assert.equal(played.length,game.moves.length)
  const controls=played.map((m,i)=>m.label!=='Brilliant'?i:-1).filter(i=>i!==-1)
  const pick=controls[parseInt(hash('review-1/'+id).slice(0,8),16)%controls.length]
  const board=new Chess()
  for(const [i,move] of game.moves.entries()){
    const fen=board.fen()
    const {san}=board.move(move)
    const predictedBrilliant=played[i].label==='Brilliant'
    if(!predictedBrilliant && i!==pick)continue
    const recordId=id+'-'+(i+1)
    pack[predictedBrilliant?'positives':'negatives'].push({id:recordId,fen,move,san,status:'unreviewed',
      source:{gameUrl:'https://lichess.org/'+id+'#'+(i+1),inclusionProbability:predictedBrilliant?1:1/controls.length},
      category:'played-move'})
    predictions.push({recordId,fen,move,predictedBrilliant})
  }
}
process.env.RESEARCH_BASELINE_COMMIT=readJson('played/run.json').revision
const {exportBlindedReviewPacket}=await import('./export-review-pack.mjs')
const output=root+'review-packet'
fs.mkdirSync(output)
fs.writeFileSync(output+'/pack.private.json',JSON.stringify(pack)+'\n')
fs.writeFileSync(output+'/predictions.private.json',JSON.stringify({revision,task:'classification',predictions})+'\n')
const session=exportBlindedReviewPacket(output+'/pack.private.json',output)
console.log(session.cases,'review positions')
fs.writeFileSync(output+'/README.md',`# Played moves for independent review

Use cases.csv and your own blank reviewer form. Inspect the FEN before revealing the suggested move. Evaluate the idea, its strongest defense, the likely alternative and any material investment. Verify the line at depth 18 or deeper. Use brilliant-now for a qualified creative move, not-brilliant for ordinary or unsound play, and reject for unresolved cases. Record the main motif and line. Review independently before comparing judgments.

The coordinator keeps all private JSON files separate. These cases are development data. Leave the leakage exclusion unchecked for release purposes. The sample mixes all alerts with one sampled non-alert per game. Unweighted recall on this packet cannot represent all games.
`)
