import type { Chess } from 'chess.js'

export type EngineScore = {
  centipawns: number
  mate: number | null
  depth: number
  bestMove: string
  pv: string[]
}

type PendingSearch = {
  resolve: (score: EngineScore) => void
  reject: (error: Error) => void
  timer: number
  latest: Omit<EngineScore, 'bestMove'> | null
}

const ENGINE_URL = '/engine/stockfish-18-lite-single.js'
const SEARCH_TIMEOUT_MS = 20_000

export class StockfishClient {
  private readonly multiPV: 1 | 2
  private worker: Worker
  private readyPromise: Promise<void>
  private readyResolve!: () => void
  private startupTimer: number
  private failure?: Error
  private pending: PendingSearch | null = null

  constructor(multiPV: 1 | 2 = 1) {
    this.multiPV = multiPV
    this.worker = new Worker(ENGINE_URL)
    this.readyPromise = new Promise((resolve) => { this.readyResolve = resolve })
    this.startupTimer = window.setTimeout(() => this.close(new Error('Stockfish startup timed out. Retry analysis.')), 9000)
    this.worker.onmessage = (event: MessageEvent<string>) => this.handleLine(String(event.data))
    this.worker.onerror = () => this.close(new Error('Stockfish worker failed to load. Retry analysis.'))
    this.worker.postMessage('uci')
  }

  private handleLine(line: string) {
    if (this.failure) return
    if (line === 'uciok') {
      if (this.multiPV === 2) this.worker.postMessage('setoption name MultiPV value 2')
      this.worker.postMessage('isready')
      return
    }
    if (line === 'readyok') {
      window.clearTimeout(this.startupTimer)
      this.readyResolve()
      return
    }
    if (!this.pending) return

    if (line.startsWith('info ') && line.includes(' score ')) {
      // Recovery may search two lines. Only the principal score belongs to bestmove.
      if (Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1) !== 1) return
      const depth = Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0)
      const cp = line.match(/\bscore cp (-?\d+)/)
      const mate = line.match(/\bscore mate (-?\d+)/)
      const pv = line.match(/\bpv (.+)$/)?.[1].trim().split(/\s+/) ?? []
      const mateValue = mate ? Number(mate[1]) : null
      const centipawns = cp ? Number(cp[1]) : mateValue === null ? 0 : Math.sign(mateValue) * (100_000 - Math.abs(mateValue) * 100)
      this.pending.latest = { centipawns, mate: mateValue, depth, pv }
      return
    }

    if (line.startsWith('bestmove ')) {
      const bestMove = line.split(/\s+/)[1]
      const pending = this.pending
      this.pending = null
      window.clearTimeout(pending.timer)
      if (!pending.latest || !bestMove || bestMove === '(none)') {
        pending.reject(new Error('Stockfish returned no analyzable move.'))
        return
      }
      pending.resolve({ ...pending.latest, bestMove })
    }
  }

  private close(error: Error) {
    if (this.failure) return
    this.failure = error
    window.clearTimeout(this.startupTimer)
    this.readyResolve()
    this.worker.terminate()
    if (!this.pending) return
    window.clearTimeout(this.pending.timer)
    this.pending.reject(error)
    this.pending = null
  }

  async analyze(position: string | Chess, depth: number, searchMove?: string): Promise<EngineScore> {
    await this.readyPromise
    if (this.failure) throw this.failure
    const history = typeof position === 'string' ? [] : position.history({verbose: true})
    const fen = typeof position === 'string' ? position : position.fen()
    const command = history.length
      ? `position fen ${history[0].before} moves ${history.map(move => move.lan).join(' ')}`
      : `position fen ${fen}`
    if (this.pending) throw new Error('Stockfish is already analyzing a position.')

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.close(new Error('Stockfish analysis timed out.'))
      }, depth >= 15 ? 60_000 : SEARCH_TIMEOUT_MS)
      this.pending = { resolve, reject, timer, latest: null }
      this.worker.postMessage(command)
      this.worker.postMessage(`go depth ${Math.max(6, Math.min(depth, 18))}${searchMove ? ` searchmoves ${searchMove}` : ''}`)
    })
  }

  // Forget earlier searches. Remembered results can change a close verdict, so
  // a move must be graded the same way whatever was analyzed before it.
  async reset() {
    await this.readyPromise
    if (this.failure) throw this.failure
    if (this.pending) throw new Error('Stockfish is already analyzing a position.')
    this.readyPromise = new Promise((resolve) => { this.readyResolve = resolve })
    this.startupTimer = window.setTimeout(() => this.close(new Error('Stockfish startup timed out. Retry analysis.')), 9000)
    this.worker.postMessage('ucinewgame')
    this.worker.postMessage('isready')
    await this.readyPromise
    if (this.failure) throw this.failure
  }

  destroy() {
    this.close(new Error('Analysis cancelled.'))
  }
}
