export type MoveLabel = 'Book' | 'Brilliant' | 'Great' | 'Best' | 'Excellent' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder'

export type MoveAnalysis = {
  label: MoveLabel
  loss: number
  bestMove: string
  bestScore: number
  playedScore: number
  depth: number
  acceptance?: {depth:number, reply:string, cp:number|null, mate:number|null, pv:string[]}[] | null
  evidenceGap?: string | null
  confirmedCost?: number
  brillianceScore?: number
  reasons?: string[]
  mate?: number | null
  bestMate?: number | null
  confirmation?: 'stable' | 'unstable' | 'screened'
  line?: string[]
  checks?: { depth: number, candidate: boolean }[]
}

export function classifyMove(bestScore: number, playedScore: number): Pick<MoveAnalysis, 'label' | 'loss'> {
  const loss = Math.max(0, bestScore - playedScore)
  let label: MoveLabel
  if (loss <= 8) label = 'Best'
  else if (loss <= 25) label = 'Excellent'
  else if (loss <= 60) label = 'Good'
  else if (loss <= 120) label = 'Inaccuracy'
  else if (loss <= 250) label = 'Mistake'
  else label = 'Blunder'
  return { label, loss }
}

export const labelGlyph: Record<MoveLabel, string> = {
  Book: '▣',
  Brilliant: '!!',
  Great: '!',
  Best: '✓',
  Excellent: '!',
  Good: '•',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
}
