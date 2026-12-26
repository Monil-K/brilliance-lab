// Full-network depth-19 audit of every recommendation in a paths run.
// node scripts/validation/audit-paths.mjs PATHS_DIR
import fs from 'node:fs'
import {Chess} from 'chess.js'
import {evaluate,search,depth} from '../full-engine-judge.mjs'
const [dir]=process.argv.slice(2)
const run=JSON.parse(fs.readFileSync(dir+'/run.json'))
const games=new Map(JSON.parse(fs.readFileSync(run.sample)).games.map(g=>[g.id,g]))
const rows=fs.readFileSync(dir+'/observations.jsonl','utf8').trim().split('\n').map(JSON.parse)
const checked=[]
for(const row of rows) for(const mode of run.modes){
  const plan=row[mode].plan
  if(!plan) continue
  const same=checked.find(c=>c.id===row.id&&JSON.stringify([c.kind,c.move,c.shown])===JSON.stringify([plan.kind,plan.move,plan.responses.filter(r=>r.verifiedBrilliant).map(r=>[r.move,r.continuation])]))
  if(same){same.modes.push(mode);continue}
  const history=games.get(row.id).moves.slice(0,row.index), board=new Chess()
  for(const m of history) board.move(m)
  const entry={id:row.id,index:row.index,modes:[mode],kind:plan.kind,move:plan.move,san:board.move(plan.move).san,
    shown:plan.responses.filter(r=>r.verifiedBrilliant).map(r=>[r.move,r.continuation]),root:await evaluate(history,plan.move,20)}
  const after=[...history,plan.move]
  if(!board.isGameOver()&&entry.shown.length){
    entry.bestDefense=await search(after)
    entry.lines=[]
    for(const [reply,target] of entry.shown){
      const b=new Chess(board.fen())
      const replySan=b.move(reply).san, targetSan=b.move(target).san
      const source=plan.responses.find(r=>r.move===reply)
      entry.lines.push({reply:replySan,source:source.source,probability:source.probability,target:targetSan,
        replyIsBestDefense:entry.bestDefense.pv[0]===reply,replyScoreForMover:null,check:await evaluate([...after,reply],target,25)})
    }
    // What the setup is worth against each other legal defense that a strong player might choose.
    const forced=await Promise.resolve([...new Set([entry.bestDefense.pv[0],...plan.responses.map(r=>r.move)])])
    entry.defenses=[]
    for(const reply of forced){const s=await search(after,reply);entry.defenses.push({reply:new Chess(board.fen()).move(reply).san,forMover:s.unit==='mate'?'#'+-s.value:-s.value})}
  }
  entry.result=!entry.root.safe?'over budget':plan.kind==='immediate'?'immediate':entry.lines.some(l=>l.replyIsBestDefense&&l.check.safe)?'survives best defense':entry.lines.some(l=>l.check.safe)?'conditional':'target not supported'
  entry.playerChoseIt=games.get(row.id).moves[row.index]===plan.move
  if(entry.playerChoseIt) entry.actualNext=games.get(row.id).moves.slice(row.index+1,row.index+3)
  checked.push(entry)
  console.log(row.id,row.index,entry.modes.join(),plan.kind,entry.san,'loss',entry.root.loss,entry.result,(entry.lines??[]).map(l=>l.reply+' '+l.target).join(' / '))
}
fs.writeFileSync(dir+'/audit.json',JSON.stringify({engine:'Stockfish 18 full single',depth,checked},null,1)+'\n')
