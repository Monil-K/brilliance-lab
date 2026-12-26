import init from 'stockfish'
const engine=await init('single')
const deadlineMs=Number(process.env.JUDGE_TIMEOUT_MS??180000)
export const depth=19
export function search(moves,only,requested=depth){
  return new Promise((resolve,reject)=>{
    let score
    const timeout=setTimeout(()=>reject(new Error('Judge timeout')),deadlineMs)
    engine.listener=line=>{
      const match=line.match(/^info depth (\d+) .* score (cp|mate) (-?\d+) .* pv (.+)$/)
      if(match && process.env.JUDGE_TRACE==='1') console.log(moves.length,only??'-',line.slice(0,120))
      if(match) score={depth:Number(match[1]),unit:match[2],value:Number(match[3]),pv:match[4].trim().split(' ')}
      if(!line.startsWith('bestmove '))return
      clearTimeout(timeout)
      const best=line.split(' ')[1]
      if(!score || score.depth<requested || score.pv[0]!==best || (only && only!==best)) reject(new Error('Insufficient judge search'))
      else resolve(score)
    }
    engine.sendCommand('ucinewgame')
    engine.sendCommand('position startpos moves '+moves.join(' '))
    engine.sendCommand('go depth '+requested+(only?' searchmoves '+only:''))
  })
}
export async function evaluate(history,move,budget,requested=depth){
  const best=await search(history,undefined,requested)
  const played=best.pv[0]===move?best:await search(history,move,requested)
  const loss=best.unit==='cp' && played.unit==='cp'?Math.max(0,best.value-played.value):null
  const safe=loss!==null?loss<=budget:played.unit==='mate' && played.value>0
  return {best,played,loss,budget,safe}
}
