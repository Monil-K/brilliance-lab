# Expert corpus intake

Annotated PGN files are intake material, not benchmark truth. Import them with:

```bash
npm run corpus:import -- input.pgn benchmarks/review/input.json
```

Each extracted record preserves:

- the four-field position identity and legal UCI move
- SAN and the original decisive annotation
- event, players, date, site, round, source file, and game number
- `status: unreviewed` so imported labels cannot silently enter the locked benchmark

`!!` and NAG `$3` become `candidate-positive`. `?`, `??`, `$2`, and `$4` become `candidate-negative`. Ordinary `!` moves are intentionally excluded because “good” is not equivalent to brilliant.

## Promotion policy

A record may move from the review queue into `manifest.json` only after:

1. source and licensing are recorded,
2. at least two qualified reviewers agree on the label and motif,
3. Stockfish verification is repeated at the locked benchmark depth,
4. the principal variation demonstrates the claimed idea,
5. duplicates and train-validation leakage are excluded,
6. disputed examples remain outside the locked split.

The importer reports illegal moves and conflicting labels instead of silently dropping or accepting them.

## Large tactical challenge corpus

`lichess-puzzle-sample.json` is a deterministic sample from the CC0 Lichess puzzle database. It contains 500 popular sacrifice-tagged candidates and 1,000 non-sacrifice tactical contrasts. It is used to exercise legal replay, sacrifice proof, and motif breadth at scale.

Puzzle tags are not expert brilliance labels. These records must never be counted as locked positives or negatives, and they cannot satisfy the production accuracy gates without independent review and deep engine verification.

## Public review intake

`benchmarks/review/chessbrah-speedrun-intake.json` is a reproducible import of public annotated coaching PGNs. It provides an immediately useful review queue, especially for hard negatives, but every extracted label remains `unreviewed` until promotion requirements are met.

`benchmarks/review/chessbrah-100x100-sample.json` is the current deterministic review batch. It already supplies 100 negative candidates, but it is still short of the required 100 positive candidates.
