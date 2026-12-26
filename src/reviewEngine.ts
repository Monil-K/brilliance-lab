import type { Engine } from './lib/analysis'
import { StockfishClient } from './lib/stockfish'

type WorkerClient = Engine & {destroy():void, reset():Promise<void>}

const TIMED_OUT = 'Stockfish analysis timed out.'

// The engine ran but could not settle this move. Other moves can still be graded.
export function isUnfinished(error: unknown) {
  return error instanceof Error && (error.message === TIMED_OUT || error.message.startsWith('Incomplete '))
}

// A review may contain hundreds of searches. Give a timed-out search one cold
// retry per move. Cancellation and startup failures never restart it.
export class ReviewEngine implements Engine {
  private client: WorkerClient
  private closed = false
  private recovering = false
  retries = 0

  // A second root line changes the search order when the original search stalls.
  // Keep the same position, allowed moves and depth on this one cold retry.
  constructor(privateFactory: (retry: boolean) => WorkerClient = retry => new StockfishClient(retry ? 2 : 1)) {
    this.create = privateFactory
    this.client = this.create(false)
  }
  private readonly create: (retry: boolean) => WorkerClient

  async analyze(...args: Parameters<Engine['analyze']>) {
    if (this.closed) throw new Error('Analysis cancelled.')
    try {
      return await this.client.analyze(...args)
    } catch (error) {
      if (this.closed || this.recovering || !(error instanceof Error) || error.message !== TIMED_OUT) throw error
      this.retries++
      this.client.destroy()
      this.client = this.create(true)
      this.recovering = true
      return this.client.analyze(...args)
    }
  }

  // Call before each move. The recovery search order applies only to the move that stalled.
  async startMove() {
    if (this.closed) throw new Error('Analysis cancelled.')
    if (!this.recovering) return this.client.reset()
    this.recovering = false
    this.client.destroy()
    this.client = this.create(false)
  }

  destroy() {
    this.closed = true
    this.client.destroy()
  }
}
