// Every position reached in the saved real games must still import. node scripts/validation/import-check.mjs SAMPLE...
import fs from 'node:fs'
import {Chess} from 'chess.js'
import {createServer} from 'vite'
const server=await createServer({logLevel:'error',server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
const {validateFen}=await server.ssrLoadModule('/src/lib/game.ts')
let positions=0;const bad=[]
for(const file of process.argv.slice(2)) for(const {id,moves} of JSON.parse(fs.readFileSync(file)).games){
  const board=new Chess()
  for(const m of moves){board.move(m);positions++;const fen=board.fen();try{validateFen(fen)}catch(e){bad.push([id,fen,e.message])}}
}
await server.close()
console.log('positions',positions,'wrongly rejected',bad.length,JSON.stringify(bad.slice(0,5)))
