import { Chess, type Move } from 'chess.js'

export type BookMove = {
  move: string
  opening: string
  eco: string
}

type OpeningRecord = {
  eco: string
  name: string
  epd: string
}

const OPENING_DATA_URL = '/data/lichess-openings.tsv'
let openingIndex = new Map<string, OpeningRecord>()
let openingLoad: Promise<void> | null = null

function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

function parseOpeningData(source: string): Map<string, OpeningRecord> {
  const index = new Map<string, OpeningRecord>()
  const rows = source.trim().split('\n').slice(1)
  for (const row of rows) {
    const [eco, name, epd] = row.split('\t')
    if (!eco || !name || !epd) continue
    const existing = index.get(epd)
    if (!existing || name.length < existing.name.length) index.set(epd, { eco, name, epd })
  }
  return index
}

export async function loadOpeningBook(source?: string): Promise<void> {
  if (source !== undefined) {
    openingIndex = parseOpeningData(source)
    return
  }
  if (openingIndex.size > 0) return
  if (!openingLoad) {
    openingLoad = fetch(OPENING_DATA_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Opening data returned ${response.status}.`)
        return response.text()
      })
      .then((data) => { openingIndex = parseOpeningData(data) })
      .finally(() => { openingLoad = null })
  }
  return openingLoad
}

export function identifyBookMove(before: Chess, move: Move | string): BookMove | null {
  const uci = typeof move === 'string' ? move : move.lan
  const after = new Chess(before.fen())
  try {
    after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return null
  }
  const opening = openingIndex.get(positionKey(after.fen()))
  return opening ? { move: uci, opening: opening.name, eco: opening.eco } : null
}

export function bookMovesForPosition(fen: string): BookMove[] {
  const board = new Chess(fen)
  return board.moves({ verbose: true })
    .map((move) => identifyBookMove(board, move))
    .filter((move): move is BookMove => move !== null)
}

export function openingPositionCount(): number {
  return openingIndex.size
}
