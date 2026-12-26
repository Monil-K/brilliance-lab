# Continuation note

26 December 2026. Read this after [HANDOFF.md](HANDOFF.md), which describes the project before this work. Status is still **NOT_PRODUCTION_READY**: no human expert has judged any label.

## What changed

| | |
| --- | --- |
| Same grade everywhere | [src/reviewEngine.ts](src/reviewEngine.ts), [src/lib/stockfish.ts](src/lib/stockfish.ts), [src/App.tsx](src/App.tsx) clear the engine before every graded move |
| Safer imports | [src/lib/game.ts](src/lib/game.ts) rejects impossible positions and PGNs without moves, and keeps the current game. All 136,990 positions from the saved real games still load |
| Reviews that keep going | A move Stockfish cannot finish is marked **Not finished**, never graded. The rest of the game is still reviewed, and **Analyze game** retries only the missing moves |
| Display | [src/App.css](src/App.css) lets the engine line use the full card width |
| Research tools | `scripts/diagnosis`, `scripts/comparison/{frozen,candidate,paired.mjs,changes.mjs}`, `scripts/validation` |
| Evidence | `benchmarks/runs/{miss-audit,candidate-dev,fresh,consistency,paths,app-replay}` |

The detector, planner, thresholds and depths are identical to the handoff. Archived runs were not edited.

## What was found

- **[Two grades for one move](benchmarks/runs/consistency/README.md).** Another agent's audit found it. Whole-game reviews kept Stockfish's memory, which changed close verdicts. Fixed, and 262 of 262 checked moves now agree.
- **A second audit** (of commit 10266e1) agreed that grades are now consistent: 90 of 90 when it regraded them itself. It also found four kinds of impossible position that still loaded, and that one stalled move stopped a whole review. Both are fixed. Its 1,000-game figures reuse this project's own run, so they are not a second measurement.
- **[The 43 misses](benchmarks/runs/miss-audit/README.md).** Most rejections were right. In 36 of the 38 winning positions another move won independently.
- **A detector change was tried and removed.** It passed its rule on [1,000 new games](benchmarks/runs/fresh/README.md) under the old grading, then failed it in the consistent rerun by praising 0W7Swerk 36.Reg3. eFdYjlig 22.Rd5 is awarded without it. kW9r55NR 20...Rxh4 is missed again, and it was borderline.
- **[Future Paths](benchmarks/runs/paths/README.md).** Suggestions were sound, but none came from 200 ordinary positions, and Maia changed nothing.

## Checks on the final code

| Check | Result |
| --- | --- |
| Build, lint, benchmark schema | Pass |
| Unit tests | 112 of 112 |
| Pipeline tests | 30 of 30 |
| Maia service tests | 5 of 5 |
| Browser tests | 21 of 21, plus 4 of 4 with the real Maia model |
| The two games that used to stop, reviewed in the app | [Every move graded](benchmarks/runs/consistency/slow-games.json) |
| 13 real moves graded both ways in the app | [All agree](benchmarks/runs/consistency/app-final.json) |
| Readiness report | NOT_PRODUCTION_READY |

## Open questions, in the order I would take them

1. **Get human labels.** Every accuracy figure here is engine agreement. The blind review packets are ready and unlabelled. This matters more than more engine tuning.
2. **Should tactics that win the piece straight back count as brilliant?** Of 158 February awards, 26 do this, such as Nh6+ gxh6 Qxd7. Reviewers should decide before the rule changes.
3. **Make Future Paths useful in ordinary positions.** It examines few setups and assumes perfect defence. A clearly marked "if they go wrong" suggestion, using Maia, is the most promising direction. Use new positions to test it.
4. **Sacrifices that save a draw** have no rule of their own. 8ZwLaUqo 67.Rxe2 is now awarded, but only because it passes the general one.
5. **Slow positions.** Cl9l1KE7 and ZnDvFkLr hit the engine time limit twice in the last run, Nvz16bTK and xqlyRoG6 in the one before. Each move now gets its own retry, and Cl9l1KE7 and ZnDvFkLr finished in the app in one try each. The searches are still slow, so a loaded computer can leave a move unfinished. xfcjrMjQ from the handoff was not profiled.
6. **Close verdicts.** Some moves sit near a threshold and flip with small search differences, such as wZ9x3mcc 28...Rxd3. The app could say that a verdict is close.

## Practical notes

- Do not edit `src/lib`, `scripts/comparison` or the runner while a paired run is active. It checks for changes and stops.
- Saved runs refuse to resume after `src/lib` changes. Check out the commit named in their folder's notes, or start a new folder.
- Results from before the grading fix describe whole-game reviews with memory. Do not mix them with later ones.
- Keep the Mac awake for long runs. Sleep caused 12 of the 18 failed attempts in the fresh run.
