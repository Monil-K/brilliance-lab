# Fresh-game results

> **Superseded.** These numbers describe whole-game reviews before grading was made consistent. The candidate below was adopted and later removed. See [the rerun](../consistency/README.md).

26 December 2026. The [plan and adoption rule](PLAN.md) were committed before any result was read. Numbers come from [results.json](results.json).

**Outcome: all five adoption conditions hold.** The change is safe on these games. It added 2 awards in 69,050 moves, so this run does not show a real gain in coverage.

| | Frozen detector | Candidate |
| --- | --- | --- |
| Brilliant awards | 208 | 210 |
| Awards per 1,000 moves | 3.01 | 3.04 |
| Supported by the depth-19 judge | 207 of 208 (99.5%) | 209 of 210 (99.5%) |
| Also the judge's first choice | 194 of 208 (93.3%) | 196 of 210 (93.3%) |
| Accepted sacrifices found, all | 70 of 115 (60.9%) | 71 of 115 (61.7%) |
| Outside winning positions | 33 of 44 (75.0%) | 34 of 44 (77.3%) |
| Winning, only the sacrifice wins | 25 of 25 | 25 of 25 |
| Winning, another move also wins | 12 of 46 (26.1%) | 12 of 46 (26.1%) |

The 95% interval for the change in overall coverage is 0 to 2.9 points. Engine support means another Stockfish agrees that the move is sound. It is not expert agreement that the move is brilliant.

## Adoption rule

| Condition | Result |
| --- | --- |
| Every added award is supported at depth 19 | Yes, 2 of 2, both with no loss |
| No added award in a winning position has an independent win the candidate missed | Yes, but close. See 40.Nxc2 below |
| No award removed | Yes |
| Awards rise by at most 10% | Yes, 1.0% |
| Extra engine time at most 3% | Yes, 9 seconds on 260 minutes |

## The two added awards

- **[4UqFadNO](https://lichess.org/4UqFadNO#78), 40.Nxc2.** White gives a knight for the c2 pawn, then 41.Rf2 trades one pair of rooks and leaves White with a rook against a knight and two pawns. The judge scores it +4.54. The next best move is 40.Rf8+ at +4.06, which plays the same Nxc2 one move later. Without that move the best alternative, 40.Na2, scores +2.64 ([saved search](judge-independent.jsonl)). That is just under the +3.00 line the detector treats as winning, so a reviewer could fairly disagree.
- **[LRTTsbQd](https://lichess.org/LRTTsbQd#55), 28...Rhf8.** Black offers a rook in an equal position. 28...Bg6 is equally good at 0.00.

## Limits

- 998 of 1,000 games finished. `Nvz16bTK` and `xqlyRoG6` hit the engine time limit twice and are unresolved. They are not counted as negatives.
- 18 attempts failed in total. Twelve were caused by the Mac sleeping. All but the two games above finished on retry.
- One award from both detectors is not supported: [slYKHsAT](https://lichess.org/slYKHsAT#80), 41.Bc5, which loses 132 centipawns while staying at +5.38.
- [Overlap](overlap.json): 5,604 of 69,168 moves (8.1%) also occur in the earlier samples, nearly all in the first ten plies. Two awards are shared opening traps at ply 7. Neither is an added award.
- The timings include periods when the Mac was asleep or busy. Do not use them as app speed.
- Coverage is measured on accepted sacrifices chosen by a rule, not by people. Quiet and declined sacrifices are not covered.
