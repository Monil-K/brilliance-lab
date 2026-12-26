import fs from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { verifyBrilliance } from './brilliance'
import type { MoveAnalysis } from './labels'

type Puzzle = {
  id: string
  fen: string
  moves: string[]
  rating: number
  popularity: number
  themes: string[]
  gameUrl: string
}

type ChallengeCorpus = {
  version: number
  license: string
  source: string
  sacrificeCandidates: Puzzle[]
  nonSacrificeContrasts: Puzzle[]
}

const corpus = JSON.parse(
  fs.readFileSync(new URL('../../benchmarks/lichess-puzzle-sample.json', import.meta.url), 'utf8'),
) as ChallengeCorpus

function prepare(puzzle: Puzzle) {
  const board = new Chess(puzzle.fen)
  const setup = board.move({
    from: puzzle.moves[0].slice(0, 2),
    to: puzzle.moves[0].slice(2, 4),
    promotion: puzzle.moves[0][4],
  })
  if (!setup) throw new Error(`${puzzle.id}: illegal setup move`)
  const candidateUci = puzzle.moves[1]
  const candidate = board.moves({ verbose: true }).find((move) => move.lan === candidateUci)
  if (!candidate) throw new Error(`${puzzle.id}: illegal candidate ${candidateUci}`)
  return { board, candidate, pv: puzzle.moves.slice(1) }
}

function exactAnalysis(move: string): MoveAnalysis {
  return { label: 'Best', loss: 0, bestMove: move, bestScore: 100, playedScore: 100, depth: 40 }
}

describe('CC0 Lichess tactical challenge corpus', () => {
  it('contains the locked reproducible sample sizes and provenance', () => {
    expect(corpus.license).toBe('CC0')
    expect(corpus.source).toBe('https://database.lichess.org/lichess_db_puzzle.csv.zst')
    expect(corpus.sacrificeCandidates).toHaveLength(500)
    expect(corpus.nonSacrificeContrasts).toHaveLength(1_000)
  })

  it('parses every setup, candidate, and continuation as legal chess', () => {
    for (const puzzle of [...corpus.sacrificeCandidates, ...corpus.nonSacrificeContrasts]) {
      const { board, candidate, pv } = prepare(puzzle)
      const replay = new Chess(board.fen())
      for (const uci of pv) {
        expect(() => replay.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }), puzzle.id).not.toThrow()
      }
      expect(candidate.lan).toBe(puzzle.moves[1])
    }
  }, 60_000)

  it('never verifies any tactical candidate when proof is removed', () => {
    for (const puzzle of [...corpus.sacrificeCandidates, ...corpus.nonSacrificeContrasts]) {
      const { board, candidate } = prepare(puzzle)
      const result = verifyBrilliance(board, candidate, exactAnalysis(candidate.lan), [])
      expect(result.verified, `${puzzle.id} verified without continuation proof`).toBe(false)
    }
  }, 60_000)

  it('exercises hundreds of independently tagged sacrifice puzzles without treating the tag as truth', () => {
    let rawVerified = 0
    let classifierRejected = 0
    let unrealizedRejected = 0
    let contrastVerified = 0
    const representedThemes = new Set<string>()
    for (const puzzle of corpus.sacrificeCandidates) {
      const { board, candidate, pv } = prepare(puzzle)
      const result = verifyBrilliance(board, candidate, exactAnalysis(candidate.lan), pv)
      if (result.verified) {
        rawVerified += 1
        puzzle.themes.forEach((theme) => representedThemes.add(theme))
      } else if (result.failure === 'classifier') classifierRejected += 1
      else unrealizedRejected += 1
    }
    for (const puzzle of corpus.nonSacrificeContrasts) {
      const { board, candidate, pv } = prepare(puzzle)
      if (verifyBrilliance(board, candidate, exactAnalysis(candidate.lan), pv).verified) contrastVerified += 1
    }

    expect(rawVerified).toBeGreaterThan(25)
    expect(representedThemes.size).toBeGreaterThan(8)
    console.log(`Lichess challenge coverage: ${rawVerified}/500 sacrifice-tagged candidates verified across ${representedThemes.size} themes; ${classifierRejected} had no qualifying first-move offer; ${unrealizedRejected} lacked realization; ${contrastVerified}/1000 non-sacrifice-tagged contrasts independently contained a qualifying realized offer`)
  }, 60_000)
})
