# Review intake status

This directory holds unreviewed intake material for the future expert benchmark.

## Current public intake

`chessbrah-speedrun-intake.json` is a reproducible import from the public repository:

- `Dash1971/chessbrah-speedrun-PGNs-for-EnCroissant`
- upstream studies and videos documented by that repository
- 229 unique candidate records
- 8 `candidate-positive`
- 221 `candidate-negative`

These labels are useful for review queue generation, but they are **not locked benchmark truth**. They still require explicit human promotion under the policy in `../CORPUS_SCHEMA.md`.

## Review sample

`chessbrah-100x100-sample.json` is a deterministic round-robin selection aimed at a 100-positive and 100-negative review batch.

Current result:

- 8 provisional positives selected
- 100 provisional negatives selected
- remaining shortage: 92 positives

That means the negative side of the expert benchmark can now start review immediately, but the positive side still needs more public expert-quality sources or direct reviewer curation.

## Detector measurement on this intake

`chessbrah-100x100-observations.json` records a real browser Stockfish detector run over every selected review item at depths 12 and 15.

Latest result:

- 108 / 108 review candidates observed successfully
- 100 provisional negatives tested
- 0 provisional negative false positives at final depth
- 8 provisional positives tested
- 4 / 8 provisional positives detected at final depth
- 106 / 108 candidates were stable between depths 12 and 15

This is useful detector evidence, especially for false-positive pressure, but it is **not final accuracy** because the candidates are still unreviewed and the positive side has only 8 examples instead of the required 100 expert-approved positives.

## Production review pack

`production-review-pack.json` is the internal coordinator-side queue for turning provisional evidence into a real locked benchmark.

Latest pack:

- 100 positive review candidates selected from 295 stable detector-verified Lichess sacrifice puzzle candidates
- 1,000 negative review candidates selected from 1,030 available negative candidates
- 1,000 non-sacrifice challenge candidates were observed at depths 12 and 15 in `../challenge-nonsacrifice-observations.json`
- 480 / 1,000 non-sacrifice-tagged challenge candidates were detector-verified anyway, so those are **not safe negatives** and are excluded from the negative review pack
- 520 / 1,000 were rejected at final depth, with 853 / 1,000 stable between depths

This creates enough material for a 100-positive and 1,000-negative production review, but it still does **not** make the benchmark production truth until the promotion policy in `../CORPUS_SCHEMA.md` is completed.

## Human verification workflow

`human-review/` contains the generated review packet for two independent expert reviewers:

- `cases.csv` has all 1,100 cases in **blinded randomized** spreadsheet form with only `id`, `fen`, `move`, and optional `san`
- `reviewer-a.template.jsonl` has 1,100 required blind review forms keyed only by blinded ids
- `reviewer-b.template.jsonl` has 1,100 required blind review forms keyed only by blinded ids
- `review-session.private.json` is the **coordinator-only** mapping file that must not be shared with reviewers
- `README.md` explains the labels and required promotion and metrics gates

For the current human-validation cycle, keep `production-review-pack.json` frozen as the research-baseline sample and regenerate only the blinded reviewer packet from that frozen pack.

After two qualified reviewers fill independent files, run:

```bash
npm run review:promote -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/promoted-manifest-candidates.json
npm run review:metrics -- benchmarks/review/human-review/review-session.private.json benchmarks/review/human-review/reviewer-a.filled.jsonl benchmarks/review/human-review/reviewer-b.filled.jsonl benchmarks/review/human-review/metrics.json
```

The validator promotes only cases where both reviewers agree on label and motif, confirm Stockfish depth >= 15, confirm the PV or counter-evidence, and exclude duplicates and leakage. Disputed, rejected, incomplete, or self-reviewed cases are blocked. Final metrics are computed only from promoted consensus cases, and blank templates remain blocked with `productionReadySample: false` and `eligibleCases: 0`.
