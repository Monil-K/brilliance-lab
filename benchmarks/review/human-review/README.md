# Human review packet

This packet is generated from `benchmarks/review/production-review-pack.json` and frozen against research baseline commit `781bde4`.

Reviewer-facing files:

- `cases.csv`: blinded, randomized cases with only `id`, `fen`, `move`, and optional `san`.
- `reviewer-a.template.jsonl` and `reviewer-b.template.jsonl`: independent blind review forms keyed only by blinded case ids.

Do not share the private coordinator mapping file with reviewers. It contains hidden system-side metadata needed only after reviews are complete.

Required labels:

- `brilliant-now`
- `future-opportunity`
- `no-brilliance`
- `not-brilliant`
- `reject` for disputed, unclear, duplicated, illegal, or insufficiently sourced cases

Promotion and final metrics require two distinct qualified reviewers to agree on the same label and motif, confirm Stockfish depth >= 15, confirm the PV or reviewed counter-evidence, and exclude duplicates and leakage. Incomplete or disputed reviews stay blocked and must not enter final metrics.

Coordinator-only follow-up commands after reviewers fill the JSONL files:

```bash
npm run review:promote -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/promoted-manifest-candidates.json
npm run review:metrics -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/human-review/metrics.json
```
