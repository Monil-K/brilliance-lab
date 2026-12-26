import { expect, test } from '@playwright/test'

async function dragBoardMove(page: import('@playwright/test').Page, from: string, to: string, orientation: 'white' | 'black') {
  const board = page.locator('.board-frame').first()
  const box = await board.boundingBox()
  if (!box) throw new Error('Board was not visible')
  const center = (square: string) => {
    const file = square.charCodeAt(0) - 97
    const rankFromTop = 8 - Number(square[1])
    const column = orientation === 'white' ? file : 7 - file
    const row = orientation === 'white' ? rankFromTop : 7 - rankFromTop
    return { x: box.x + (column + .5) * box.width / 8, y: box.y + (row + .5) * box.height / 8 }
  }
  const source = center(from)
  const target = center(to)
  await page.mouse.move(source.x, source.y)
  await page.mouse.down()
  await page.mouse.move(target.x, target.y, { steps: 8 })
  await page.mouse.up()
}

test('imports and replays a PGN through the visible board workflow', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Brilliance Lab' })).toBeVisible()
  await page.getByLabel('PGN game').fill('[White "Ada"]\n[Black "Turing"]\n\n1. e4 e5 2. Nf3 Nc6')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await expect(page.getByText('Ada vs Turing')).toBeVisible()
  await expect(page.getByText('4 / 4 plies')).toBeVisible()
  await page.getByRole('button', { name: 'First move' }).click()
  await expect(page.getByText('Starting position')).toBeVisible()
  await page.getByRole('button', { name: 'Next move' }).click()
  await expect(page.getByText('1. e4', { exact: true })).toBeVisible()
})

test('validates bad FEN and successfully opens a valid position', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('FEN position').fill('not a chess position')
  await page.getByRole('button', { name: 'Open position' }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid FEN')
  await page.getByLabel('FEN position').fill('7k/8/8/8/8/8/8/K7 w - - 0 1')
  await page.getByRole('button', { name: 'Open position' }).click()
  await expect(page.getByText('Custom position')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('runs the actual browser Stockfish worker and labels a played move', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('PGN game').fill('1. e4')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await page.getByRole('button', { name: 'Analyze game' }).click()
  await expect(page.getByText(/Objective move classification/)).toBeVisible({ timeout: 35_000 })
  await expect(page.locator('.move-list em')).not.toHaveText('Not analyzed', { timeout: 35_000 })
  await expect(page.locator('.analysis-feedback p')).toContainText(/brilliance/)
})

test('labels recognized opening theory as Book instead of brilliance', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  await page.getByLabel('PGN game').fill('1. e4 e5 2. Nf3 Nc6 3. Bb5')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await page.getByRole('button', { name: 'Analyze game' }).click()
  await expect(page.locator('.move-list em')).toHaveCount(5)
  await expect(page.locator('.move-list em')).toHaveText(['▣Book', '▣Book', '▣Book', '▣Book', '▣Book'], { timeout: 120_000 })
  await page.locator('.move-list button').last().click()
  await expect(page.locator('.analysis-feedback')).toContainText('Book move')
  await expect(page.locator('.analysis-feedback')).toContainText('Ruy Lopez')
})

test('labels a realistic mate-enabling move as a blunder', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('PGN game').fill('1. f3 e5 2. g4')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await page.getByRole('button', { name: 'Analyze game' }).click()
  await expect(page.locator('.move-list em').last()).toContainText('Blunder', { timeout: 60_000 })
  await page.locator('.move-list button').last().click()
  await expect(page.locator('.active-label')).toHaveText('??')
  await expect(page.locator('.analysis-feedback')).toContainText('Blunder move')
  await expect(page.locator('.analysis-feedback')).toContainText('Best move:')
  await expect(page.locator('.arrow-legend')).toContainText('engine-best comparison')
  await expect(page.locator('.board-frame svg')).not.toHaveCount(0)
})

test('keeps analysis feedback usable on a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const initialLayout = await page.evaluate(() => ({
    viewport: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    boardTop: document.querySelector('.board-column')?.getBoundingClientRect().top ?? 0,
    importTop: document.querySelector('.import-panel')?.getBoundingClientRect().top ?? 0,
  }))
  expect(initialLayout.documentWidth).toBeLessThanOrEqual(initialLayout.viewport)
  expect(initialLayout.boardTop).toBeLessThan(initialLayout.importTop)

  await page.getByLabel('PGN game').fill('1. f3 e5 2. g4')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await page.getByRole('button', { name: 'Analyze game' }).click()
  await page.locator('.move-list button').last().click()
  await expect(page.locator('.analysis-feedback')).toContainText('Blunder move', { timeout: 60_000 })
  await expect(page.locator('.arrow-legend')).toBeVisible()
  const controls = await page.locator('.transport button').evaluateAll((buttons) => buttons.map((button) => {
    const box = button.getBoundingClientRect()
    return { width: box.width, height: box.height }
  }))
  expect(controls.every((control) => control.width >= 38 && control.height >= 38)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('avoids overflow at minimum portrait and mobile landscape boundaries', async ({ page }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/')
    const layout = await page.evaluate(() => {
      const board = document.querySelector('.board-column')?.getBoundingClientRect()
      const importPanel = document.querySelector('.import-panel')?.getBoundingClientRect()
      const controls = [...document.querySelectorAll('.transport button')].map((button) => {
        const box = button.getBoundingClientRect()
        return { width: box.width, height: box.height }
      })
      return {
        viewportWidth: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        boardTop: board?.top ?? 0,
        importTop: importPanel?.top ?? 0,
        controls,
      }
    })
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth)
    expect(layout.controls.every((control) => control.width >= 38 && control.height >= 38)).toBe(true)
    if (viewport.width === 320) expect(layout.boardTop).toBeLessThan(layout.importTop)
  }
})

test('falls back to objective engine analysis when Maia is unavailable', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Predict human moves' })).toHaveCount(0)
  await expect(page.locator('.board-coach-card')).toContainText('NO VERIFIED BRILLIANCE OPPORTUNITY FOUND', { timeout: 60_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.path-legend')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'ON', exact: true })).toBeEnabled()
})

test('finds the Evergreen Rxe7 sacrifice as a brilliant move now', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/')
  await page.getByLabel('FEN position').fill('1r2k1r1/pbppnp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3RR1K1 w - - 0 20')
  await page.getByRole('button', { name: 'Open position' }).click()
  await page.getByLabel('Creativity').fill('100')
  await expect(page.getByRole('button', { name: 'Predict human moves' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find brilliance path' })).toHaveCount(0)
  await expect(page.locator('.board-coach-card')).toContainText('BRILLIANCE CANDIDATE', { timeout: 180_000 })
  await expect(page.locator('.board-coach-card')).toContainText('Rxe7+')
  await expect(page.locator('.board-coach-card')).toContainText('Confirmed at depths 15 and 18')
  await expect(page.locator('.board-frame [stroke="#60e7ff"], .board-frame [fill="#60e7ff"]')).not.toHaveCount(0)
})

test('keeps coaching with Stockfish and explains degraded mode when Maia is unavailable', async ({ page }) => {
  test.setTimeout(180_000)
  await page.route('**/api/maia/predict', async (route) => {
    await route.fulfill({
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Retry-After': '0.01' },
      body: JSON.stringify({ detail: 'Maia human-response modeling is temporarily unavailable.' }),
    })
  })
  await page.goto('/')
  await expect(page.locator('.maia-degraded')).toContainText('continuing with Stockfish and forcing-reply verification', { timeout: 180_000 })
  await expect(page.locator('.board-coach-card')).toContainText('NO VERIFIED BRILLIANCE OPPORTUNITY FOUND', { timeout: 180_000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.path-legend')).toHaveCount(0)
})

test('@maia uses hidden human modeling without inventing a brilliance path', async ({ page }) => {
  test.setTimeout(180_000)
  const maiaRequests: string[] = []
  page.on('response', (request) => {
    if (request.ok() && request.url().includes('/api/maia/predict')) maiaRequests.push(request.url())
  })
  await page.goto('/')
  await page.getByLabel('Opponent level').fill('1500')
  await page.getByLabel('Creativity').fill('80')
  await expect(page.getByRole('button', { name: 'Predict human moves' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find brilliance path' })).toHaveCount(0)
  await expect(page.locator('.board-coach-card')).toContainText('NO VERIFIED BRILLIANCE OPPORTUNITY FOUND', { timeout: 180_000 })
  await expect(page.locator('.board-coach-card')).toContainText('No cyan brilliance arrow is shown')
  await expect(page.getByLabel('Brilliance route')).toHaveCount(0)
  await expect(page.locator('.path-legend')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(maiaRequests.length).toBeGreaterThan(0)
  await expect(page.getByText(/probability/i)).toHaveCount(0)
})

test('@maia ordinary-position benchmark produces no false brilliance paths', async ({ page }) => {
  test.setTimeout(360_000)
  const ordinaryPositions = [
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    '8/8/8/8/8/4k3/4P3/4K3 w - - 0 1',
    '8/8/8/8/8/4k3/8/4K3 w - - 0 1',
    '8/8/8/8/8/4k3/4P3/R3K3 w Q - 0 1',
    '8/8/8/8/8/4k3/4P3/Q3K3 w - - 0 1',
    'r1bq1rk1/ppp2ppp/2np1n2/4p3/4P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
    'r1bq1rk1/pp2bppp/2nppn2/2p5/2P1P3/2NP1N2/PP2BPPP/R1BQ1RK1 w - - 0 8',
  ]

  await page.goto('/')
  for (const fen of ordinaryPositions) {
    console.log(`JCODE_CHECKPOINT ${JSON.stringify({ message: `Testing ordinary benchmark ${fen}` })}`)
    await page.getByLabel('FEN position').fill(fen)
    await page.getByRole('button', { name: 'Open position' }).click()
    await expect(page.locator('.board-coach-card')).toContainText(
      fen === ordinaryPositions[3] ? 'Game over' : 'NO VERIFIED BRILLIANCE OPPORTUNITY FOUND', { timeout: 180_000 })
    await expect(page.locator('.path-legend')).toHaveCount(0)
    await expect(page.getByLabel('Brilliance route')).toHaveCount(0)
  }
})

test('@maia brilliance coaching starts automatically and may report no opportunity', async ({ page }) => {
  test.setTimeout(120_000)
  const maiaRequests: string[] = []
  page.on('response', (request) => {
    if (request.ok() && request.url().includes('/api/maia/predict')) maiaRequests.push(request.url())
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'ON', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Find brilliance path' })).toHaveCount(0)
  await expect(page.locator('.board-coach-card')).toContainText(/BRILLIANCE CANDIDATE|BUILD THIS BRILLIANCE OPPORTUNITY|NO VERIFIED BRILLIANCE OPPORTUNITY FOUND/, { timeout: 180_000 })
  expect(maiaRequests.length).toBeGreaterThan(0)
})

test('@maia continuous coach classifies moves and refreshes guidance without repeated clicks', async ({ page }) => {
  const maiaRequests: string[] = []
  page.on('response', (request) => {
    if (request.ok() && request.url().includes('/api/maia/predict')) maiaRequests.push(request.url())
  })
  await page.goto('/')
  await page.getByLabel('PGN game').fill('1. e4')
  await page.getByRole('button', { name: 'Load and replay' }).click()
  await page.getByRole('group', { name: 'Your side' }).getByRole('button', { name: 'Black' }).click()
  await expect(page.getByRole('button', { name: 'Find brilliance path' })).toHaveCount(0)
  await expect(page.locator('.move-list em').last()).not.toHaveText('Not analyzed', { timeout: 60_000 })
  await expect(page.locator('.board-coach-card')).toContainText(/BRILLIANCE CANDIDATE|BUILD THIS BRILLIANCE OPPORTUNITY|NO VERIFIED BRILLIANCE OPPORTUNITY FOUND/, { timeout: 180_000 })
  expect(maiaRequests.length).toBeGreaterThan(0)
  await expect(page.locator('.coach-status')).toContainText('Your turn')
  const anchored = await page.evaluate(() => {
    const boardElement = document.querySelector('.board-frame')
    const cardElement = document.querySelector('.board-coach-card')
    const board = boardElement?.getBoundingClientRect()
    const card = cardElement?.getBoundingClientRect()
    if (!boardElement || !cardElement || !board || !card) return false
    return boardElement.closest('.board-column') === cardElement.closest('.board-column')
      && card.top > board.top && card.width > 0 && card.height > 0
  })
  expect(anchored).toBe(true)

  await dragBoardMove(page, 'e7', 'e5', 'black')
  await expect(page.locator('.move-list button')).toHaveCount(2)
  await expect(page.locator('.coach-status')).toContainText('Opponent turn', { timeout: 60_000 })
  await expect(page.locator('.move-list em').last()).not.toHaveText('Not analyzed', { timeout: 60_000 })
})

test('desktop side panels scroll independently while board guidance stays visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 })
  await page.goto('/')
  const layout = await page.evaluate(() => {
    const left = document.querySelector('.import-panel') as HTMLElement
    const right = document.querySelector('.moves-panel') as HTMLElement
    const board = document.querySelector('.board-frame') as HTMLElement
    return {
      leftScrollable: left.scrollHeight > left.clientHeight && getComputedStyle(left).overflowY === 'auto',
      rightOverflow: getComputedStyle(right).overflowY,
      boardVisible: board.getBoundingClientRect().top < innerHeight,
    }
  })
  expect(layout.leftScrollable).toBe(true)
  expect(layout.rightOverflow).toBe('auto')
  expect(layout.boardVisible).toBe(true)
})

test('tries an alternate reply and restores the original replay position', async ({page}) => {
  await page.goto('/')
  await page.getByRole('button', {name:'ON',exact:true}).click()
  await page.getByLabel('PGN game').fill('1. e4 e5 2. Nf3 Nc6')
  await page.getByRole('button', {name:'Load and replay'}).click()
  await page.locator('.move-list button').first().click()
  const position = await page.getByLabel('FEN position').inputValue()
  await page.getByRole('button', {name:'Try a variation'}).click()
  await expect(page.locator('.move-list button')).toHaveCount(1)
  await dragBoardMove(page, 'c7', 'c5', 'white')
  await expect(page.locator('.move-list strong')).toHaveText(['e4','c5'])
  // The drag sensor suppresses document clicks for 50 ms after release.
  await page.getByRole('button', {name:'Return to game'}).click({delay:80})
  await expect(page.locator('.move-list strong')).toHaveText(['e4','e5','Nf3','Nc6'])
  await expect(page.getByLabel('FEN position')).toHaveValue(position)
})
