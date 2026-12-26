# Validation record

This file records reproducible evidence, failures, and known limitations. Passing these checks does not prove universal chess accuracy.

## Locked corpus

`benchmarks/manifest.json` currently contains 10 locked cases across six categories:

- one historically sourced tactical-sacrifice positive
- ordinary opening negatives
- middlegame and strategic negatives
- technique and minimal endgame negatives
- an adversarial pinned-attacker regression

The corpus deliberately contains substantially more negatives than positives because false brilliant labels are the highest-risk failure mode.

## Automated checks

- Unit and property tests exercise soundness thresholds, legal capture requirements, PV sacrifice realization, malformed or declined continuations, ordinary non-sacrificing moves, and unsound moves across diverse phases.
- A deterministic CC0 Lichess sample exercises 500 popular sacrifice-tagged tactical candidates and 1,000 non-sacrifice-tagged tactical contrasts. These are challenge cases, not brilliance labels.
- An adversarial opening sweep challenges every legal move in 300 positions, currently covering more than 9,000 legal moves with missing, malformed, and unsound proof variants.
- Browser acceptance tests use the real Stockfish web worker, the real React interface, and where marked `@maia`, the local Maia service.
- Browser negatives verify that ordinary positions produce no cyan brilliance route.
- Production builds track bundle size so data integrations do not silently make the application inefficient.

## Failure log

### Terminal positions left the coach waiting

The expanded endgame benchmark found that a bare-kings draw never started analysis but left the coach displaying a preparation state. The planning lifecycle now recognizes game-over positions immediately and reports that no verified opportunity exists.

## Current limitations

- One positive example is not enough to measure recall across every brilliance motif.
- A new public review intake now provides 229 unreviewed coaching-study annotations, enough to start a 100-negative review batch immediately, but it still yields only 8 provisional positives and cannot satisfy the 100-positive requirement on its own.
- The current brilliance gate supports moved-piece and newly exposed-piece sacrifices. Positional sacrifices and quiet non-sacrificial brilliancies still need separately sourced positives and explicit evidence models.
- Depth-limited Stockfish and Maia predictions are useful evidence, not mathematical proof in general middlegames.
- Precision, recall, and calibration claims require a much larger expert-labelled corpus kept separate from tuning data.

## Commands

```bash
npm test
npm run lint
npm run build
npm run test:e2e
npm run test:e2e:maia
npm run benchmark:metrics -- benchmarks/observations.json
npm run readiness
npm run readiness:enforce
```

`readiness` reports every release gate without pretending the current prototype passes. `readiness:enforce` exits unsuccessfully until the minimum locked corpus requirements are met, so a production deployment pipeline can block premature releases.

The provenance-preserving annotated-PGN intake and human promotion policy are documented in [benchmarks/CORPUS_SCHEMA.md](./benchmarks/CORPUS_SCHEMA.md). Imported annotations always remain unreviewed until the explicit promotion requirements are satisfied.

The first reproducible public intake and review sample now live under [benchmarks/review/](./benchmarks/review/README.md).

## Measurement proof

`benchmark:metrics` requires one observation for every locked benchmark ID and at least two engine depths per observation. Production evidence must use depth 15 or deeper. It reports confusion counts, precision, recall, specificity, false-positive rate, F1, Brier score, expected calibration error, Wilson 95% intervals, and cross-depth label stability. Missing, duplicate, tuning-split, malformed, or shallow-only observations are rejected.

No placeholder observations are committed. Until real multi-depth runs produce `benchmarks/observations.json`, readiness explicitly fails the measurement gates rather than reporting perfect metrics from invented data.
