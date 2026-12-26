import { test, expect, type Page } from '@playwright/test'

async function load(page: Page, game: string) {
  await page.getByLabel('PGN game').fill(game)
  await page.getByRole('button', {name: 'Load and replay'}).click()
}

test('replacement cancels old analysis and preserves the new timeline', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', {name: 'ON', exact: true}).click()
  // Hold the old worker until the second game is visible.
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/engine/*single.js', async route => { await blocked; await route.continue() })
  await load(page, '1. e4 e5 2. Nf3 Nc6 3. Bb5')
  await page.getByRole('button', {name: 'Analyze game'}).click()
  await load(page, '1. f3 e5 2. g4')
  release()
  await expect(page.getByRole('button', {name: 'Analyze game'})).toBeEnabled({ timeout: 30000 })
  await expect(page.locator('.move-list em')).toHaveText(['Not analyzed','Not analyzed','Not analyzed'])
  await page.getByRole('button', {name: 'Analyze game'}).click()
  await expect(page.locator('.move-list em').last()).toContainText('Blunder', { timeout: 30000 })
})

test('startup failure is recoverable and the worker can be retried', async ({page}) => {
  await page.route('**/engine/*single.js', route => route.abort())
  await page.goto('/')
  await page.getByRole('button', {name: 'ON', exact: true}).click()
  await load(page, '1. e4')
  await page.getByRole('button', {name: 'Analyze game'}).click()
  await expect(page.getByRole('alert')).toContainText('Stockfish', {timeout: 11000})
  await page.unroute('**/engine/*single.js')
  await page.getByRole('button', {name: 'Analyze game'}).click()
  await expect(page.locator('.move-list em')).toContainText('Book', {timeout: 30000})
})

test('discovers the setup, defense and target with Maia disabled and clears them on import', async ({page}) => {
  test.setTimeout(150000)
  await page.goto('/')
  await page.getByLabel('Use Maia for replies').uncheck()
  const requests: string[] = []
  page.on('request',r=>{ if (r.url().includes('/api/maia/')) requests.push(r.url()) })
  await page.getByLabel('FEN position').fill('r5kr/pp1qb1p1/2p4p/3pP2Q/3Pb3/2P1B3/PP4PP/R4RK1 w - - 2 18')
  await page.getByRole('button',{name:'Open position'}).click()
  await expect(page.locator('.path-step strong')).toHaveText(['Qf7+','Kh7','Rf6'], {timeout:120000})
  await expect(page.locator('.board-coach-card')).not.toContainText('%')
  await load(page,'1. e4')
  await expect(page.locator('.path-steps')).toHaveCount(0)
  await expect(page.getByLabel('FEN position')).toHaveValue(/4P3.* b /)
  expect(requests).toEqual([])
})

test('cancel before engine readiness releases the interface', async ({page}) => {
  await page.route('**/engine/*single.js',r=>r.fulfill({contentType:'text/javascript',body:'/* silent worker */'}))
  await page.goto('/')
  await page.getByRole('button',{name:'ON',exact:true}).click()
  await load(page,'1. e4')
  await page.getByRole('button',{name:'Analyze game'}).click()
  await page.getByRole('button',{name:'Cancel analysis'}).click()
  await expect(page.getByRole('button',{name:'Analyze game'})).toBeEnabled({timeout:1500})
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('grades the selected historical move and automatically replays through a blunder', async ({page}) => {
  test.setTimeout(90000)
  await page.goto('/')
  await load(page,'1. f3 e5 2. g4 Qh4#')
  await page.getByRole('button',{name:'Previous move'}).click()
  const summary = page.locator('.active-move-summary')
  await expect(summary).toContainText('Blunder',{timeout:30000})
  await page.getByRole('button',{name:'First move'}).click()
  await page.getByRole('button',{name:'Replay game'}).click()
  await expect(summary).toContainText('1. f3')
  await page.getByRole('button',{name:'Pause replay'}).click()
  await expect(page.getByRole('button',{name:'Play from here'})).toBeVisible()
  await page.getByRole('button',{name:'Play from here'}).click()
  await expect(summary).toContainText('Qh4#',{timeout:50000})
  await expect(page.getByRole('button',{name:'Replay game'})).toBeVisible({timeout:20000})
  await expect(page.locator('.move-list em').filter({hasText:'Not analyzed'})).toHaveCount(0)
})

test('replay cancellation prevents old grades after replacement in manual mode', async ({page}) => {
  await page.goto('/')
  await page.getByRole('button',{name:'ON',exact:true}).click()
  await load(page,'1. e4 e5 2. Nf3')
  await page.getByRole('button',{name:'Replay game'}).click()
  await expect(page.locator('.active-move-summary')).toContainText('Book',{timeout:25000})
  await load(page,'1. f3 e5 2. g4')
  await expect(page.locator('.active-move-summary')).toContainText('2. g4')
  await expect(page.getByRole('button',{name:'Replay game'})).toBeVisible()
  await expect(page.locator('.move-list em')).toHaveText(['Not analyzed','Not analyzed','Not analyzed'])
})
