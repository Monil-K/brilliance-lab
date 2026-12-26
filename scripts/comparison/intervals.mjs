// Resample whole games so that repeated alerts in one game stay together.
// The paired differences use the same game draws for both policies.
export function pairedIntervals(games,alerts,investments,context,scores) {
  const rows=new Map(games.map(g=>[g.id,new Float64Array(10)]))
  for(const [key,a] of alerts) {
    const row=rows.get(a.id)
    for(const [i,v] of ['old','revised'].entries()) {
      if(a[v].label!=='Brilliant') continue
      row[i]++
      if(scores.get(key).safe)row[2+i]++
      if(['mate','ahead'].includes(context(a))) row[4+i]++
    }
  }
  for(const a of investments){
    const r=rows.get(a.id)
    const move=alerts.get(a.id+'/'+a.index)
    r[6]++
    if(!a.winning)r[8]++
    const delta=Number(move?.revised.label==='Brilliant')-Number(move?.old.label==='Brilliant')
    r[7]+=delta
    if(!a.winning)r[9]+=delta
  }
  const data=[...rows.values()]
  let state=73019
  const draws=5000
  const measures={engineSupport:[],winningShare:[],investmentCoverage:[],outsideWinningCoverage:[]}
  for(let i=0;i<draws;i++){
    const t=new Float64Array(10)
    for(let j=0;j<data.length;j++){
      state=(Math.imul(1664525,state)+1013904223)>>>0
      const row=data[Math.floor(state/4294967296*data.length)]
      for(let k=0;k<t.length;k++)t[k]+=row[k]
    }
    if(t[0]&&t[1]){
      measures.engineSupport.push(t[3]/t[1]-t[2]/t[0])
      measures.winningShare.push(t[5]/t[1]-t[4]/t[0])
    }
    if(t[6]) measures.investmentCoverage.push(t[7]/t[6])
    if(t[8]) measures.outsideWinningCoverage.push(t[9]/t[8])
  }
  const limits={draws}
  for(const [name,values] of Object.entries(measures)){
    values.sort((a,b)=>a-b)
    limits[name]=[0.025,0.975].map(p=>values.length?+(100*values[Math.floor(values.length*p)]).toFixed(2):null)
  }
  return limits
}
