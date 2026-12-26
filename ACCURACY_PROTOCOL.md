# How to test Brilliance Lab

Proposed evaluation protocol · [Implementation order](./RESTART_PLAN.md) · Baseline code `8018b6c` · Historical human-review baseline `781bde4`

**Question for the first report.** Out of 100 ordinary player games, how many useful ideas do we show, how often are they wrong, and how often do we miss a better opportunity? Report intervals and examples. Keep technical failures visible.

## Three separate tests

| Test | Input the app may see | What counts as success | Comparison |
| --- | --- | --- | --- |
| Played move | Position history and the actual move | Experts agree the exact move deserves the label. | Starting revision and a simple best-move plus sacrifice rule. |
| Discovery | Position history only | The first suggestion matches an independently accepted move. Score top three separately. | Stockfish's first choice and the existing UI search. |
| Future path | Position history, side, ratings, budget and time control | A safe setup leads to an accepted target after a specified legal reply, and the description accurately states what happens under best defense. | Deeply checked Stockfish best setup, the existing planner, and the new planner without human modeling. |

A position with an immediate brilliant move belongs in the immediate test. Test planning separately on roots without an accepted immediate move. Also run the combined interface so an incorrect immediate suggestion cannot hide a missed path. Independent reviewers may approve multiple alternatives. A legal alternative absent from the reference goes through blinded adjudication before scoring. Keep unresolved cases visible.

## Repair the measuring tools first

1. **Protect historical work.** Keep the [frozen packet and reviewer procedure](./benchmarks/review/HUMAN_VALIDATION_PROCEDURE.md) unchanged. Write new outputs to separate per-run directories. Exclude the coordinator mapping from reviewer materials. Keep original source, sample selection, system prediction and expert verdict in separate fields.
2. **Preserve IDs.** Fix [promotion](./scripts/validate-review-promotions.mjs) and [metrics](./scripts/review-metrics.mjs) to use case-sensitive record IDs and reject duplicates before constructing maps. Distinct 01aC9 and 01AC9 currently collide. Require 1,100 unique round trips between the existing records and blind IDs. Reject duplicate forms, unknown IDs and self-review.
3. **Freeze predictions.** The review pack predates later observations. I matched 86 negative entries by exact FEN and move to positive September non-sacrifice observations. Investigate drift per commit. Score the recorded output of the specific version against human decisions. The provisional selection side cannot stand in for that output. Preserve all 1,100 original rows even when predictions change.
4. **Eliminate answer leakage.** [The existing runner](./scripts/generate-benchmark-observations.mjs) can pass the expected move to the verifier. Allow this only for candidate classification. Use the exact app search for discovery and planning. Keep expected answers, future PGN moves, puzzle tags and source annotations outside the runner. Test this by changing the hidden answer and confirming identical raw predictions.
5. **Validate observations.** [The observer](./src/lib/benchmarkObserver.ts) should report actual attempts, completed moves, achieved depths, candidate order and early exits. [The scorer](./scripts/benchmark-metrics.mjs) should reject duplicate, missing, illegal, failed, stale or inconsistent records. Require the final prediction to match its deepest completed observation. Compare actual accepted moves and routes. A correct boolean with an illegal move such as a1a1 must fail.
6. **Separate checks.** A passing pipeline says it ran correctly. A release requires independent evidence. Replace the ledger's “any runs exist” rule with latest required outcomes for this revision. Preserve old failures for diagnosis. Move the hardening expectation that release stays blocked into a negative fixture so a real passing release can also pass hardening. Enforce depth, reviewer provenance, split integrity and task-specific metrics independently.
7. **Prevent stale reuse.** Record commit, working-tree status, data and policy versions, engine build, model weights, settings, browser, hardware, seeds and budgets. Refuse resumes across a mismatch. Keep raw runs immutable. Build reports from raw data, test that summary counts agree and record failed attempts as well as retries.

## Collect evidence in stages

### Development and pilot

- Run the ten locked regressions, 1,500 existing puzzle candidates, negative stress checks and ordinary browser examples. Treat all previously inspected cases as development data for the new system. Count each position and move once overall. A case can appear in multiple category summaries.
- Plan a **60-position detector pilot** with ten cases each for sacrifices, forcing tactics, quiet moves, defense, strategy and endgames. Mix sound ideas and attractive failures. Have reviewers first search the position without the move, then assess a shuffled list of played moves and alternatives.
- Plan a **40-root path pilot** with ten candidate roots each for resilient ideas, reply-dependent ideas, refuted setups and ordinary positions. These are sampling intentions. Expert judgment determines the final class. Include both colors, multiple ratings and terminal replies. Pilot results guide design and reviewer workload only.
- Independently draw **100 complete games** from permission-cleared material for a first prevalence and performance check. Record sampling rules and source. Keep the original board history and real replies hidden until the appropriate scoring step. Measure how many positions receive an alert, how long review takes and which games produce no useful lesson.

### Locked evaluation

Choose fresh games before running the candidate system. Reserve a separate tuning set and a separate validation set. Group by source game and study, keep transpositions and near-duplicate tactical positions together, and check overlap with old puzzles and examples. Preserve castling, en passant, draw state and side to move. Hashes of game IDs and canonical position keys should have no cross-split matches after deduplication. Exclude known answers from release testing.

Use two complementary cohorts.

| Cohort | Sampling design | Appropriate use |
| --- | --- | --- |
| Ordinary game reviews | Consecutive or randomly sampled completed games from the intended audience. Sample before seeing predictions. Review all alerts and a probability sample of unflagged positions with recorded inclusion rates. | Precision in everyday use, false alerts per game, opportunity rate, coverage and weighted recall. |
| Difficult positions | Independently selected motifs, genuine opportunities and close failures. Include ordinary best moves, obvious mates, pinned attackers, declined offers, defensive resources and losing traps. | Recall by motif, safety stress, alternate moves and examples of failures. Show separately from everyday precision. |

For the detector preserve the existing minimum of 100 sourced positives, 1,000 negatives and ten categories. Name categories before sampling, for example direct sacrifice, exposed-piece sacrifice, quiet tactic, forcing combination, defense, strategic restriction, promotion, other endgame resource, ordinary play and unsound trap. Assess sample sufficiency separately for each task. For the first dedicated path holdout target at least 100 reviewed opportunity roots and 300 negative or refuted roots. These are proposed floors. Estimate the final sample from pilot prevalence, independent games and the desired interval width. Freeze the sample size and analysis plan before unblinding. A small subgroup stays unvalidated.

### Review rubric

Two qualified chess reviewers work independently with no system labels, confidence, author names or outcome hints. Record an unaided answer first. Then check legal lines against deeper engine analysis, starting at depth 18 and extending unstable cases beyond the product budget where possible. Record actual depth and settings. Use exact endgame results when available. Engine agreement supports soundness. Creative merit remains a human judgment.

| Decision | Required record |
| --- | --- |
| Brilliant now | Accepted move or alternatives, concrete idea, why non-obvious, natural comparison, strongest defense and demonstrated payoff or defensive save. |
| Strong or ordinary | Correct but routine, obvious, forced without an exceptional idea or known theory. Record the distinction. |
| Unsound | Refuting move and line. Explain what fails. |
| Future opportunity | Accepted setup, budget, best defense, opponent reply or reply set, target, defense to the target and why this setup creates or preserves the opportunity. |
| Unresolved | Ambiguous position, reviewer disagreement, unstable engine evidence or insufficient information. Keep reason and count. |

Record agreement before discussion, including raw agreement and Cohen's kappa when defined. Keep the historical requirement of two independent agreeing qualified reviews for promotion. A third reviewer can document a disagreement for research. A disputed case stays outside the locked labels unless it meets the declared promotion rule. Report upper and lower sensitivity bounds with unresolved cases counted favorably and unfavorably. Never tune on the opened holdout. Retire it to regression use after changes motivated by its misses.

## Future-path scoring

Score a recommendation in stages so a convincing example cannot hide an unsafe setup.

1. **Safety.** Reanalyze the best move and selected setup at equal, deeper budgets from the original player's perspective. Record evaluation loss, outcome change and strongest defense. Require the configured budget and preserved known outcome. Recheck every recommended target from its own position.
2. **Opportunity.** Replay setup, reply and target legally. Check the best defense to the target. Score the exact branch against the accepted set. Count a correct setup with a wrong target as a failed displayed route. Record separately whether the opponent could avoid the idea without conceding an advantage.
3. **Added value.** For each root run the same continuation search after Stockfish's best setup and the coach's recommendation. Compare accepted opportunities, safety cost and avoided defenses at equal budgets. A tactical idea that already exists after the baseline earns no extra creation credit. Compare systems both per root and per displayed suggestion.
4. **Human forecasts.** Test Maia on unseen human games with the setup actually played. Predict before reading the next move. Record opponent rating, player rating and time control separately. For each covered reply, retain the original probability. Sum only replies with accepted targets. Track missing probability mass and evaluated replies. An engine-only defense adds no invented human probability.
5. **Reality check.** A different historical setup cannot reveal how that opponent would have responded to a recommendation. Use consented training games with assigned setups and uninformed opponents for direct path tests. Distinguish probability that a target becomes available from probability the player finds it. Without sufficient matched observations, present conditional examples only.

### Planner regressions

These are synthetic code probes, independent of chess ground truth.

| Input | Current result | Required result |
| --- | --- | --- |
| Best evaluation 60, budget 60. Setup A has evaluation 60, setup score input 55, pressure 40 and no verified reply. B has evaluation 20, setup input 50, pressure 40 and one verified target scoring 80 on 80% of reply weight. | A ranks first at 59.25 but fails eligibility. B ranks second at 44.5 and passes. The UI checks only A. | Under this fixed test policy choose B. Under any stricter budget remove unsafe choices before ranking. |
| No Maia replies, one engine defense, no other replies. That defense leads to a verified target. | Normalization returns a 100% opportunity estimate. | Show the line and mark human probability unavailable. |
| Two distinct good replies reach different accepted targets. A third, strongest defense avoids both. | Risk of presenting an example as inevitable. | Show the conditional branch, avoiding reply and safe response. Never describe it as forced. |

## Report and release decisions

Publish numerator, denominator, abstentions, unresolved labels, errors and 95% intervals for each task. Use Wilson intervals for simple independent proportions. For multiple positions per game, resample whole games and use sampling weights where appropriate. Compare versions on identical roots using paired differences. Keep broken runs outside completed accuracy totals and report their size explicitly. In end-to-end discovery recall, a timeout or abstention on a true positive counts as a miss.

| Task | Primary measures | Proposed release rule |
| --- | --- | --- |
| Played move | Precision among alerts, recall among expert positives, false-positive rate among negatives, false alerts per game, verdict stability | Retain project targets of ≥95% precision, ≥80% recall, ≤1% false positives and ≥98% stability across confirmation depths. Report precision on ordinary games. |
| Discovery | Accepted first suggestion, top-three hit rate, wrong suggestions on negative roots, misses by search stage | Require ≥95% precision among suggestions and ≥80% first-choice recall before advertising missed-move discovery as reliable. |
| Future paths | Safe setups per recommendation, accepted routes per displayed route, routes found per eligible root, false routes on negatives, useful routes per 100 games | Zero observed budget or known-outcome violations, ≥95% accepted displayed routes, ≥60% opportunity-root recall and positive added value over the engine baseline. Keep conditional and resilient results separate. |
| Percentages | Brier score, observed frequency by forecast band, coverage and expected calibration error by rating and time control | Withhold until matched human evidence beats a base-rate forecast and calibration error is ≤5 percentage points on predefined bands with adequate samples. Freeze bins before testing. |
| Explanations | Legal displayed lines and reviewer-confirmed claims, including avoiding moves | All displayed lines must replay. Any material unsupported claim blocks that explanation type. |

Only the played-move targets derive from the existing release policy. Other thresholds are proposals to fix before final testing. If the interval spans a target, report the result as inconclusive for that claim. For zero observed safety failures, report the upper risk bound and the sample size. Any observed safety violation blocks release. A system suggesting nothing has undefined precision and zero discovery on positive roots.

**How to interpret a small sample.** With 95 correct alerts in 100 independent alerts, the approximate 95% Wilson interval is 88.8%–97.8%. That result leaves a 95% target uncertain. Even zero observed safety failures in 100 independent routes gives an upper bound around 3.7%. Use the [interval function](./scripts/benchmark-metrics.mjs) to plan the necessary sample before testing. Multiple positions from one game require the grouped analysis above.

**Why ordinary games matter.** Suppose just 10 of 10,000 positions contain a brilliant move. At 80% recall and a 1% false-positive rate, the detector would find eight genuine moves and flag about 100 ordinary ones. Only about 7% of alerts would be right. This hypothetical example illustrates the effect of rarity. Measure what the player experiences before promoting any accuracy figure.
