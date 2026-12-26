import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMaiaPredictionCache, predictHumanMoves } from './maia'

const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const prediction = { moves: [{ move: 'e2e4', probability: .4 }], whiteExpectedScore: .52, model: 'test' }
const ok = () => Promise.resolve(new Response(JSON.stringify(prediction), { status: 200, headers: { 'Content-Type': 'application/json' } }))

beforeEach(() => {
  clearMaiaPredictionCache()
  vi.stubGlobal('fetch', vi.fn(ok))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Maia client reliability', () => {
  it('returns a successful prediction', async () => {
    await expect(predictHumanMoves(fen, 1500, 1500)).resolves.toEqual(prediction)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('caches successful predictions by position and rating', async () => {
    await predictHumanMoves(fen, 1500, 1500)
    await predictHumanMoves(fen, 1500, 1500)
    await predictHumanMoves(fen, 1600, 1500)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('deduplicates concurrent requests for the same evidence', async () => {
    let resolveResponse!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveResponse = resolve })))
    const first = predictHumanMoves(fen, 1500, 1500)
    const second = predictHumanMoves(fen, 1500, 1500)
    expect(fetch).toHaveBeenCalledTimes(1)
    resolveResponse(await ok())
    await expect(Promise.all([first, second])).resolves.toEqual([prediction, prediction])
  })

  it('does not cache HTTP failures and retries cleanly', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('backend failed', { status: 400 }))
      .mockImplementationOnce(ok))
    await expect(predictHumanMoves(fen, 1500, 1500)).rejects.toThrow('backend failed')
    await expect(predictHumanMoves(fen, 1500, 1500)).resolves.toEqual(prediction)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('retries one transient overload response and then succeeds', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'busy' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '0.01' },
      }))
      .mockImplementationOnce(ok))
    const result = predictHumanMoves(fen, 1500, 1500)
    await vi.advanceTimersByTimeAsync(11)
    await expect(result).resolves.toEqual(prediction)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('returns a clear degraded-mode message after a repeated transient failure', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      detail: 'Maia human-response modeling is temporarily unavailable. Objective Stockfish analysis remains available.',
    }), { status: 503, headers: { 'Content-Type': 'application/json', 'Retry-After': '0.01' } })))
    const result = predictHumanMoves(fen, 1500, 1500)
    const rejection = expect(result).rejects.toThrow('Objective Stockfish analysis remains available')
    await vi.advanceTimersByTimeAsync(11)
    await rejection
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('times out a hanging backend and permits a later retry', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn()
      .mockImplementationOnce((_url, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))
      .mockImplementationOnce(ok))
    const hanging = predictHumanMoves(fen, 1500, 1500)
    const rejection = expect(hanging).rejects.toThrow('Maia prediction timed out')
    await vi.advanceTimersByTimeAsync(8_001)
    await rejection
    await expect(predictHumanMoves(fen, 1500, 1500)).resolves.toEqual(prediction)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('lets one caller cancel without aborting a shared backend request', async () => {
    let resolveResponse!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveResponse = resolve })))
    const controller = new AbortController()
    const cancelled = predictHumanMoves(fen, 1500, 1500, controller.signal)
    const survivor = predictHumanMoves(fen, 1500, 1500)
    controller.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    resolveResponse(await ok())
    await expect(survivor).resolves.toEqual(prediction)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

it('rejects illegal moves and invalid probability mass before caching', async () => {
  for (const moves of [[{move:'a1a8', probability:1}], [{move:'e2e4', probability:1.2}]]) {
    vi.stubGlobal('fetch',vi.fn(async () => new Response(JSON.stringify({...prediction,moves}))))
    await expect(predictHumanMoves(fen,1500,1500)).rejects.toThrow('Invalid Maia')
  }
})
