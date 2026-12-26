# Brilliance Lab hardening report

Generated: 2026-09-01T16:54:47.410Z

## Automated status

PASS

## Key measurements

- Review sample: 108/108 usable, 0/100 negative false positives, 4/8 provisional positives detected.
- Sacrifice challenge: 500 observed, 308 verified, 0 failed, 95.2% depth-stable.
- Non-sacrifice challenge: 1000 observed, 480 detector-verified, 520 rejected, 0 failed, 85.3% depth-stable.
- Production review pack: 100 positives and 1000 negatives selected.
- Human review export: 1100 CSV rows, 1100 reviewer A forms, 1100 reviewer B forms.
- Large negative stress: 10000 sampled legal moves, 50000 adversarial checks, 0 failures across 3808 positions.
- Coverage benchmark: 300 provisional candidates, 132 detected, 44% benchmark coverage, 88.7% depth-stable.

## Automated gates

- ✅ review-sample-runs-cleanly: 0 / required 0
- ✅ review-negative-false-positive-control: 0 / required 0
- ✅ challenge-sacrifice-no-failures: 0 / required 0
- ✅ challenge-nonsacrifice-no-failures: 0 / required 0
- ✅ production-review-positive-count: 100 / required 100
- ✅ production-review-negative-count: 1000 / required 1000
- ✅ human-review-export-complete: {"casesCsv":1100,"reviewerATemplate":1100,"reviewerBTemplate":1100} / required 1100
- ✅ large-negative-stress-pass: {"cases":10000,"checks":50000,"uniquePositions":3808,"failures":0,"status":"PASS","moveMix":{"quietMoves":9476,"captureMoves":445,"endgames":0},"rawBrilliantCandidatesChallenged":1516} / required "10,000 cases and 0 failures"
- ✅ coverage-benchmark-baseline-ready: {"status":"PASS","candidates":300,"detected":132,"coverageRate":44,"depthStabilityRate":88.7,"engineFailures":0,"categories":{"quiet":34,"strategic":44,"endgame":50,"defensive":30,"sacrifice":56,"forcing":50},"note":"Computational candidate coverage benchmark, not independent human-ground-truth recall. Coverage means verifier detection of sourced candidate moves under existing proof gates."} / required "300 category candidates and 0 engine failures"
- ✅ locked-readiness-not-falsely-claimed: "NOT_PRODUCTION_READY" / required "NOT_PRODUCTION_READY until human promotion"

## Risk register

- Final production accuracy is still blocked on independent human promotion of the 1,100-case review pack.
- Current provisional recall is conservative, strong false-positive control is prioritized over catching every brilliant move.
- Large challenge corpora are structural and computational evidence, not expert truth.
- Future-opportunity quality has browser and logic coverage, but needs expert-reviewed future-opportunity ground truth before final claims.
- Coverage benchmark is provisional candidate coverage, not human-ground-truth recall. Current blind spots are quiet, endgame, defensive, and forcing non-sacrifice proofs.

## Verdict

The automated hardening gates pass, but production accuracy is not claimable until human expert promotion fills the locked benchmark.
