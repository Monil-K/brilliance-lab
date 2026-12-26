import test from 'node:test'
import assert from 'node:assert/strict'
import { resumeObservations } from '../../scripts/observation-identity.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('rejects stale or duplicated observations on resume', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'lab-resume-'))
  t.after(()=>fs.rmSync(dir,{recursive:true}))
  const file=path.join(dir,'run.json')
  const row={id:'a',depths:[{depth:15}]}
  const fresh={identity:'abc',depths:[15]}
  fs.writeFileSync(file,JSON.stringify({...fresh,observations:[row]}))
  assert.equal(resumeObservations(file,fresh,[row]).observations.length,1)
  assert.throws(()=>resumeObservations(file,{...fresh,identity:'def'},[row]),/identity/)
  fs.writeFileSync(file,JSON.stringify({...fresh,observations:[row,row]}))
  assert.throws(()=>resumeObservations(file,fresh,[row]),/Duplicate/)
})
