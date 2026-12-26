import assert from 'node:assert/strict'
import test from 'node:test'
import { buildEvidenceLedger, commandRunEvidence } from '../../scripts/evidence-ledger.mjs'

test('evidence ledger consolidates canonical proof without overclaiming production accuracy', () => {
  const ledger = buildEvidenceLedger()
  const byId = Object.fromEntries(ledger.evidence.map((entry) => [entry.id, entry]))

  assert.equal(ledger.status, ledger.gates.every(g=>g.pass) ? 'PASS' : 'ATTENTION_NEEDED')
  assert.equal(byId['automated-hardening-gates'].status, 'pass')
  assert.equal(byId['capability-matrix'].status, 'honest-limitations-recorded')
  assert.equal(byId['human-review-pack-1100'].status, 'ready-for-human-review')
  assert.equal(byId['large-negative-stress-10000'].status, 'pass')
  assert.equal(byId['coverage-benchmark-300'].status, 'pass')
  assert.ok(byId['large-negative-stress-10000'].metrics.checks >= 50_000)
  assert.equal(byId['coverage-benchmark-300'].metrics.candidates, 300)
  assert.equal(commandRunEvidence('benchmarks/evidence-runs.jsonl','missing-revision').status, 'attention-needed')
  assert.ok(byId['recorded-command-runs'].metrics.totalRuns >= 1)
  assert.equal(byId['review-sample-100x100'].metrics.negativeFalsePositives, 0)
  assert.equal(byId['sacrifice-challenge-500'].metrics.failed, 0)
  assert.equal(byId['non-sacrifice-contrast-1000'].metrics.failed, 0)
  assert.ok(byId['sacrifice-challenge-500'].metrics.observed >= 500)
  assert.ok(byId['non-sacrifice-contrast-1000'].metrics.observed >= 1000)
  assert.ok(ledger.claimsBlocked.some((claim) => claim.includes('production-ready accuracy')))
  assert.ok(ledger.claimsBlocked.some((claim) => claim.includes('quiet')))
  assert.ok(ledger.claimsBlocked.some((claim) => claim.includes('human-ground-truth recall')))
})

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('only the latest required commands at the matching revision qualify', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'lab-ledger-'))
  const log = path.join(dir,'runs.jsonl')
  t.after(()=>fs.rmSync(dir,{recursive:true}))
  const append = (command,status,head='v2') => fs.appendFileSync(log, JSON.stringify({command,status,name:command,git:{head,dirty:false}})+'\n')
  for (const c of ['npm test','npm run lint','npm run build','npm run test:e2e','npm run test:e2e:maia']) append(c,'pass')
  assert.equal(commandRunEvidence(log,'v2').status,'pass')
  append('npm test','fail')
  append('npm test','pass','v1')
  assert.equal(commandRunEvidence(log,'v2').status,'attention-needed')
})
