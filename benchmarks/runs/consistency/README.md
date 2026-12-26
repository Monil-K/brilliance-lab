# One move, one grade: results

26 December 2026. The [plan](PLAN.md) was committed before the rerun.

**Outcome.** A move now gets the same label alone and in a whole-game review. The rerun also showed that the detector change made earlier the same day should not stay, so it has been removed.

## The double labels

Another agent found that whole-game reviews and single-move grading could disagree. The review kept Stockfish's memory from earlier moves, and single-move grading did not. The review now clears the engine before every move.

| Check | Result |
| --- | --- |
| The ten reported examples, in the app | 2 of 10 agreed [before](app-before.json), 10 of 10 [after](app-after.json) |
| Every Brilliant award and accepted sacrifice in the fresh sample, graded alone | [262 of 262](alone.json) agree with the whole-game run |
| Review time per game | About the same. Median ratio 0.91, measured under different load |

## The same 1,000 games, measured again

Final app code: the handed-over detector with consistent grading. The old column is the handed-over detector without it, from the [first run](../fresh/README.md).

| | Old review | Consistent review |
| --- | --- | --- |
| Brilliant awards | 208 | 208 |
| Supported by the depth-19 judge | 207 (99.5%) | 206 (99.0%) |
| Also the judge's first choice | 194 (93.3%) | 188 (90.4%) |
| Accepted sacrifices found, all | 70 of 115 | 70 of 115 |
| Outside winning positions | 33 of 44 | 36 of 44 |
| Winning, only the sacrifice wins | 25 of 25 | 25 of 25 |
| Winning, another move also wins | 12 of 46 | 9 of 46 |

The total is the same, but the moves are not. With the same detector rules, 27 awards appeared and 26 disappeared in the 996 games both runs finished. The judge supports 25 of the new ones and 25 of the lost ones. These are close decisions that either answer could defend. The fix makes the app consistent. It does not make it measurably more accurate.

One measure got slightly worse. The judge's own first choice matched 93.2% of awards before and 90.4% now, a drop of 2.9 points (95% interval 0.2 to 5.8, resampling whole games). Support stayed level: a drop of 0.5 points, interval −2.2 to +1.1. So the extra awards are sound moves, but a little more often the second-best one.

Unsupported awards: [5VQLYUyX 31...Qe1+](https://lichess.org/5VQLYUyX#61), which loses 81 centipawns while staying at +8.73, and [7Q5ExwpI 9.Nxd5](https://lichess.org/7Q5ExwpI#16), which loses 38. `Cl9l1KE7` and `ZnDvFkLr` timed out twice and are unresolved.

## Why the detector change was removed

It had two parts, and it was adopted after passing its rule on the old kind of review. Under consistent grading:

- **It added one award in the 1,000 games, and that award breaks the rule.** In [0W7Swerk](https://lichess.org/0W7Swerk#70), 36.Reg3 was praised although 36.cxd4 wins just as well (+4.32) without that sacrifice. The rule allows no added award with an independent win the detector missed.
- **On the 90 earlier cases it added only kW9r55NR 20...Rxh4**, which was already the borderline one.
- **eFdYjlig 22.Rd5 no longer needs it.** The handed-over detector awards it once the engine starts clean. The review's memory was what hid it.

The change stays in `scripts/comparison/candidate` with its six tests, for anyone who wants to continue. The app's detector files are again identical to the handoff.

## Limits

These games were not unseen any more, so this is a new measurement and not a fresh test. Judge support is engine agreement, not human judgement.
