# Live replay and quiet setups

The selected move now gets the same Stockfish analysis as a full review when continuous coaching is enabled. Automatic replay waits for the grade and keeps it visible for 1.8 seconds before advancing. While replay runs, the coach pauses future searches. Pause replay to examine a position or try a variation. Loading a replacement game cancels playback. The selected move can take several seconds to grade, especially during deep verification.

## Search change

The original planner skipped setups below 45 on its creativity scale. The revised planner also checks the engine's first choice below that cutoff. This extra branch considers only the strongest defense. The setup still has to pass both deeper checks within the evaluation budget. The continuation must pass the same classifier as a played move. The thresholds for calling a move a brilliance candidate are unchanged.

| Development sample | Immediate candidates | Explicit paths | No recommendation | Full path matches |
| --- | ---: | ---: | ---: | ---: |
| [Original 30, earlier engine-only search](verified-engine/summary.json) | 11 | 1 | 18 | 1 |
| [Same 30, revised engine-only search](quiet-engine/summary.json) | 11 | 2 | 17 | 2 |
| [Next 30, revised search with Maia](quiet-next/summary.json) | 9 | 3 | 18 | 3 |

The first comparison included ten additional regression boards. Of all 40 decisions only 006NL changed. The coach now shows **Nxc6 b3 a2+**, a known miss used to design this change. It retained Rxe7+ and raised no alerts on the nine other controls. The second batch uses 30 different positions from the same puzzle source. It changes both the positions and the use of Maia, so it cannot isolate either effect. No extra path in the second batch used the new below-45 exception.

| Puzzle | Line returned against the engine defense | Setup score |
| --- | --- | ---: |
| 006NL | Nxc6 b3 a2+ | 39 |
| 006XF | Qf7+ Kh7 Rf6 | 57 |
| 00FAe | Qe1+ Rf1 Qxf1+ | 49 |
| 00IFk | Bf4+ Kb6 c5+ | 47 |
| 00IYg | h5+ Kh6 Nxe6+ | 49 |

All five explicit paths matched the reference across three half-moves. All 25 recommendations, including immediate moves, matched the first puzzle move. The other 35 boards yielded no recommendation. No searches failed. Each run's observations file contains the individual decisions, settings are in run.json.

**These are puzzle matches.** The puzzles have no independent label establishing that a brilliant opportunity exists. The coach may miss valid ideas or praise straightforward tactics. No percentage for brilliance precision or recall follows from these tests. Independent review and a representative set of completed games remain necessary. See the [baseline report](RESTART_RESULTS.md) and [accuracy protocol](../../ACCURACY_PROTOCOL.md).

## Reproduce

Start the Maia service as described in the [README](../../README.md) for the second command. Use new directories for each run.

```bash
ENGINE_ONLY=1 TASK=path,discovery npm run measure:app -- benchmarks/runs/repeat-quiet
PATH_OFFSET=30 TASK=path npm run measure:app -- benchmarks/runs/repeat-next
```
