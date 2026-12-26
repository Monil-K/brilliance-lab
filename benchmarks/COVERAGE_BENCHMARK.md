# Brilliance coverage benchmark

Generated: 2026-09-01T16:54:46.925Z

Status: **PASS**

Computational candidate coverage benchmark, not independent human-ground-truth recall. Coverage means verifier detection of sourced candidate moves under existing proof gates.

## Category coverage

| Category | Candidates | Detected | Coverage | Depth-stable | Stability | Main failure reasons |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Quiet tactical | 50 | 17 | 34% | 43 | 86% | {"depth-unstable":1,"quiet-pv-proof-missing":32} |
| Strategic / positional | 50 | 22 | 44% | 45 | 90% | {"depth-unstable":2,"strategic-proof-not-modeled":26} |
| Endgame | 50 | 25 | 50% | 44 | 88% | {"depth-unstable":1,"endgame-proof-not-modeled":24} |
| Defensive | 50 | 15 | 30% | 41 | 82% | {"defensive-resource-proof-not-modeled":32,"depth-unstable":3} |
| Sacrifice | 50 | 28 | 56% | 47 | 94% | {"depth-unstable":1,"sacrifice-proof-or-score-gate-not-met":21} |
| Forcing tactical | 50 | 25 | 50% | 46 | 92% | {"depth-unstable":1,"forcing-non-sacrifice-proof-missing":24} |

## Totals

- Candidates: 300
- Detected: 132
- Coverage rate: 44%
- Depth-stable: 266
- Depth stability rate: 88.7%
- Engine failures: 0
- Failure reasons: {"defensive-resource-proof-not-modeled":32,"depth-unstable":9,"endgame-proof-not-modeled":24,"forcing-non-sacrifice-proof-missing":24,"quiet-pv-proof-missing":32,"sacrifice-proof-or-score-gate-not-met":21,"strategic-proof-not-modeled":26}

## Interpretation

This benchmark measures provisional coverage over sourced candidate moves. It must not be reported as human-ground-truth recall until independent reviewers validate the candidates.
