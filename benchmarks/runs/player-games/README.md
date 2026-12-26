# Real-game evaluation

**The engine supported 95 of the 99 flagged moves. Human agreement is still unknown.** Across 100 games the app flagged 1.45% of the 6,824 moves. Forty-one games received at least one candidate label. Fifty-nine had none.

## What the results mean

The full Stockfish 18 network at depth 19 selected the identical move 76 times. Another 19 candidates kept the loss within 25 centipawns or preserved a forced win by mate. The app uses Stockfish 18 Lite and requires agreement at depths 15 and 18. Both engines are from the same family. The 95/99 figure measures engine support for flagged moves. It cannot establish creative merit or measure missed brilliance.

The [archived game evaluations](sample.json) show that **50 of the alerts came when mate was already available and 29 more came when the player was at least three pawns ahead**. Only 20 were outside those categories. This makes routine conversions a priority for blind review. The revised detector checked the material balance through eight half-moves, including immediate recaptures, and separately considered what happens if the opponent accepts a declined offer. The eight-half-move limit can miss long combinations.

[Depth 19 disagreements](alert-audit/summary.json) included one loss of 33 centipawns and three moves where the engine found a mate for an alternative but returned a pawn evaluation for the played move. In a [selective depth 21 recheck](recheck.json), two of the three mate lines reappeared. The third remained strongly winning without a demonstrated mate. Nxd4 still lost 40 centipawns. The primary totals are frozen at depth 19.

Only 48 candidates had numeric pawn scores on both sides of the move in the archive. Forty stayed within 25 centipawns by this separate measure. Archived evaluations differ from a controlled equal-depth search. Across all moves with paired numeric scores, the app labeled 413 of 504 losses over two pawns as mistakes or blunders.

## Future paths

The coach received the history to the decision point. It never received the actual next moves or archived evaluations. The two sets below are from the same 100 games.

| Search sample | Immediate | Three-move paths | No suggestion | First moves within 20 centipawns or retaining mate |
| --- | ---: | ---: | ---: | ---: |
| [Previous version, one sampled position per game](before/audit.json) | 5 | 1 | 94 | 6/6 |
| [Revised version, same positions](search/audit.json) | 3 | 0 | 97 | 3/3 |
| [Revised version, after a large opponent mistake](tactics/audit.json) | 3 | 4 | 73 | 6/7 |

The earlier version's one path depended on a defense the larger engine did not rank first. The revised version became more selective. The second sample uses 80 other positions selected by the preceding move alone. It yielded four paths. All four setups and targets matched the larger engine's best choices, and it agreed with the displayed defense in each case. One immediate suggestion, Nb5, exceeded the budget by losing 45 centipawns at depth 19 and 36 at depth 21.

**Only two of the four players made the suggested setup.** In both games the opponent played the displayed defense. One player found the target. The other two games cannot tell us how the opponent would have reacted. Four lines are too few for a success-rate claim. No immediate alert in these samples also passed the separate follow-up check.

### Replay all four games

Copy a PGN into the app, choose the indicated side, select the move in the second column and click **Try a variation**. The game files omit player names and mark the practice point in a PGN comment.

| Game | Pause after | Coach line | Actual continuation |
| --- | --- | --- | --- |
| [Play Black](examples/Elvctwpw.pgn) | 23.Nb7 | e3+ Rxe3 Rxc2+ | All three moves matched |
| [Play White](examples/NQQYI2fx.pgn) | 22...Bd7 | Qg3+ Kf8 Ng6+ | Qg3+ Kf8 Qf4 |
| [Play White](examples/iSjpt213.pgn) | 10...e4 | dxe4 dxe4 Nxe4 | Nd4 Nxd4 Bxd4 |
| [Play White](examples/CHs01lK8.pgn) | 13...Nxe5 | Bh7+ Kh8 Nxe5 | dxe5 Nd7 Bh7+ |

The [Maia test](replies.json) used the move the player actually made and both recorded ratings, bounded to the supported range. Maia ranked the actual reply first 48 times and in its top three 64 times out of 100. Excluding two forced replies gives 46/98 and 62/98. This is a separate prediction task. The live coach uses its single rating setting for both sides.

## Sample and limitations

The [Lichess open database](https://database.lichess.org/) supplies the public game records under CC0. We took the first 100 qualifying rated games from a 4 MiB prefix of the January 2024 standard archive, including 70 blitz and 30 rapid games. The [sampler](../../../scripts/sample-player-games.mjs) requires complete games with at least 24 half-moves and near-complete evaluations. It selects one position by a game-ID hash after at least 12 half-moves, leaving at least three more. The extra sample takes the first other eligible point after a swing of at least two pawns from a position within two pawns of equality. This is an analyzed-game convenience sample. We used it during development, including to diagnose routine exchanges.

In the [earlier annotation sample](../verified-maia/summary.json), two of eight provisional positive annotations were flagged. The [updated checks](checks/summary.json) flagged three and none of 100 provisional negatives. The ten small discovery regressions still found the Evergreen move and raised no alerts on the nine controls. These comparisons use familiar positions.

## Evidence and reproduction

- [Consolidated counts](results.json) come from the [report script](../../../scripts/report-player-games.mjs). Run `node scripts/report-player-games.mjs` at the project root. The report checks the recorded decisions against the audit rows.
- [Played moves](played/observations.jsonl) cover 99 games. [Recovered review](recovered/observations.jsonl) covers the 80-move game UTLrM1Fz. It stalled at 32.Kg1 and completed after one fresh-worker retry at the original depth. The earlier runs in review, after, annotations, final-review, final-search and solo document development attempts and are excluded from the final totals.
- [Review materials](review-packet/README.md) contain all 99 alerts and one sampled unflagged move from each game. Use only the CSV and separate blank forms for independent review. Keep private JSON files with the coordinator. No reviewer judgments have been supplied.
- To repeat the measurements, start the Maia service, then run `node scripts/measure-player-games.mjs MODE NEW_DIRECTORY` with each of `sample`, `tactics` and `full`. Each mode requires a fresh output directory. Use `node scripts/retry-player-review.mjs GAME_ID NEW_DIRECTORY` for the UI's retry policy. The archived full-game run is split between played and recovered. The audit and report scripts read those fixed directories. Use a separate working copy for regenerating the complete evidence set.
- All 99 Vitest, 30 pipeline, 5 service and 22 browser tests passed on completed runs. Two tests timed out under heavy concurrent load before passing on rerun. Build, lint and whitespace checks passed locally. No release or human precision threshold has been established by this pilot.
