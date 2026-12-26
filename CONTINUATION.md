# Continuation note

26 December 2026. Read this after [HANDOFF.md](HANDOFF.md), which describes the project before this work. Status is still **NOT_PRODUCTION_READY**: no human expert has judged any label.

## What changed

| | |
| --- | --- |
| Detector | [src/lib/sacrifice.ts](src/lib/sacrifice.ts), [src/lib/candidateEvidence.ts](src/lib/candidateEvidence.ts) |
| New tests | [src/lib/sacrifice.test.ts](src/lib/sacrifice.test.ts), 6 tests |
| Research tools | `scripts/diagnosis`, `scripts/comparison/{frozen,candidate,paired.mjs,changes.mjs}`, `scripts/validation` |
| Evidence | `benchmarks/runs/{miss-audit,candidate-dev,fresh,paths,app-replay}` |

The planner, thresholds, depths and interface are unchanged. Archived runs were not edited.

1. A capture that gives up a more valuable piece no longer cancels a real offer. Example: eFdYjlig 22.Rd5, where the queen could take the rook only by losing itself.
2. A rival win that only replays the same sacrifice later no longer counts as another way to win. Example: kW9r55NR 20...Rxh4. This is skipped when the sacrifice wins its material straight back.

## What was found

- **[The 43 misses](benchmarks/runs/miss-audit/README.md).** Most rejections were right. In 36 of the 38 winning positions another move won independently. Two of the 43 were worth recovering, and both now are.
- **[1,000 new games](benchmarks/runs/fresh/README.md).** 208 awards became 210, none removed, all five conditions set beforehand held. This shows the fix is safe. It does not show a real gain in coverage.
- **[Future Paths](benchmarks/runs/paths/README.md).** All 7 suggestions on 320 new positions were sound. None came from the 200 ordinary positions, and Maia changed nothing.

## Checks on the final code

| Check | Result |
| --- | --- |
| Build, lint, benchmark schema | Pass |
| Unit tests | 112 of 112 |
| Pipeline tests | 30 of 30 |
| Maia service tests | 5 of 5 |
| Browser tests | 18 of 18, plus 4 of 4 with the real Maia model |
| Four real games graded in the app | [As expected](benchmarks/runs/app-replay/labels.json) |
| Readiness report | NOT_PRODUCTION_READY |

## Open questions, in the order I would take them

1. **Get human labels.** Every accuracy figure here is engine agreement. The blind review packets are ready and unlabelled. This matters more than more engine tuning.
2. **Should tactics that win the piece straight back count as brilliant?** Of 158 February awards, 26 do this, such as Nh6+ gxh6 Qxd7. Reviewers should decide before the rule changes.
3. **Make Future Paths useful in ordinary positions.** It examines few setups and assumes perfect defence. A clearly marked "if they go wrong" suggestion, using Maia, is the most promising direction. Use new positions to test it.
4. **8ZwLaUqo 67.Rxe2**, the only move that draws, is still missed. The detector has no rule for sacrifices that save a draw.
5. **Slow positions.** Nvz16bTK and xqlyRoG6 hit the engine time limit twice. xfcjrMjQ from the handoff was not profiled.
6. **Small display problem.** On a brilliant move, the engine line in the feedback card is squeezed into a narrow column.

## Practical notes

- Do not edit `src/lib`, `scripts/comparison` or the runner while a paired run is active. It checks for changes and stops.
- Because the fix is now in `src/lib`, the saved paired runs cannot be resumed from this commit. Check out the commit "Save the 1,000-game validation and final 90-case recheck" to do that.
- Keep the Mac awake for long runs. Sleep caused 12 of the 18 failed attempts in the fresh run.
