# How the comparison works

## Sample

The [Lichess open database](https://database.lichess.org/) publishes rated game records under CC0. The [sample](sample.json) contains the first 1,000 qualifying rated blitz and rapid games from a 16 MiB prefix of the February 2024 standard archive. We discarded the partial final record. The [sampler](../../../scripts/sample-player-games.mjs) requires completed games with at least 24 half-moves, no starting FEN or BOT title, and archived evaluations for all but at most two half-moves. It excludes duplicate move sequences and repeated sampled positions. The report checks that game IDs and full move sequences are unique across this sample and the 100-game January pilot.

This is a convenience sample of analyzed games from one date. Players and opening positions can recur. We developed the detector rules using earlier games and annotations and kept the scoring thresholds fixed. The final game required a recovery change, described below.

## Playing through the games

The [browser runner](../../../scripts/comparison/measure.mjs) plays every recorded move from the starting board. The detector sees the position with its prior moves and the move to assess. It never receives the archived evaluations. One engine runs the app's revised policy per game. The [pilot policy](../../../scripts/comparison/pilot.ts) reuses identical searches from the same position and depth, requesting any missing searches from a separate worker. This isolates the decision rules from most variation in engine searches. Independent runs with different engine cache histories can give different results.

Both versions use Stockfish 18 Lite, with depth 12 screening and depths 15 and 18 for confirmation. Each completed game saves the number of half-moves and the union of alerts with both decisions, plus counts of extra searches and timeout recoveries. A game is saved only after its last move. The app permits a fresh worker after one timeout. Incomplete games are retried in full. No failed position is silently treated as a negative.

### Timeouts and recovery

The original run completed 999 games under its standard deadlines. Game xfcjrMjQ repeatedly timed out. White had only one legal move at **29.Rxf2**. Both policies already disqualified forced moves, so the [recovery change](recovery.patch) skips their unnecessary confirmation searches and keeps the depth-12 evaluation. During the replay of this game, a timeout on **29...Qxg3+** triggered a cold retry that requested two principal variations and used only the first score. Both policies received the same search results. The [offline recovery runner](../../../scripts/comparison/extended.mjs) allowed up to 600 seconds per search on that replacement worker. The ordinary app retains its 20 and 60 second deadlines and may still time out in unusually complicated games. The report includes a comparison restricted to the original 999 games. Later changes in engine cache state can affect the exact moves and scores returned.

The separate full-network audit also needed a longer deadline at 37...Bf5 in cOEu0iUB. It reached depth 19 with the original engine settings. Only completed searches count. The diagnostic trials with alternative engine cache sizes do not enter the results.

## Measures

- **Already winning** uses the archived evaluation immediately before the move, from the mover's perspective. A forced mate or at least a three-pawn advantage qualifies. This measures exposure to potential overpraise. Some of these positions require finding a remarkable move to win.
- **Engine support** uses a fresh full-network Stockfish 18 depth-19 search with the complete move history for every move flagged by either policy. If the move differs from the best, a second restricted search evaluates it. We count losses of at most 25 centipawns or a positive mate score. A numeric score in place of a demonstrated mate fails this test. Two moves leading to mate can differ in speed. This checks soundness using a related engine. It cannot establish creative merit.
- **Accepted sacrifices** come from the actual replies, independently of either policy. The [reference script](../../../scripts/comparison/reference.mjs) identifies moves of a knight, bishop, rook or queen immediately captured on its destination. It requires at least two pawns of value at risk after any initial capture, excludes book moves and sole legal replies, and excludes immediate legal recaptures that could recover the full cost. The archived score must be at least minus one pawn both before and after, with at most a quarter-pawn loss or preservation of a winning mate. The final subset also requires the depth-19 test and a resulting score of at least minus one pawn or a winning mate. Coverage measures how many of these *opportunities* received a flag. This proxy includes some routine moves and misses delayed and declined offers.
- **Uncertainty** uses 5,000 paired bootstrap resamples of whole games with replacement. Each resample keeps both policies' results together and recomputes their percentage-point difference. We report the 2.5th and 97.5th percentiles. This describes sampling variability within this set and cannot account for selection bias or the lack of human judgments.

## Reproduce

Run from the repository root after installing dependencies and Playwright Chromium. To recalculate the metrics from the archived observations, use the following command.

```sh
node scripts/comparison/report.mjs
node scripts/comparison/export-sacrifices.mjs
```

To repeat the engine searches, use a separate working copy with an empty `benchmarks/runs/thousand` directory. Copy the supplied sample there or regenerate it from the decompressed archive prefix with the first command. The sampler ignores the incomplete trailing game. The later commands run the comparison and verify the results.

```sh
node scripts/sample-player-games.mjs /path/to/february-prefix.pgn benchmarks/runs/thousand/sample.json thousand
node scripts/comparison/reference.mjs
node scripts/comparison/measure.mjs benchmarks/runs/thousand/sample.json benchmarks/runs/thousand/paired
node scripts/comparison/audit.mjs
node scripts/comparison/report.mjs
```

The current source includes the forced-reply shortcut and the two-line timeout retry. The archived [first run](paired/run.json) predates those changes. To reconstruct its source in an isolated working copy, reverse the [recovery patch](recovery.patch) first. Reapply the patch before running the recovery. The [retry sample](retry-sample.json) contains the same 77 moves as the corresponding game in the original sample. The following recovery commands apply only if this is the sole unfinished game.

```sh
WORKERS=1 node scripts/comparison/extended.mjs benchmarks/runs/thousand/retry-sample.json benchmarks/runs/thousand/retry
node scripts/comparison/merge-recovery.mjs
JUDGE_TIMEOUT_MS=600000 node scripts/comparison/audit.mjs
node scripts/comparison/report.mjs
```

Rerun the same measurement or audit command to resume after an interruption. Use one writer per file. The measurement verifies an identity that covers the sample, runner, policy, app analysis sources, opening data and engine assets. The report verifies game counts, unique cases, move identities, search depths, and coverage of every alert and reference case.
