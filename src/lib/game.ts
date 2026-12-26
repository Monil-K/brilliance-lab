import { Chess, type Move, type Square } from 'chess.js'

export const MAX_PGN_LENGTH = 200_000
export const MAX_FEN_LENGTH = 120

export type ReplayGame = {
  initialFen: string
  moves: Move[]
  headers: Record<string, string>
}

export function parsePgn(pgn: string): ReplayGame {
  const source = pgn.trim()
  if (!source) throw new Error('Paste a PGN game first.')
  if (source.length > MAX_PGN_LENGTH) throw new Error('PGN is too large to analyze safely.')

  const game = new Chess()
  game.loadPgn(source, { strict: false })
  const headers = game.getHeaders()
  const moves = game.history({ verbose: true })

  while (game.undo()) {
    // Rewind to preserve games that start from a custom FEN.
  }
  if (!moves.length && !headers.FEN) throw new Error('No moves found in this PGN.')
  checkPosition(game)

  return { initialFen: game.fen(), moves, headers }
}

export function validateFen(fen: string): string {
  const source = fen.trim()
  if (!source) throw new Error('Enter a FEN position first.')
  if (source.length > MAX_FEN_LENGTH) throw new Error('FEN is too long.')
  const board = new Chess(source)
  checkPosition(board)
  return board.fen()
}

// chess.js checks the notation. These positions are well formed but cannot occur.
function checkPosition(board: Chess) {
  const mover = board.turn(), waiting = mover === 'w' ? 'b' : 'w'
  if (board.findPiece({type:'k', color:waiting}).some(square => board.isAttacked(square, mover))) {
    throw new Error('Impossible position. The side that just moved left its king in check.')
  }
  for (const color of ['w','b'] as const) {
    const rank = color === 'w' ? 1 : 8, rights = board.getCastlingRights(color)
    const stands = (square: Square, type: 'k' | 'r') => {
      const piece = board.get(square)
      return piece?.type === type && piece.color === color
    }
    if ((rights.k || rights.q) && !stands(`e${rank}`, 'k') || rights.k && !stands(`h${rank}`, 'r') || rights.q && !stands(`a${rank}`, 'r')) {
      throw new Error('Impossible position. Castling needs the king and rook on their starting squares.')
    }
  }
}

export function positionAt(game: ReplayGame, ply: number): Chess {
  const board = new Chess(game.initialFen)
  game.moves.slice(0, Math.max(0, Math.min(ply, game.moves.length))).forEach((move) => {
    board.move({ from: move.from, to: move.to, promotion: move.promotion })
  })
  return board
}

export function moveNumber(ply: number, initialFen?: string): string {
  const fields = initialFen?.split(' ')
  if (fields?.[1] === 'b') ply++
  const number = Math.floor(ply / 2) + Number(fields?.[5] ?? 1)
  return ply % 2 === 0 ? `${number}.` : `${number}...`
}

export function copyBoard(board: Chess): Chess {
  const moves = board.history({verbose: true})
  return positionAt({initialFen: moves[0]?.before ?? board.fen(), moves, headers: {}}, moves.length)
}
