import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

function parseArgs(args) {
  const separator = args.indexOf('--')
  if (separator === -1) throw new Error('Usage: node scripts/record-evidence-run.mjs --name "Full suite" -- npm run test')
  const metaArgs = args.slice(0, separator)
  const command = args.slice(separator + 1).join(' ')
  let name = null
  let kind = 'validation'
  for (let index = 0; index < metaArgs.length; index += 1) {
    if (metaArgs[index] === '--name') name = metaArgs[++index]
    else if (metaArgs[index] === '--kind') kind = metaArgs[++index]
    else throw new Error(`Unknown argument ${metaArgs[index]}`)
  }
  if (!name) throw new Error('Missing --name')
  if (!command) throw new Error('Missing command after --')
  return { name, kind, command }
}

function gitValue(command) {
  const result = spawnSync(command, { shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  return result.status === 0 ? result.stdout.trim() : null
}

function appendRun(run) {
  fs.mkdirSync('benchmarks', { recursive: true })
  fs.appendFileSync('benchmarks/evidence-runs.jsonl', `${JSON.stringify(run)}\n`)
}

const options = parseArgs(process.argv.slice(2))
const startedAt = new Date().toISOString()
const start = Date.now()
console.log(`Recording evidence run: ${options.name}`)
console.log(`Command: ${options.command}`)
const result = spawnSync(options.command, { shell: true, stdio: 'inherit' })
const finishedAt = new Date().toISOString()
const run = {
  version: 1,
  name: options.name,
  kind: options.kind,
  command: options.command,
  startedAt,
  finishedAt,
  durationMs: Date.now() - start,
  exitCode: result.status,
  status: result.status === 0 ? 'pass' : 'fail',
  git: {
    head: gitValue('git rev-parse HEAD'),
    branch: gitValue('git branch --show-current'),
    dirty: Boolean(gitValue('git status --short -- . ":(exclude)benchmarks/evidence-*" ":(exclude)benchmarks/EVIDENCE_LEDGER.md"')),
  },
}
appendRun(run)
console.log(`Recorded evidence run: ${run.status}`)
process.exit(result.status ?? 1)
