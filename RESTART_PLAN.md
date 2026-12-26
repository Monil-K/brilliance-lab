# Brilliance Lab restart plan

Proposed 21 December 2026 · Starting revision `8018b6c` · [Accuracy protocol](./ACCURACY_PROTOCOL.md) · [Original roadmap](./ROADMAP.md)

**First release goal.** A player imports a completed game, finds one missed idea, tries it on the board, sees how the opponent could resist, and returns to the original game. If the search cannot support a claim, the player should know why.

The first decision is whether a given lesson deserves the player's trust. The second is whether the lesson helps the player find a related idea next time. Measure both before expanding to longer paths, more engines or public rankings.

## What is known

| Evidence | What it establishes |
| --- | --- |
| Previous clean-copy audit on Apple silicon | Build, lint and 124 existing tests passed, including 15 browser workflows. The old installed dependencies in this checkout still require repair. |
| [Release checker](./scripts/production-readiness.mjs) | Two of seven checks pass. The ten locked cases contain one immediate positive, nine negatives and no future-path positive. |
| [Saved coverage](./benchmarks/COVERAGE_BENCHMARK.md) | 132 of 300 category entries triggered the detector. Counting puzzle IDs once gives 97 of 230. Neither figure measures human agreement. |
| [Expert review](./benchmarks/review/human-review/metrics.json) | Zero of 1,100 cases promoted. Scoring, sampling and identifier issues need repair before using reviewer time. |

**Actual detector precision, discovery recall and future-path success are unknown.** Keep the old data for regression testing. Use new unseen positions for public claims.

## Working schedule

These are planning estimates for one developer. Each milestone depends on its tests passing. Re-estimate after the first clean run.

| Effort | Milestone | Decision |
| --- | --- | --- |
| 3–5 working days | Environment, game replacement and worker recovery | Can we replay and cancel reliably on the target Mac? |
| 5–8 more days | Maia, board history, shared verification and planner correctness | Can every displayed line be reproduced from the correct game? |
| 4–7 more days | Measurement repairs, common app runner and pilot datasets | Can we score all three tasks without leaking answers? |
| 3–5 more days plus reviewer availability | First report, manual review of errors and compute profile | Which single change would prevent the most wrong or missed lessons? |
| One week per selected experiment | Compare against the repaired baseline, then keep or revert | Does the change improve useful lessons at the same safety and compute budget? |

The first 100 pilot positions need 200 independent judgments. At an assumed 5–10 minutes each, budget roughly 17–33 reviewer-hours before disagreements and the separate game sample. Time the first ten positions to revise that estimate. Reviewers can begin on the frozen rubric while the runner is being verified. Without reviewers, continue technical checks and leave human accuracy unreported.

## Implementation order

Each row should be a reviewable change with a regression test. Finish repairs before optimizing. Record the starting behavior on fixed development cases before any change that can alter a verdict. Keep code, judge settings and results versioned together.

| Order | Work | Acceptance test |
| --- | --- | --- |
| 0. Reproduce | Preserve current Git history and ignored weights. Install the locked Node packages for this Mac, rebuild the Python environment with 3.11 and install the matching Playwright Chromium. Document a clean setup, separate optional Maia tests and run the same checks in CI. | A fresh checkout builds, lints and runs the core app offline after setup. All existing suites pass with their dependencies. A real HTTP prediction returns valid legal moves in the Maia suite. An unavailable service exercises fallback separately. |
| 1. Stop stale results | In [App.tsx](./src/App.tsx), give imports and searches identities. Invalidate on game replacement, branch change, side, rating, creativity or coach mode as appropriate. Cancel obsolete work and guard every late write, including errors, arrows and loading state. | Turn coaching off. Analyze `1. e4 e5 2. Nf3 Nc6 3. Bb5`, immediately replace with `1. f3 e5 2. g4`. No old label may appear. Fresh review grades g4 a blunder. Repeat with equal-length games and delayed responses. |
| 2. Recover from failure | In [stockfish.ts](./src/lib/stockfish.ts), time out startup as well as search. Reject on load failure, cancellation and destruction. Discard or restart workers after timeouts so late engine lines cannot complete new searches. | Block worker JS and WASM separately, cancel before ready, simulate a late best move and retry. Cancel releases the UI immediately. A failed startup becomes an actionable error within 10 seconds. |
| 3. Fix Maia and disclosures | Serialize first load in [app.py](./services/maia/app.py), expose warming and ready states and validate requests and responses. The audit saw two loads and a 33-second cold request against an 8-second client timeout. Keep Stockfish available during warmup. Explain the position and ratings sent to the configured API. Provide an engine-only switch. | Concurrent cold requests load one model. Bad, slow, overloaded and offline responses leave a usable board. Engine-only mode sends zero prediction requests. No percentage appears on fallback. |
| 4. Preserve chess state | In [game.ts](./src/lib/game.ts) and the board, retain initial turn, fullmove number, position history and legal promotions. Carry repetition history into review and planning. Separate mate scores from pawn loss. Synchronize displayed FEN, side and coach status. | Cover Black to move on move 34, castling, en passant, all promotions, repetition and terminal draws. Test both colors, forced mate for and against, and mobile controls. |
| 5. Unify verification | Extract one move analyzer for live play, whole games and planner targets. Keep quick depth 10–11 feedback provisional. Start confirmation at depths 15 and 18, record achieved depths and legal lines, flag disagreement. Keep the existing sacrifice and non-sacrifice safeguards. | Puzzle 001aK, move f1e2, missed at 11 and passed at 12 and 15 in the audit. Replay it in every entry point. Equal evidence must yield equal verdicts. An unfinished confirmation cannot silently become a rejection or a Brilliant label. |
| 6. Repair path selection | In [planner.ts](./src/lib/planner.ts) and App.tsx, remove the shortlist bonus for losing evaluation, use the verifier's final assessment, evaluate eligibility for every setup before ranking and retain the strongest defense even when reply limits bind. Separate human forecasts from defensive checks. | Pass both [planner regressions](./ACCURACY_PROTOCOL.md#planner-regressions). Exercise a real positive route, an immediate-only tactic, a tempting refuted setup and a position with no opportunity end to end. |
| 7. Repair measurement | Preserve the frozen packet. Fix identifier collisions, stale observations, move matching, depth consistency, incomplete runs, leakage and misleading green reports according to the [protocol](./ACCURACY_PROTOCOL.md). | Deliberately corrupt each input in tests. No invalid run can satisfy readiness. The blank packet still promotes zero cases. The release checker must remain red while required evidence is absent. |

**First patch.** Restore the native environment and add a deterministic failing game-replacement test using a controlled worker. Fix the race, then rerun that test with real Stockfish. Keep scoring unchanged in this patch. This gives us a trusted board before we start interpreting its verdicts.

## Design decisions

Keep React, TypeScript, chess.js, browser Stockfish and the optional local Maia service. Split the 673-line App component incrementally. Use the same implementation in the app and evaluation runner.

| Boundary | Responsibility |
| --- | --- |
| Game session | Preserve the original PGN as an immutable main line. Store alternate lines by parent position and move. Allow undo, return to game and side-by-side comparison. |
| Analysis coordinator | Own job IDs, cancellation, queue priority, deadlines and bounded caches. Prioritize the selected board over background review. Include game history, search settings, engine version and requested move in cache identity. |
| Engine adapter | Return a typed score from the original mover's perspective, actual depth, nodes, alternatives, legal principal variation and status. A principal variation is the engine's predicted line. |
| Detector | Compare candidate and alternatives with equal search budgets. Return the move, verdict, evidence, failure reason and uncertainty. Give the same move the same objective verdict across user ratings. |
| Path coach | Evaluate setup safety, defensive replies and opportunity branches separately. Replan when the actual opponent move differs. Never reuse a target from a discarded branch. |
| Review interface | Show played move, alternative, best defense, tactical point and any dependency on a particular reply. Generate explanations from recorded lines. Never invent a reason when evidence is missing. |

### Detector policy

1. Check legality, game outcome and opening context. Keep book status separate from objective quality. A routine recapture, check or mate alone earns no creativity award.
2. Compare the move to the engine best and plausible alternatives. Use the existing 25-centipawn soundness ceiling and 8-centipawn exact-best threshold as starting settings to evaluate. A centipawn is one hundredth of a pawn. Mate and known game outcomes take priority.
3. Test the idea. For a sacrifice, examine acceptance, refusal and best defense, track the material actually surrendered and show the compensation. For a quiet move, identify the threat and demonstrate what changes if the player omits it. For a defensive move, show the opponent's threat and why natural alternatives fail.
4. Use Maia as supporting evidence of difficulty. A rare move gets no automatic credit. Keep the current hand-tuned score as a ranking feature until experiments establish its value.
5. During research, use **Brilliance candidate**, **Strong move**, **Unsound idea** or **Analysis incomplete**. Keep ordinary move-quality labels. Reserve **Brilliant** for categories meeting the independent release standard. Show the concrete continuation before a numerical score.

### Path policy

Start with three half-moves, the setup, the opponent's reply and the target. Evaluate setup quality against best defense even when that defense looks unlikely. Require a sound target under its own best defense. Start with a 20-centipawn setup budget. Compare 10, 20 and 30 on development games. Creativity should broaden the search within the selected budget. Never permit loss of a known win, a draw becoming a loss, or a new forced mate against the player.

Keep two separate reply lists. Defense includes engine choices, checks, captures, threats and relevant quiet refutations. Human replies use Maia's original probabilities for the correct side and rating. A reply can belong to both lists. Verify several target moves after each important reply. Missing model probability stays unknown. Show examples without odds until calibration passes.

| Description shown | Required evidence |
| --- | --- |
| Survives best defense | The idea still works against the strongest defense found. Show that defense and the search limits. |
| Depends on this reply | A specific plausible reply enables the tactic. Show the move that avoids it and the safe continuation for the player. |
| Training trap | A substantial opponent mistake is required. Keep it in a separate exercise, outside recommended setup moves. |
| Forced | Reserve for an exact result or exhaustive relevant legal reply coverage with checked continuations. |
| No route found / incomplete | Distinguish a completed search without an eligible route from missing analysis. |

## Experiments after repair

First run the repaired baseline unchanged. Log every missed opportunity by where it disappeared, including candidate generation, shortlisting, soundness, continuation search, verification and display. Fix the largest measured source of errors first.

| Experiment | Compare at equal engine node budget | Keep only if |
| --- | --- | --- |
| Candidate generation | Current forced searches against MultiPV top 3 or 5 plus tactical and quiet candidates. Retain the played move and baseline best move. | More expert moves reach confirmation without worse false labels or unacceptable latency. |
| Confirmation | Fixed depth against extra search for unstable or borderline lines. Use deeper offline checks for adjudication. | Fewer verdict reversals and unsafe recommendations at comparable runtime. |
| Path quality | Engine best only, several safe alternatives without Maia, then several with Maia. Compare one versus three targets per reply. | More independently accepted opportunities per 100 games at the same safety and display budget. |
| Motifs | Add one family at a time, starting with quiet tactics and defense. Pair each new positive with a superficially similar failure. | Improvement persists on unseen games and simulated proof removal still rejects the move. |
| Performance | Reuse workers, cache identical searches and schedule deep work in the background. | Same replayable verdicts, lower median and 95th-percentile latency on desktop and mobile. |

Profile before picking hard time limits. Initial usability goals are an interactive board throughout, quick feedback within two seconds and a first confirmed lesson within 15 seconds for 95% of sampled desktop positions on the reference machine. Report cold and warm runs separately. Show pending work and allow cancellation. Defer five-half-move paths, a second engine and a new Maia model until an experiment identifies a specific gap. Evaluate exact endgame tablebases separately before making exact endgame claims.

## Rollout and community

1. **Internal baseline.** Run the repair suite, compare old and repaired policies on the same development cases and publish a local failure list. Review the largest errors by hand. No accuracy headline yet.
2. **Coach pilot.** Two independent reviewers try the rubric on the pilot sets. Record disagreement, time per case and confusing explanations. Revise the rubric before locking new test sets. Never promote pilot positions into the final holdout.
3. **Private player test.** Invite 10–20 volunteers across rating bands after the safety checks pass. Each imports a completed game, predicts a move before the reveal, tests the strongest reply and returns to the original game. A week later, test a different position with the same idea. Compare against ordinary best-move review with randomized order. Measure completion, transfer, repeat use and incorrect explanations. Treat this as usability evidence.
4. **Public beta.** Release only validated features. A weak path result can stay experimental while game review ships. Offer an opt-in shareable puzzle with the answer hidden, a replayable defense and a way to challenge the verdict. Strip player names and metadata by default. Keep games local unless the user explicitly shares them. No live rated-game assistance.
5. **Build credibility.** Publish the rubric, versioned results, uncertainty, known misses and a small public challenge set separate from the holdout. Invite clubs and coaches to submit counterexamples with permission. Track corrected errors and repeat learning sessions.

Before hosting, check redistribution terms for the engine, model and datasets, configure the production API route and resource limits, and exclude private review keys and game data from deployment. Keep a fallback to engine-only review and a switch to withdraw individual verdict categories.

**Decision at each milestone.** Keep a feature only when its measured learning value or accuracy improves without compromising safety. The first community demo should show a player finding an idea in their own game and understanding the defense.
