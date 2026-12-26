# Brilliance Lab evidence ledger

Generated: 2026-09-01T16:54:47.942Z

Git HEAD: 3a79459c26890b4745134c3cbcab1e4e208b39ed

Status: **PASS**

This file is the permanent evidence index for benchmark and validation artifacts. It records what is proven, what is only provisional, and what must not be claimed yet.

## Gates

- ✅ all-canonical-artifacts-present: required canonical evidence
- ✅ automated-hardening-pass: required hardening:check PASS
- ✅ capability-limitations-recorded: required do not claim all brilliant move categories are solved
- ✅ human-review-pack-ready: required 1100 exported review cases
- ✅ large-negative-stress-pass: required 10,000 legal-move cases, 50,000 adversarial checks, 0 failures
- ✅ future-test-run-recording-active: required latest recorded command runs pass through benchmarks/evidence-runs.jsonl
- ✅ production-accuracy-not-overclaimed: required NOT_PRODUCTION_READY until human review promotion

## Evidence artifacts

### automated-hardening-gates

- Status: **pass**
- Artifact: `benchmarks/hardening-report.json`
- Generated: 2026-09-01T16:54:47.410Z
- Description: Consolidated automated gates across review sample, challenge corpora, review export, and honest readiness.
- Metrics: `{"automatedStatus":"PASS","gatesPassed":10,"gatesTotal":10}`

### capability-matrix

- Status: **honest-limitations-recorded**
- Artifact: `benchmarks/capability-matrix.json`
- Generated: 2026-08-27T11:44:40.193Z
- Description: Honest capability report showing supported and unsupported brilliant-move categories.
- Metrics: `{"reviewSample":{"observed":108,"negatives":100,"negativeFalsePositives":0,"provisionalPositives":8,"provisionalPositiveDetected":4,"provisionalRecall":50},"sacrificeChallenge":{"observed":500,"verified":308,"rejected":192,"failed":0,"stable":476,"stabilityRate":95.2,"themes":57},"nonSacrificeChallenge":{"observed":1000,"verified":480,"rejected":520,"failed":0,"stable":853,"stabilityRate":85.3,"themes":59},"coverageBenchmark":{"candidates":300,"detected":132,"coverageRate":44,"depthStabilityRate":88.7,"failureReasons":{"defensive-resource-proof-not-modeled":32,"depth-unstable":9,"endgame-proof-not-modeled":24,"forcing-non-sacrifice-proof-missing":24,"quiet-pv-proof-missing":32,"sacrifice-proof-or-score-gate-not-met":21,"strategic-proof-not-modeled":26},"categories":{"quiet":34,"strategic":44,"endgame":50,"defensive":30,"sacrifice":56,"forcing":50}},"productionReviewPack":{"positives":100,"negatives":1000}}`

### locked-benchmark

- Status: **not-release-sufficient**
- Artifact: `benchmarks/observations.json`
- Generated: 2026-08-25T07:27:02.560Z
- Description: Small locked benchmark with real multi-depth Stockfish observations.
- Metrics: `{"total":10,"positives":1,"negatives":9,"truePositive":1,"trueNegative":9,"falsePositive":0,"falseNegative":0,"precision":1,"recall":1,"specificity":1,"falsePositiveRate":0,"depthStability":1,"evidenceSufficient":false}`
- Caveat: Insufficient locked positive and negative samples for release claims.

### review-sample-100x100

- Status: **pass**
- Artifact: `benchmarks/review/chessbrah-100x100-observations.json`
- Generated: 2026-08-25T07:43:14.050Z
- Description: Provisional Chessbrah 100-negative plus available positive sample observed with real Stockfish depths.
- Metrics: `{"observed":108,"usable":108,"failed":0,"negatives":100,"negativeFalsePositives":0,"negativeFalsePositiveRate":0,"provisionalPositives":8,"provisionalPositiveDetected":4,"provisionalPositiveDetectionRate":50,"provisionalAgreementRate":96.3,"depthStable":106,"depthStabilityRate":98.1}`
- Caveat: This is not final accuracy because the review sample is unreviewed and has only 8 positive candidates, not 100 expert-approved positives.

### sacrifice-challenge-500

- Status: **pass**
- Artifact: `benchmarks/challenge-observations.json`
- Generated: 2026-08-20T14:13:39.725Z
- Description: 500 public tactical sacrifice candidates observed at multiple Stockfish depths.
- Metrics: `{"observed":500,"verified":308,"rejected":192,"failed":0,"depthStable":476,"depthStabilityRate":95.2,"themeCoverage":57}`
- Caveat: Challenge corpora are computational and structural evidence, not independent expert truth.

### non-sacrifice-contrast-1000

- Status: **pass**
- Artifact: `benchmarks/challenge-nonsacrifice-observations.json`
- Generated: 2026-09-01T16:54:30.311Z
- Description: 1000 non-sacrifice contrast positions observed to audit false positives and hidden tactical cases.
- Metrics: `{"observed":1000,"verified":480,"rejected":520,"failed":0,"depthStable":853,"depthStabilityRate":85.3,"themeCoverage":59}`
- Caveat: Challenge corpora are computational and structural evidence, not independent expert truth.

### human-review-pack-1100

- Status: **ready-for-human-review**
- Artifact: `benchmarks/review/production-review-pack.json`
- Generated: 2026-08-26T16:54:20.162Z
- Description: Human expert review packet prepared for non-circular promotion of 100 positives and 1000 negatives.
- Metrics: `{"selectedPositives":100,"selectedNegatives":1000,"casesCsv":1100,"reviewerATemplate":1100,"reviewerBTemplate":1100}`
- Caveat: Prepared for expert review, but not yet human-verified. Do not treat as accuracy truth until qualified reviewers complete it.

### large-negative-stress-10000

- Status: **pass**
- Artifact: `benchmarks/large-negative-stress.json`
- Generated: 2026-08-25T12:41:04.404Z
- Description: Deterministic large negative stress benchmark sampling legal moves from the opening corpus and attacking no-proof, malformed-PV, unsound, shallow-proof, and unstable-proof gates.
- Metrics: `{"cases":10000,"checks":50000,"uniquePositions":3808,"failures":0,"moveMix":{"quietMoves":9476,"captureMoves":445,"endgames":0},"rawBrilliantCandidatesChallenged":1516}`
- Caveat: This is adversarial false-positive evidence, not positive recall evidence.

### coverage-benchmark-300

- Status: **pass**
- Artifact: `benchmarks/coverage-benchmark.json`
- Generated: 2026-09-01T16:54:46.925Z
- Description: Category-stratified computational candidate coverage benchmark for quiet, strategic, endgame, defensive, sacrifice, and forcing ideas. This is for blind-spot measurement, not human-ground-truth recall.
- Metrics: `{"candidates":300,"detected":132,"coverageRate":44,"depthStabilityRate":88.7,"engineFailures":0,"failureReasons":{"defensive-resource-proof-not-modeled":32,"depth-unstable":9,"endgame-proof-not-modeled":24,"forcing-non-sacrifice-proof-missing":24,"quiet-pv-proof-missing":32,"sacrifice-proof-or-score-gate-not-met":21,"strategic-proof-not-modeled":26},"categories":{"quiet":34,"strategic":44,"endgame":50,"defensive":30,"sacrifice":56,"forcing":50}}`
- Caveat: Computational candidate coverage benchmark, not independent human-ground-truth recall. Coverage means verifier detection of sourced candidate moves under existing proof gates.

### recorded-command-runs

- Status: **pass**
- Artifact: `benchmarks/evidence-runs.jsonl`
- Generated: 2026-08-25T13:54:36.725Z
- Description: Append-only log of future validation and benchmark commands recorded with command, duration, exit status, git state, and timestamp.
- Metrics: `{"totalRuns":42,"latestCommands":39,"latestPassed":35,"latestFailed":4}`
- Caveat: Failed attempts are intentionally retained as evidence. Investigate latestFailed before claiming the newest attempted validation is clean.

## Claims allowed

- The current system is conservative and strongest at sound realized tactical sacrifices.
- The future-opportunity coach uses Stockfish verification and Maia human-response probabilities, with strict gates to avoid ordinary Stockfish paths being called brilliant.
- Automated hardening gates pass when this ledger, hardening report, capability matrix, and tests are current.
- Coverage benchmark reports baseline candidate coverage and blind spots by category without weakening the existing precision gates.

## Claims blocked

- Do not claim production-ready accuracy until the 1,100-case review pack is independently human-verified and promoted.
- Do not claim it finds all quiet, pure strategic, deep positional, or endgame brilliancies yet.
- Do not treat structural challenge corpora as expert truth.
- Do not report coverage benchmark percentages as human-ground-truth recall.

## Next targets

- Add a motif and goal engine for quiet tactics, prophylaxis, zugzwang, strategic domination, and endgame resources.
- Add counterfactual proof for non-sacrifice ideas before letting them reach Brilliant instead of Candidate.
- Build category-specific expert positives for quiet, positional, endgame, and future-opportunity cases.
- Keep every major future benchmark recorded by running npm run evidence:run -- --name "Meaningful name" -- <command>, then npm run evidence:refresh after the benchmark artifact is produced.
