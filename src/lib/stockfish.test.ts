import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import { StockfishClient } from './stockfish'
import { compareScores, evaluationText } from './analysis'

class WorkerStub {
  static latest: WorkerStub
  constructor() { WorkerStub.latest = this }
  onmessage!: (event: {data:string}) => void
  postMessage = vi.fn()
  terminate = vi.fn()
  emit(data: string) { this.onmessage({data}) }
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window',globalThis)
  vi.stubGlobal('Worker',WorkerStub)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('cancels before readiness, ignores stale responses, rejects reuse', async () => {
  const engine = new StockfishClient()
  const pending = engine.analyze(new Chess(),12)
  engine.destroy()
  WorkerStub.latest.emit('readyok')
  await expect(pending).rejects.toThrow('cancelled')
  await expect(engine.analyze(new Chess(),12)).rejects.toThrow('cancelled')
  expect(WorkerStub.latest.terminate).toHaveBeenCalledTimes(1)
})
it('times out silent worker startup', async () => {
  const engine = new StockfishClient()
  const pending = expect(engine.analyze(new Chess(),12)).rejects.toThrow('startup')
  await vi.advanceTimersByTimeAsync(10000)
  await pending
  expect(WorkerStub.latest.terminate).toHaveBeenCalled()
})
it('sends move history, retires timed out workers and ignores late bestmove', async () => {
  const engine = new StockfishClient()
  const board = new Chess()
  board.move('Nf3')
  WorkerStub.latest.emit('readyok')
  const pending = expect(engine.analyze(board,12)).rejects.toThrow('timed out')
  await vi.advanceTimersByTimeAsync(120000)
  await pending
  expect(WorkerStub.latest.postMessage).toHaveBeenCalledWith(expect.stringContaining(' moves g1f3'))
  WorkerStub.latest.emit('bestmove d7d5')
  await expect(engine.analyze(board,12)).rejects.toThrow('timed out')
})
it('compares forced mates separately from pawn loss', () => {
  const score = {centipawns:0,mate:null,depth:15,bestMove:'e2e4',pv:['e2e4']}
  expect(compareScores(score,{...score,mate:-1}).label).toBe('Blunder')
  expect(compareScores({...score,mate:2},{...score,mate:3}).loss).toBe(0)
  expect(evaluationText({bestScore:0,playedScore:0,label:'Blunder',loss:300,...score,mate:-1})).toBe('Opponent mates in 1')
})

it('uses the first line on a two-line retry even when the second score arrives last', async () => {
  const engine = new StockfishClient(2)
  const worker = WorkerStub.latest
  worker.emit('uciok')
  expect(worker.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 2')
  worker.emit('readyok')
  const pending = engine.analyze(new Chess(),18)
  await Promise.resolve()
  worker.emit('info depth 18 multipv 1 score cp 34 pv e2e4 c7c5')
  worker.emit('info depth 18 multipv 2 score cp 11 pv d2d4 d7d5')
  worker.emit('bestmove e2e4')
  await expect(pending).resolves.toMatchObject({bestMove:'e2e4',depth:18,centipawns:34,pv:['e2e4','c7c5']})
  engine.destroy()
})

it('forgets earlier searches and waits for the engine before the next one', async () => {
  const engine = new StockfishClient()
  WorkerStub.latest.emit('readyok')
  const reset = engine.reset()
  await vi.advanceTimersByTimeAsync(0)
  const posted = () => WorkerStub.latest.postMessage.mock.calls.map(call => call[0])
  expect(posted().slice(-2)).toEqual(['ucinewgame','isready'])
  const search = engine.analyze(new Chess(),12)
  await vi.advanceTimersByTimeAsync(0)
  expect(posted().some(line => line.startsWith('go'))).toBe(false)
  WorkerStub.latest.emit('readyok')
  await reset
  await vi.advanceTimersByTimeAsync(0)
  expect(posted().at(-1)).toMatch(/^go depth 12/)
  engine.destroy()
  await expect(search).rejects.toThrow('cancelled')
})
