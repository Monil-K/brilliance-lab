import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { importAnnotatedPgn, splitGames } from '../../scripts/import-annotated-pgn.mjs'

const annotated = `[Event "Expert sample"]
[Site "Archive"]
[Date "1852.??.??"]
[White "Anderssen"]
[Black "Dufresne"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4!? Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ $1 gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+!! Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`

test('splits multiple tagged games', () => {
  assert.equal(splitGames(`${annotated}\n\n${annotated}`).length, 2)
})

test('extracts only decisive annotations with position and provenance', () => {
  const result = importAnnotatedPgn(annotated, 'expert-games.pgn')
  assert.equal(result.issues.length, 0)
  assert.equal(result.records.length, 1)
  const record = result.records[0]
  assert.equal(record.verdict, 'candidate-positive')
  assert.equal(record.annotation, '!!')
  assert.equal(record.move, 'e1e7')
  assert.equal(record.source.event, 'Expert sample')
  assert.equal(new Chess(record.fen).move(record.san).lan, record.move)
  assert.equal(record.status, 'unreviewed')
})

test('extracts question annotations as negative review candidates', () => {
  const result = importAnnotatedPgn('[Event "Negative"]\n\n1. f3? e5 2. g4?? Qh4# 0-1', 'negative.pgn')
  assert.deepEqual(result.records.map((record) => record.verdict), ['candidate-negative', 'candidate-negative'])
  assert.deepEqual(result.records.map((record) => record.move), ['f2f3', 'g2g4'])
})

test('supports standard NAG annotations', () => {
  const result = importAnnotatedPgn('[Event "NAG"]\n\n1. e4 $3 e5 2. Nf3 $4 Nc6 *', 'nag.pgn')
  assert.deepEqual(result.records.map((record) => record.annotation), ['!!', '??'])
})

test('supports compact move numbers such as 1.e4 and 1...c5', () => {
  const result = importAnnotatedPgn('[Event "Compact"]\n\n1.e4 $3 1...c5 2.Nf3 d6 3.d4? *', 'compact.pgn')
  assert.equal(result.issues.length, 0)
  assert.deepEqual(result.records.map((record) => record.move), ['e2e4', 'd2d4'])
  assert.deepEqual(result.records.map((record) => record.verdict), ['candidate-positive', 'candidate-negative'])
})

test('supports spaced black move numbers such as 1... c5', () => {
  const result = importAnnotatedPgn('[Event "Spaced"]\n\n1. e4 1... c5 2. Nf3 2... d6?? *', 'spaced.pgn')
  assert.equal(result.issues.length, 0)
  assert.deepEqual(result.records.map((record) => record.move), ['d7d6'])
  assert.deepEqual(result.records.map((record) => record.verdict), ['candidate-negative'])
})

test('records malformed games instead of silently accepting them', () => {
  const result = importAnnotatedPgn('[Event "Broken"]\n\n1. e4 e5 2. NotAMove!! *', 'broken.pgn')
  assert.equal(result.records.length, 0)
  assert.equal(result.issues[0].type, 'illegal-move')
})
