# Human validation procedure

This procedure prepares Brilliance Lab for **real** human validation without changing the frozen research baseline commit `781bde4`.

## Scope

- Do **not** change verifier logic, proof thresholds, or benchmark-selection logic while collecting human labels.
- Use the blinded review packet in `benchmarks/review/human-review/`.
- Do **not** fabricate or substitute human labels.

## Files

- `production-review-pack.json`: internal coordinator-side source pack with provisional system metadata.
- `human-review/cases.csv`: reviewer-facing blinded randomized cases.
- `human-review/reviewer-a.template.jsonl`: reviewer A blank form.
- `human-review/reviewer-b.template.jsonl`: reviewer B blank form.
- `human-review/review-session.private.json`: coordinator-only mapping from blind ids back to internal records.
- `human-review/metrics.json`: generated only after running the metrics pipeline.

## Reviewer instructions

Each reviewer should receive only:

- `cases.csv`
- their own template JSONL file
- `human-review/README.md`

Do **not** share `review-session.private.json` or `production-review-pack.json` with reviewers because those files contain hidden system-side metadata.

Each reviewer independently records:

- whether they are qualified to review the case
- one label from `brilliant-now`, `future-opportunity`, `no-brilliance`, `not-brilliant`, or `reject`
- a motif name
- whether they independently verified the position with Stockfish at depth >= 15
- whether the PV or counter-evidence demonstrates the idea
- whether duplicates and leakage were excluded
- optional notes

## Coordinator procedure

1. Freeze the research baseline at commit `781bde4`.
2. Reuse the existing frozen review pack in `benchmarks/review/production-review-pack.json` for this validation cycle. Do **not** rerun pack selection or rebuild benchmark membership while the human review is in progress.
3. Generate or refresh only the blinded reviewer packet from that frozen pack:

```bash
npm run review:export -- benchmarks/review/production-review-pack.json benchmarks/review/human-review
```

4. Collect two filled reviewer files without exposing the private mapping.
5. Promote only fully agreed, qualified, independently reviewed cases:

```bash
npm run review:promote -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/promoted-manifest-candidates.json
```

5. Compute blinded human-vs-system metrics:

```bash
npm run review:metrics -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/human-review/metrics.json
```

## Required outputs

The metrics pipeline reports:

- TP, FP, FN, TN
- precision, recall, F1
- reviewer agreement
- category-stratified results
- whether the final promoted sample is large enough for production readiness

Incomplete or disputed reviews are excluded from final metrics.

## Blank-template safety proof

Running the workflow on the blank templates must stay blocked.

Observed blocked state:

- `review:promote` returns `promoted: 0`, `incomplete: 1100`, `productionReadySample: false`
- `review:metrics` returns `finalMetricsReady: false`, `eligibleCases: 0`

That proves the workflow does not fabricate labels and does not allow incomplete reviews to enter final metrics.
