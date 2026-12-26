# Continue Brilliance Lab from the attached ZIP

Act as the lead engineer and evaluation researcher for my existing chess training app. You have my permission to inspect the project, run it locally, edit the working copy, implement targeted fixes, and run tests and experiments. Work through the implementation and verification. Give me a short initial plan, then proceed without waiting for routine approvals. If you lack a tool, dataset, model, or permission, explain exactly what it affects and keep working on independent tasks.

## What I want players to experience

A player should be able to import a completed game, go back to any position, try a different legal move, immediately understand its quality as analysis completes, and explore what could happen next. A Brilliant label should feel rare, instructive, and deserved. Future Paths should teach players how to set up an opportunity, which defense matters, and whether the tactic depends on the opponent cooperating. Protect replay, branching, undo, feedback, cancellation, and engine-only operation throughout. This is a post-game learning tool.

My biggest question is whether we can recover genuinely exceptional sacrifices in winning positions without rewarding routine conversions again. Make this your first engineering task. After that, measure how the current detector affects Future Paths. Defer unrelated UI work, rewrites, deployment, and marketing.

## 1. Recover and verify the exact starting point

- Extract Brilliance-Lab-Handoff.zip into a new directory. Work inside brilliance-lab. Preserve an untouched copy. Read HANDOFF.md completely, especially sections 4–10, then read ACCURACY_PROTOCOL.md, benchmarks/runs/thousand/README.md, benchmarks/runs/thousand/METHOD.md and benchmarks/runs/player-games/README.md. Inspect the actual implementation, tests, package.json and handoff-evidence before editing.
- The ZIP includes important uncommitted and previously untracked work. It omits Git history, installed packages, Python environments and cached Maia weights. Do not restore the older Git commit over it. If a runner requires Git metadata, make a local baseline commit in the isolated copy and record its identity. Never publish the project, upload private mappings, or send review material to third parties.
- Verify HANDOFF_MANIFEST.sha256 before editing using shasum -a 256 -c HANDOFF_MANIFEST.sha256 on macOS or sha256sum -c HANDOFF_MANIFEST.sha256 on Linux. Run the following checks from the extracted root.

```sh
node scripts/comparison/report.mjs | cmp - benchmarks/runs/thousand/results.json
node scripts/report-player-games.mjs | cmp - benchmarks/runs/player-games/results.json
node scripts/comparison/export-sacrifices.mjs | cmp - benchmarks/runs/thousand/sacrifices.csv
```

These commands reproduce saved summaries. They do not rerun engine searches. Investigate any mismatch before using the affected evidence. Use npm ci --ignore-scripts in the fresh extract. Follow HANDOFF.md sections 1 and 8 for Node, Chromium, Python and optional Maia setup. Start the app, replay a recovered and a suppressed sacrifice, and establish which baseline checks pass locally. Keep archived runs immutable. Some scripts use fixed paths, so inspect their readers and writers and use isolated copies or new directories.

## 2. Understand where we stopped

The completed paired comparison covers 1,000 February 2024 Lichess games and 67,822 played moves. The pilot issued 1,087 alerts and the current detector issued 158. Full-network Stockfish 18 at depth 19 supported 156 of the 158 within 25 centipawns of best or preserving a winning mate. That 98.73% is engine agreement among alerts. Human brilliance precision and recall are unknown.

On the narrower diagnostic set of 90 qualifying accepted sacrifices, coverage changed from 43/90 to 47/90. Outside clearly winning positions it rose from 15/34 to 29/34. Inside them it fell from 28/56 to 18/56. The overall gain is uncertain. The dataset is a convenience sample and the reference excludes many types of sacrifices. Do not treat the 43 misses as 43 verified brilliant moves.

The historical run needed a recovery for xfcjrMjQ. Preserve its provenance. The 1,000-game study measured played moves only. Earlier Future Paths evidence consists of 100 ordinary roots and 80 separately selected tactical roots. Only four explicit routes appeared with the revised coach, all in the tactical group. We need new evidence for the current code.

## 3. Diagnose all 43 misses before changing the rule

1. Filter benchmarks/runs/thousand/sacrifices.csv for Revised alert = false. Reconcile 38 in clear wins and five outside, with 18 previously detected and 25 missed by both policies. Match case-sensitive game IDs and convert CSV ply to zero-based index. Restore full history from sample.json and validate the board and move.
2. Inspect paired/games.jsonl and audit.jsonl in the same run. Detailed decisions exist only for the union of alerts. Instrument a reproducible diagnostic replay for missing evidence. Keep historical decisions separate from fresh searches and flag any disagreement.
3. Write one row per miss with game ID, ply, move, position, winning status, screening score, candidate reason, depth checks, legal acceptance captures, recapture, net material investment, engine lines, best alternative and final rejection stage. Mark unexecuted stages explicitly. Separate direct observations from hypotheses.
4. Group causes and show counts and representative lines. Check for early screening, routine winning alternatives, unstable search, missing sacrifice evidence, incorrect material accounting and genuine evaluation loss. Explain which cases are worth recovering and which should stay suppressed. Save the diagnostic script, table and short findings in the project.

## 4. Implement and test the smallest defensible change

Freeze the current detector and its dependencies as the comparison baseline. First test whether a competing win that suppresses an award still wins at depth 18. Record the alternative line and why it wins. Use the diagnosis to decide whether this addresses a material cause. If the alternative is stable, explain what evidence would justify distinguishing exceptional play from an easy conversion. Do not assume that another win automatically makes a sacrifice ordinary.

Preserve the existing soundness limit, mate handling, legal capture and recapture checks, and depth safeguards. Do not loosen thresholds globally or special-case game IDs. Include these regression cases.

- BlKSRxxG, 26.Rxf5+ after 25...Ra7 — investigate a plausible suppressed sacrifice. Do not force a positive result.
- Uc67rR5N, Bxf3 — protect against a routine conversion earning Brilliant.
- N3tHdoym, 46...Rxh7 and w2FWfsdG, 14...Bxa2+ — investigate both deeper-engine disagreements.
- Retain recovered sacrifices, ordinary negative controls, forced replies, pins, promotions, mate transitions and timeout behavior.

Compare baseline and candidate on identical development positions. Include all 90 diagnostic cases and the wider set of alerts and negatives so new inflation is visible. Report added and removed alerts, engine support, coverage inside and outside clear wins, latency, retries and unresolved positions. Inspect the changed verdicts. Keep a weak or inconclusive variant opt-in and retain the existing default. A well-supported decision to reject a change is a useful result.

## 5. Validate on fresh games

After development, freeze the candidate, baseline, sampling plan, metrics and adoption criteria before inspecting fresh results. Aim for 1,000 additional eligible real-player games if data and compute permit. Exclude previous games by ID and move sequence, check position overlap, and report selection limits. Preserve source metadata, settings, versions, fingerprints and failures. Check that a new output directory actually uses the new sample.

Run both policies on identical histories and search budgets. Independently select sacrifice references and audit the union of alerts and reference cases with the stronger judge, following METHOD.md. Report denominators, alerts per 1,000 moves, games with alerts, exact best-move agreement, soundness, accepted-sacrifice coverage by winning status, and paired 95% intervals resampled by game. Show how many games completed. Keep failures and timeouts separate from negatives. If compute is limited, save resumable progress, give the exact continuation command and label partial results clearly. Never tune against the final sample and then present it as unseen.

## 6. Evaluate Future Paths separately

Recheck the four earlier routes, negative boards and the Nb5 recommendation that exceeded the 20-centipawn budget. Then sample ordinary and tactical positions separately from fresh games. Give the coach history only through the decision point. Keep future moves hidden until recommendations are frozen.

Compare engine-only and Maia-assisted searches on identical roots at creativity 50 and the same 20-centipawn setup budget. Verify model availability and flag fallback. Use stronger searches to audit setup cost, best and alternate defenses, and the target move on the resulting board. Distinguish an immediate discovery, a route surviving best defense, a conditional opportunity, an abstention and a failed search. Report counts, denominators, rejection causes, latency and budget violations. Score historical replies only when the player actually chose the proposed setup. Keep Maia reply prediction separate from tactical validity and human learning.

## 7. Verify and hand back the work

- Run the build, lint, Vitest, benchmark schema, Node pipeline, Python service, Playwright and readiness checks from HANDOFF.md section 8 and package.json. The handoff recorded 106 Vitest, 30 Node, five Python and 22 browser tests. Report current passes, failures and skips, including whether real Maia ran. Test replay and variations in the browser after detector changes.
- If recovery needs work, profile xfcjrMjQ. Preserve history, requested move, depth and cancellation on a cold retry. Keep unresolved searches visible. Do not silently reduce depth, count timeouts as negatives or apply the offline 600-second allowance to the player experience.
- Keep the NOT_PRODUCTION_READY status until the documented gates pass. Follow benchmarks/review/HUMAN_VALIDATION_PROCEDURE.md for future blinded review. Never invent human labels, expose coordinator keys to reviewers or claim expert accuracy from engine agreement.
- Save code, regression tests, run artifacts, commands and an updated continuation note. Tell me which files changed, what you observed, what changed for players, whether you recommend adopting the candidate, and what remains uncertain. Include a side-by-side table and a few concrete chess examples. If a task is blocked, state the exact blocker and the next runnable step.

Start now with snapshot verification and the 43-case audit. Keep me updated at meaningful milestones. Prioritize evidence I can reproduce over a flattering accuracy number.
