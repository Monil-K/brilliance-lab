# Future Paths results

> **Rechecked on the final code.** After these runs the detector change was [removed](../consistency/README.md). The 320 planned positions were run again without Maia (`final-ordinary`, `final-tactical`) and gave the same suggestions. In the extra check below, one immediate suggestion disappeared (4UqFadNO 40.Nxc2), so 145 of 172 became 144 of 172. The second question gave identical answers.

26 December 2026. The [plan](PLAN.md) was committed before the fresh runs. The planner was not changed. Suggestions were checked by full-network Stockfish 18 at depth 19.

**Outcome: what the coach suggests is sound, but it suggests very little.** On 200 ordinary positions it suggested nothing. Maia made no difference to any suggestion.

## Planned runs

Each root ran engine-only and Maia-assisted, creativity 50, 20-centipawn budget. Results were identical in both modes, so each count below applies to both.

| Positions | Roots | Immediate sacrifice | Setup path | No suggestion | Over budget | Survives best defence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fresh, ordinary | 200 | 0 | 0 | 200 | 0 | none shown |
| Fresh, just after an opponent error | 120 | 4 | 3 | 113 | 0 of 7 | 3 of 3 |
| January, just after an opponent error | 80 | 3 | 1 | 76 | 0 of 4 | 1 of 1 |

- With 0 of 200, the true rate on ordinary positions could still be as high as about 1.8%.
- No engine errors, and Maia answered every request.
- Three immediate suggestions in the fresh tactical group were also the move the player chose. No player chose one of the three setups, so there are no real replies to score.
- Rejections, fresh ordinary, engine mode: 241 setups had no verified target and 121 scored too low to examine. A position can have several.
- Typical time was 1 to 2 seconds a position and 95% finished within 15 seconds. Two ordinary positions show about 470 seconds because the Mac slept from 13:31 to 13:39. These were measured with several searches running at once.

### The three fresh setups

| Position | Suggested line | Judge |
| --- | --- | --- |
| [zrnC20ma](https://lichess.org/zrnC20ma#28) | 15.Nxe5 Bxe5 16.Nxb5 | No loss, reply is the best defence |
| [V24xhDA6](https://lichess.org/V24xhDA6#12) | 7.Nxg7+ Kf8 8.Nh5 | No loss, reply is the best defence |
| [c4rQ6k55](https://lichess.org/c4rQ6k55#13) | 7...Bd7 8.Qb4 Nd3+ | No loss, reply is the best defence |

Engine agreement says these lines are sound. Nobody has judged whether they are brilliant or useful to a learner.

## The four earlier January routes

| Route | Now | Why |
| --- | --- | --- |
| iSjpt213, 11.dxe4 dxe4 12.Nxe4 | Still suggested | |
| NQQYI2fx, 23.Qg3+ Kf8 24.Ng6+ | Dropped | 24.Bf5 also wins |
| Elvctwpw, 23...e3+ 24.Rxe3 Rxc2+ | Dropped | White cannot take the rook on c2, so nothing is sacrificed. The engine's defence is also 24.Kd1 |
| CHs01lK8, 14.Bh7+ Kh8 15.Nxe5 | Dropped | A strong move, but the detector finds no sacrifice in it |

The over-budget **Nb5** (FTXRGHsh) is no longer suggested. The handed-over detector gives [the same verdicts on these targets](january-targets-result.json), so the February rules caused this, not the new fix. I think all three removals are right.

## Extra check: does it miss real chances?

This was added after the planned runs and is exploratory. The 172 positions were picked because the fresh game contains a supported Brilliant award there (the first in each game). Engine-only mode.

| Question | Result |
| --- | --- |
| At the moment of the sacrifice, does the coach suggest that move? | 145 of 172 (84%). 24 no suggestion, 2 a different sacrifice, 1 engine timeout |
| Two half-moves earlier, does it show the line that was played? | 22 of 172 (13%). 3 other setups, 15 an immediate sacrifice, 131 nothing, 1 timeout |

The second number looks low, but most of these chances only appeared because the opponent went wrong, and the coach assumes good defence. Among the 31 positions where it examined the player's setup and the opponent's reply was the engine's defence, it showed the full line in 22. In 58 it never examined the player's setup. All 187 suggestions in this check stayed within budget, and 24 of the 25 setups hold up against the best defence. The other one (HEjBQakh, 33...Ka7) works only against a weaker reply.

So the planner is limited mainly by how few setups it examines and by ignoring likely human mistakes. The second is the job Maia was meant to do. A human-dependent route currently needs a setup score of at least 45, at least 50% predicted probability and an expected score of 55, and no fresh position met all three.

## Limits

- Seven fresh suggestions are too few to estimate precision.
- The tactical groups were selected after large errors. Do not combine them with the ordinary group.
- `scripts/validation/paths.mjs` gained support for a list of positions after the planned runs. Their recorded identity matches the version in commit "Freeze the Future Paths evaluation plan".
