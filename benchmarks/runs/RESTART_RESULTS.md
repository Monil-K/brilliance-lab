# Brilliance Lab restart results

**21 December 2026 · Development build based on 8018b6c · Research preview**

The coach can demonstrate a three-move opportunity. It also passes over promising, ordinary-looking setup moves. The most informative miss was **Nxc6 b3 a2+**. Stockfish agreed with the setup and reply at three depths. The coach rejected Nxc6 before examining the reply because it scored 39 against a cutoff of 45.

[App results](verified-maia/summary.json) · [Individual observations](verified-maia/observations.jsonl) · [Engine-only comparison](verified-engine/summary.json) · [Follow-up probes](verified-maia/targets.json) · [Stress results](restart-stress.json)

## What the app found

All 208 development cases completed. No search failed or reported a Maia fallback. Stockfish 18 Lite ran in Chromium on Apple silicon. The settings were 1500 for both players, creativity 50 and a 20-centipawn setup budget. The classifier screens at depth 12 and checks promising moves at 15 and 18. These are reused development positions. Puzzle solutions establish a reference move, while human judgments of brilliance remain pending.

| Task | Observed result | Interpretation |
| --- | --- | --- |
| Supplied annotated moves | 2 of 8 provisionally positive moves flagged, 0 of 100 provisional negatives flagged | The detector is selective. The annotations are an imperfect proxy for brilliance. These are individual moves, not 108 games. |
| Supplied puzzle moves | 22 of 60 unique moves flagged, 3 withheld after depth disagreement | Coverage was 8 sacrifices, 4 endgames, 3 strategic, 3 forcing, 2 quiet and 2 defensive moves, among 10 per category. The categories come from earlier sampling. |
| Search without a supplied move | Found Rxe7+ in the Evergreen game, no alert in the other 9 positions | One positive and nine controls are useful for regressions. There are zero locked positive path cases. |
| Multi-move puzzles | 1 explicit future path, 11 immediate candidates, 18 searches with no recommendation | The explicit route was **Qf7+ Kh7 Rf6** in 006XF. The 30 puzzles were selected by length, with no reviewer judgment that a path should exist. |

All 12 recommended first moves in the multi-move sample matched the puzzle solution. Ten of the eleven immediate recommendations included the reference first three half-moves in the displayed engine line. Only the one explicit setup received separate path verification. Neither 12/12 nor 1/30 estimates real-world accuracy. The search sees the starting board alone. The benchmark records solutions outside the search code.

To replay 006XF, open this position as White and enable coaching.

```
r5kr/pp1qb1p1/2p4p/3pP2Q/3Pb3/2P1B3/PP4PP/R4RK1 w - - 2 18
```

## Where the ideas disappeared

After freezing the search output, the diagnostic supplied each puzzle's first two half-moves and graded the specified third. Nine targets passed. This measures recognition with the answer supplied. It cannot serve as a discovery test.

| Count | What happened |
| --- | --- |
| 1 | The coach explicitly recommended the complete path. |
| 5 | The first move qualified immediately. The engine preview contained the line, and the coach stopped before separately confirming the target. |
| 1 | In 006NL, Nxc6 scored 39. An independent fresh worker found zero setup loss and b3 as best defense at depths 12, 15 and 18. |
| 1 | In 009zS, Bxe2 scored 41. The defense changed between depths 12 and 15. The deeper checks both preferred Kxe2. |
| 1 | In 006i7, the engine preferred an alternative to Rxa8 at depths 12 and 18. The puzzle reply alone gives insufficient support for a recommendation. |

For the annotated moves, **Rxh3+** and **Bxf4** passed. **Nxg6** failed the quick screen but passed both deeper checks when tested directly. **Bxh7+** lost 26 centipawns at depth 18 against the 25-centipawn limit. **Rxe5** lacked sacrifice evidence at depth 15. Three more failed both deeper checks. This small sample guided diagnosis only. No thresholds were tuned to its answers.

The first development run produced a false path in the closed pawn structure after d4 cxd4 Nxd4. A later equal exchange had counted as a sacrifice. The repaired verifier suppressed this case. Two deep searches timed out in that first run. A longer deadline for individual deep searches let the final run finish. The median multi-move search took 2.28 seconds and the slowest took 87.33 seconds. Concurrent local tests affected timing.

Maia enabled and disabled produced the same recommendation type and first move, including abstentions, on all 40 shared boards. Two searches flagged instability with Maia and one without it. No observed human replies were available for calibration.

## Verification and remaining limits

- The local build, lint, manifest check and 146 tests passed. The tests comprise 91 Vitest cases, 30 pipeline cases, 5 Python service tests and 20 browser workflows including 4 with real Maia. Hosted CI has yet to run.
- The synthetic stress suite passed 50,000 checks on 10,000 samples, with 3,808 unique opening positions and no endgames. The separate hardening and coverage checks passed on existing artifacts.
- Release checks remain blocked. Only 2 of 9 default readiness gates passed. The canonical engine observations predate this revision. The command ledger has no complete clean-revision run. The blank reviewer packet promoted 0 of 1,100 cases. The review metrics, release assessment and evidence checks correctly withheld approval.
- No independently judged holdout, player-game alert rate, human reply calibration or learning study is available. Claims about precision, recall and future-path safety must wait. The [protocol](../../ACCURACY_PROTOCOL.md) describes how to collect that evidence.

## Next experiment

Keep the setup safety budget fixed. Test the engine's best setup even when its creativity score falls below 45. Compare extra verified paths, false alerts and latency against this baseline on new games. Separately test a deeper second pass for borderline offers like Nxg6 and verify a third move after immediate recommendations. Do not count post-hoc recoveries as new successes.

## Reproduction

Follow the [setup instructions](../../README.md). Start Maia and wait for its ready state. Use fresh output directories on each run. The saved [run settings](verified-maia/run.json) include the Git base and a content fingerprint of the selected cases, analysis code and assets. These are local working-tree measurements. The older restart-maia and restart-engine runs preceded the final setup-cost correction and diagnostics.

```bash
npm run measure:app -- benchmarks/runs/repeat-maia
node scripts/diagnose-targets.mjs benchmarks/runs/repeat-maia
ENGINE_ONLY=1 TASK=path,discovery npm run measure:app -- benchmarks/runs/repeat-engine
npm run stress:large:check -- --out=benchmarks/runs/repeat-stress.json
```

For blinded review, supply a separate predictions file as the fifth argument to `npm run review:metrics -- PACK A B OUTPUT PREDICTIONS`. It must include a revision, a task of classification or path, and one prediction per record with recordId, fen, move and predictedBrilliant. The frozen review packet stays unchanged.
