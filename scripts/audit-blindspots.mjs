import { chromium } from '@playwright/test'

const cases = JSON.parse(process.argv[2] ?? '[]')
const depth = Number(process.argv[3] ?? 15)
const baseUrl = process.env.BENCHMARK_URL ?? 'http://127.0.0.1:5173/'

if (!Array.isArray(cases) || cases.length === 0) {
  console.error('Usage: node scripts/audit-blindspots.mjs "[[id,fen,move], ...]" [depth]')
  process.exit(2)
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()
await page.goto(baseUrl)

try {
  for (const [id, fen, move] of cases) {
    const result = await page.evaluate(async ({ fen, move, depth }) => {
      const audit = await import('/src/lib/blindspotAudit.ts')
      return audit.auditBlindspotCase(fen, move, depth)
    }, { fen, move, depth })
    console.log(`CASE ${id}`)
    console.log(JSON.stringify(result, null, 2))
  }
} finally {
  await page.close().catch(() => {})
  await browser.close()
}
