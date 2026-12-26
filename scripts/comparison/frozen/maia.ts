import { Chess } from 'chess.js'

export type HumanMovePrediction = {
  move: string
  probability: number
}

export type MaiaPrediction = {
  moves: HumanMovePrediction[]
  whiteExpectedScore: number
  model: string
}

const REQUEST_TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 5 * 60_000
const MAX_CACHE_ENTRIES = 128
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504])
const cache = new Map<string, { value: MaiaPrediction, expiresAt: number }>()
const pending = new Map<string, Promise<MaiaPrediction>>()

function cacheKey(fen: string, activeElo: number, opponentElo: number): string {
  return `${fen}|${activeElo}|${opponentElo}`
}

function remember(key: string, value: MaiaPrediction) {
  cache.delete(key)
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS })
  while (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value as string)
}

async function requestPrediction(fen: string, activeElo: number, opponentElo: number): Promise<MaiaPrediction> {
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(new Error('Maia prediction timed out.')), REQUEST_TIMEOUT_MS)
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch('/api/maia/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, active_elo: activeElo, opponent_elo: opponentElo, top_k: 8 }),
        signal: controller.signal,
      })
      if (response.ok) {
        const data: MaiaPrediction = await response.json()
        const legal = new Set(new Chess(fen).moves({verbose:true}).map(m => m.lan))
        if (!Array.isArray(data.moves) || !data.moves.length || data.moves.length > 8
          || !Number.isFinite(data.whiteExpectedScore) || data.whiteExpectedScore < 0 || data.whiteExpectedScore > 1
          || !data.model || data.moves.some(r => !legal.has(r.move) || !Number.isFinite(r.probability)
            || r.probability < 0 || r.probability > 1)
          || new Set(data.moves.map(r => r.move)).size !== data.moves.length
          || data.moves.reduce((sum,r) => sum+r.probability, 0) > 1.001) {
          throw new Error('Invalid Maia prediction.')
        }
        return data
      }
      if (attempt === 0 && RETRYABLE_STATUSES.has(response.status)) {
        const retrySeconds = Number(response.headers.get('Retry-After'))
        const delay = Number.isFinite(retrySeconds) ? Math.min(1_000, retrySeconds * 1_000) : 250
        await new Promise((resolve) => globalThis.setTimeout(resolve, delay))
        continue
      }
      let message = `Maia service returned ${response.status}.`
      const body = await response.text()
      try {
        const parsed = JSON.parse(body) as { detail?: string }
        if (parsed.detail) message = parsed.detail
      } catch {
        if (body) message = body
      }
      throw new Error(message)
    }
    throw new Error('Maia human-response modeling is temporarily unavailable.')
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Maia prediction timed out.')
    throw error
  } finally {
    globalThis.clearTimeout(timer)
  }
}

function followCallerSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'))
    signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export function clearMaiaPredictionCache() {
  cache.clear()
  pending.clear()
}

export async function predictHumanMoves(fen: string, activeElo: number, opponentElo: number, signal?: AbortSignal): Promise<MaiaPrediction> {
  signal?.throwIfAborted()
  const key = cacheKey(fen, activeElo, opponentElo)
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) return followCallerSignal(Promise.resolve(cached.value), signal)
  if (cached) cache.delete(key)

  let request = pending.get(key)
  if (!request) {
    request = requestPrediction(fen, activeElo, opponentElo)
      .then((prediction) => {
        remember(key, prediction)
        return prediction
      })
      .finally(() => pending.delete(key))
    pending.set(key, request)
  }
  return followCallerSignal(request, signal)
}
