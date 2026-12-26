# Brilliance Lab · Engineering and research handoff

**Prepared 26 December 2026 · Local research preview · For the next project maintainer**

The product lets a chess player revisit a completed game, try a different move, see a grade and explore a possible tactical idea several moves ahead. The current build works locally. The most recent completed experiment compared two played-move detectors on 1,000 real games. The next research decision is how to retain exceptional sacrifices when several moves win. A second priority is measuring the current path coach on unseen games.

**Start here.** Preserve the working files, reproduce the saved counts, and play through one recovered and one suppressed sacrifice. Do this before changing thresholds. The fastest useful first experiment is described in [the continuation plan](#10-continuation-plan).

| Where to go | What it answers |
| --- | --- |
| [1. Transfer and startup](#1-transfer-and-startup) | How to preserve and run this exact snapshot |
| [2. Player experience](#2-player-experience) | What the owner wants and what works today |
| [3. Code map](#3-code-map) | Which modules control the product and experiments |
| [4. Move grading](#4-move-grading) | How a played move earns a label |
| [5. Path coach and Maia](#5-path-coach-and-maia) | How a suggestion is generated, checked and ranked |
| [6. Evidence timeline](#6-evidence-timeline) | What earlier experiments actually established |
| [7. Latest comparison](#7-latest-comparison) | What improved, what regressed and how certain the evidence is |
| [8. Verification and reproduction](#8-verification-and-reproduction) | Commands, evidence, settings and known slow positions |
| [9. Risks and open issues](#9-risks-and-open-issues) | Release blockers, privacy and technical limitations |
| [10. Continuation plan](#10-continuation-plan) | Concrete work for the next agent |

## 1. Transfer and startup

### Preserve the project

The working folder on the owner's Mac is `/Users/admin/Desktop/brilliance-lab`. At handoff the branch was `main`, based on `8018b6c0dcb6c40b556724b070d4c3d250e2aaef` (“Document move-only mate proof limitation”). No Git remote was configured. The base commit predates substantial work. Important files including the live detector, coach, recovery code, CI configuration and run folders were still untracked. See [working-tree inventory](handoff-evidence/working-tree-before-handoff.txt). Preserve tracked edits **and untracked files**. A checkout of that commit, a plain Git diff or a copy of only tracked files will omit work.

- On the same Mac, continue in the existing project. Check `git status --short --branch` before editing. Do not clean, reset or replace this folder with the older commit.
- On another machine, extract **Brilliance-Lab-Handoff.zip** into a new directory, then enter its `brilliance-lab` folder. It is a point-in-time source and evidence snapshot. The live folder remains authoritative for later edits. The ZIP contains this report, the lockfile, browser engine, openings, app, service, tests, scripts, CI files, review material and benchmark records.
- The ZIP omits Git internals and history, installed JavaScript dependencies, Python environments, cached Maia weights, temporary logs, generated builds and browser output. Those remain in the original folder where present. Install dependencies locally. Some experiment runners call `git rev-parse HEAD`. Run those from the original repository or an extracted copy with a real local baseline commit. Record its new identity accurately. The arithmetic reports below work without Git history.
- **Coordinator material is included.** Keep the full folder and ZIP within the authorized development team. Files named `*.private.json` contain blind-review mappings or predictions. Only give reviewers their blinded cases and blank forms. Do not post the archive publicly.
- From the extracted project root run `shasum -a 256 -c HANDOFF_MANIFEST.sha256` on macOS, or `sha256sum -c HANDOFF_MANIFEST.sha256` on Linux. The manifest records project files at packaging time, excluding itself and the outer archive. A mismatch after editing means the snapshot has changed.

### First five minutes

Run these from the project root. The comparison report reads saved evidence and does not launch Stockfish.

```sh
node --version
node scripts/comparison/report.mjs | cmp - benchmarks/runs/thousand/results.json
node scripts/report-player-games.mjs | cmp - benchmarks/runs/player-games/results.json
```

A successful `cmp` is silent. In a **fresh extract** install the locked packages with `npm ci --ignore-scripts`. Existing dependencies on the original Mac are already installed. Then run the following.

```sh
npm run dev -- --host 127.0.0.1
```

Open the URL printed by Vite, normally `http://127.0.0.1:5173`. Turn **Use Maia for replies** off for a first offline test. Browser Stockfish and the opening data are local. Use an HTTP server so that the worker and WASM assets can load. The development proxy in [vite.config.ts](vite.config.ts) maps `/api/maia/*` to the Python server and strips the prefix. Hosting a static build requires arranging that route separately if Maia is enabled.

### Optional Maia service

Use a second terminal. On the original Mac, run the existing environment from the service directory.

```sh
cd services/maia
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

On a fresh machine, create the environment in `services/maia` first. Use Python 3.11 where possible. The project's documented range is 3.10–3.12.

```sh
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Check `curl -fsS http://127.0.0.1:8000/health`. Wait for `runtime` to say `ready` and `model_loaded` to be true. The service can answer health requests while the model is warming. The original environment can run the service but lacks the pip module. Use a fresh environment or `uv pip install --python .venv/bin/python -r requirements.txt` if a reinstall is actually needed. The [service guide](services/maia/README.md) covers Intel Macs and capacity controls.

The model loader may fetch the rapid weights on first use. On this Mac two identical cached files exist at `maia2_models/rapid_model.pt` and `services/maia/maia2_models/rapid_model.pt`, each about 267 MiB. Their observed SHA-256 matches the earlier reply experiment, `65aae8465eed5e65df66a24ea7370715579f9e5435098d06fe18bdb1e267e997`. The reply measurement script reads the second path. Keep the service working directory consistent.

| Layer | Versions observed on the handoff Mac |
| --- | --- |
| JavaScript runtime | Node 26.11.1, npm 11.20.0, Apple silicon. CI uses Node 24 |
| Front end | React 19.2.8, react-chessboard 5.12.1, chess.js 1.4.0, TypeScript 6.0.3, Vite 8.2.1 |
| Engines and tests | stockfish package 18.0.8, Vitest 4.1.10, Playwright 1.62.1, recorded Chromium 151.0.7922.34 |
| Model service | Python 3.11.16, FastAPI 0.116.1, uvicorn 0.35.0, chess 1.11.2, maia2 0.11.0, torch 2.8.0, NumPy 2.4.6 |

[package-lock.json](package-lock.json) locks the JavaScript tree. [requirements.txt](services/maia/requirements.txt) pins only the service's direct dependencies. Record transitive versions and model identity for a comparable future test.

## 2. Player experience

The owner wants a trusted chess learning tool with three connected capabilities. A player should understand the moves they actually played, discover creative opportunities they missed and learn how an ordinary-looking setup could lead to something exceptional. The long-term goal is credibility with the chess community. Avoid rewarding a sequence of routine wins just to generate more exciting labels. Preserve an honest “no verified opportunity” result when evidence is weak.

This is for completed games, study, composed positions and practice variations. Live feedback means the player sees a grade during replay or local practice. Keep the project away from assistance during an ongoing rated game.

| Player action | Current behavior | Important boundary |
| --- | --- | --- |
| Load a PGN | Parses the main line, headers and initial position. The loaded timeline initially selects the final position. | Paste one completed game. The parser limits PGN input to 200,000 characters. |
| Open a FEN | Validates and normalizes the position, starts a fresh board and discards the prior variation. | A FEN alone lacks earlier repetition history. Input limit is 120 characters. |
| Replay or seek | First, previous, next, last and timeline navigation. Replay waits for each grade and leaves it visible for 1.8 seconds before advancing. | The wait begins after analysis completes. Slow searches can take much longer. Replay suspends future planning. |
| Analyze game | Runs sequentially from the initial position. Shows progress, labels, engine alternatives and continuation evidence. Supports cancellation. | A failed review can stop early. Do not interpret missing grades as safe moves. |
| Try a variation | Saves the original game, cursor and grades, truncates to the chosen position and allows legal moves for either color. Promotion is selectable. | Return to game restores the saved state. This is one temporary branch, without a persistent variation library. |
| Continuous coach | Grades the current historical move and searches on the selected player's turn. White is the initial side. Choosing a side or flipping the board changes orientation. | Turning the board alone does not change the coaching side. In manual mode use Find brilliance path. |
| Explore a plan | Shows an immediate candidate or a setup, expected response and target. Displays evidence, arrows, safety cost and uncertainty where applicable. | A preview line, a verified continuation and a human reply forecast carry different levels of evidence. |

State is held in React memory. There is no account system, persistent user library, cross-device sync or chess-site ingestion service. Keep the source PGN separately. A new import or reload can discard work. No production deployment or external transfer was performed during this handoff.

### Five-minute demonstration

1. Paste [UV0325pL](benchmarks/runs/thousand/examples/UV0325pL.pgn), replay to **23.Be4**, select Black and try **23...Rxc3 24.bxc3 d5**. The paired experiment recovered this sacrifice. The deeper engine chose the same three half-moves.
2. Try [TSzhUsqa](benchmarks/runs/thousand/examples/TSzhUsqa.pgn) after **30.Rg2**. Black played **30...Bg4**. White took with **31.fxg4**, while the full engine preferred **31.e6**. This explains why the detector explicitly checks acceptance.
3. Contrast [BlKSRxxG](benchmarks/runs/thousand/examples/BlKSRxxG.pgn) after **25...Ra7**. White chose **26.Rxf5+**. The deeper engine agreed, yet the revised policy withheld the award because another decisive continuation existed. This is the most useful starting point for the next experiment.
4. For a historical path example open [Elvctwpw](benchmarks/runs/player-games/examples/Elvctwpw.pgn) after **23.Nb7** and select Black. **23...e3+ 24.Rxe3 Rxc2+** occurred in the game and matched the earlier coach. Recheck it under the current detector. The earlier path results predate the latest scoring changes.
5. For a compact discovery regression, open the Evergreen position as White. The expected move is **Rxe7+**.

```text
1r2k1r1/pbppnp1p/1bn2P2/8/Q7/B1PB1q2/P4PPP/3RR1K1 w - - 0 20
```

Historical labels are recorded observations. Search history, engine builds, worker reuse and changes to the detector can affect a fresh replay. Compare the recorded move, position and search settings before treating a difference as a regression.

## 3. Code map

The app is a React single-page client. Browser Stockfish provides objective move analysis. The only application service in this repository is the optional Maia prediction server. The experiments also use Node, Python and headless Chromium. There is no database migration or application backend to restore.

| File or directory | Responsibilities and entry points |
| --- | --- |
| [src/main.tsx](src/main.tsx), [App.tsx](src/App.tsx), [App.css](src/App.css), [index.css](src/index.css) | Mount the app, render board, timeline and controls, own replay, review, orientation, variation and coaching lifecycles. Start here for UI behavior. |
| [game.ts](src/lib/game.ts) | PGN and FEN validation, initial board, replay positions, move numbers and history-preserving board copies. |
| [openingBook.ts](src/lib/openingBook.ts), [opening data](public/data/lichess-openings.tsv) | Load the bundled positions once, index the first four FEN fields and recognize the position **after** a move. A transposition can receive Book. |
| [stockfish.ts](src/lib/stockfish.ts), [reviewEngine.ts](src/reviewEngine.ts) | Typed worker, UCI parsing, timeouts, search restrictions, cleanup and the full-review retry. The browser uses [these engine assets](public/engine/). |
| [analysis.ts](src/lib/analysis.ts), [labels.ts](src/lib/labels.ts) | Shared played-move entry point `analyzeMove`, depth checks, loss comparisons, final label, reasons and score display. |
| [brilliance.ts](src/lib/brilliance.ts), [motifs.ts](src/lib/motifs.ts) | Heuristic score, potential material offers, motif evidence and proof categories. `verifyBrilliance` is an intermediate assessment. |
| [sacrifice.ts](src/lib/sacrifice.ts), [candidateEvidence.ts](src/lib/candidateEvidence.ts) | Exposed pieces, recapture accounting, realized investments, alternative wins, continuation gaps and explicit verification of accepting a declined offer. |
| [coach.ts](src/lib/coach.ts), [planner.ts](src/lib/planner.ts) | Position-only discovery, setup shortlist, defenses, targets, ranking, cost limits and selection. |
| [maia.ts](src/lib/maia.ts), [humanDifficulty.ts](src/lib/humanDifficulty.ts), [app.py](services/maia/app.py) | Prediction transport, validation, cache, human pressure features and serialized model inference. |
| [benchmarkObserver.ts](src/lib/benchmarkObserver.ts), [challengeObserver.ts](src/lib/challengeObserver.ts), [blindspotAudit.ts](src/lib/blindspotAudit.ts) | Earlier observer and diagnostic paths. Check whether a script executes the full live decision policy before comparing its metrics with app behavior. |
| [scripts/](scripts/), [scripts/comparison/](scripts/comparison/) | Experimental harnesses, sampling, full-network judging, statistics, human validation and release checks. |
| [benchmarks/](benchmarks/), [benchmarks/runs/](benchmarks/runs/) | Older canonical evidence, review sessions and newer versioned observations. The snapshot contains historical failures and intermediate experiments for debugging. |
| [tests/e2e/](tests/e2e/), [tests/scripts/](tests/scripts/), [service tests](services/maia/test_app.py), [CI](.github/workflows/checks.yml) | End-to-end workflows, pipeline invariants, service behavior and automated checks. Unit tests also sit beside the TypeScript modules. |

### State and notation conventions

- A **ply** is one player's move. UI cursor 0 is the initial position. For a cursor of 46, the latest move and grade have index 45. Benchmark indices are zero-based. The diagnostic CSV uses one-based ply numbers. SAN is player-facing notation such as `Rxc3`. Engine moves use coordinates such as `c2c3` with an optional promotion suffix.
- Use `positionAt` or `copyBoard` when repetition history matters. The engine receives the initial position and prior moves when a board has history. A FEN-only clone is fine for a short legality check but loses past repetitions. Work on a copy before testing speculative lines.
- A PV is the engine's predicted principal variation. Its later moves are illustrative until separately checked. One centipawn (cp) equals 0.01 pawn of evaluation. Engine scores use the side to move at the search root. Lichess archive evaluations use White's perspective. Reverse the sign for a Black move. Keep mate scores categorical.
- Scores and labels can be cached per ply. A replacement game must discard old grades. A variation keeps only prefix grades. An asynchronous plan is shown only for the same board object. The manual search trigger resets on board change. The UI cancels stale timers, aborts requests and destroys obsolete workers.
- Full review uses `ReviewEngine`. Selected-move grading and position planning use their own `StockfishClient` instances. Do not assume they all inherit the full-game timeout retry.

## 4. Move grading

### How a verdict is produced

1. Load the opening book and reconstruct the position before the move. `checkMove` asks for best play. Unless the chosen move already matches, it requests a second evaluation restricted to that move. It checks the returned depth, best move and first PV move and replays the continuation for legality.
2. Compare best and played scores from the same position. Numeric loss is the positive part of best minus played. Losing a forced win by mate or allowing a new forced mate receives a severe penalty. The code uses a 300-cp classification penalty in these cases. It does not estimate the distance between two mating sequences in pawns.
3. Screen at depth 12. Opening theory and bare-king conversions do not progress to a brilliance award. The heuristic combines proximity to best play, apparent investment, checks, captures, quiet moves, pressure and development. Motifs supply context. A nominal 60-point threshold for Brilliant and 48 for Great guide the assessment. Neither score is a calibrated probability.
4. The shortlist includes verified candidates, highly scored offers, near-threshold offers within the 8-cp exact-best band, and plausible exposed-piece offers with shallow loss up to 40 cp and a played score of at least −100 cp. The wider screen allows an initially noisy evaluation to recover. A sole legal reply now skips unnecessary deep confirmation.
5. For shortlisted moves, repeat at depths 15 and 18. Both must meet the soundness test. Loss must be at most 25 cp, the mover must avoid a negative mate and remain at least −100 cp, and routine exclusions apply. The move cannot itself be a simple mating finish. The worse of the two losses is stored in `confirmedCost`.
6. Require concrete evidence at both depths. The code can use a realized investment, a verified acceptance line, or an eligible non-sacrifice tactic with a concrete payoff. The last route includes quiet, forcing, strategic and endgame evidence. A later unrelated material swing is insufficient to establish an offered-piece sacrifice.
7. If either confirmation sees a forced win by mate or at least +300 cp for the best move, apply the extra winning-position rule below. Read the final `label`, `evidenceGap`, `confirmation`, `checks`, `acceptance` and `reasons` together. A stable pair of checks alone can describe two rejections. A raw score or intermediate candidate is insufficient for display.

| Ordinary label | Numeric loss in cp |
| --- | ---: |
| Best | 0–8 |
| Excellent | 9–25 |
| Good | 26–60 |
| Inaccuracy | 61–120 |
| Mistake | 121–250 |
| Blunder | 251 or more |

Book, Great and Brilliant use additional evidence. The same grading function is shared by replay, practice moves, whole-game reviews and prospective coach targets. A scoring change can alter the number of paths the coach recommends.

### Sacrifice evidence and inflation control

- The basic values are pawn 1, knight or bishop 3, rook 5, queen 9. An initial capture reduces the apparent cost of the offered piece. A legal capture matters. A pinned piece that cannot legally capture does not establish an offer.
- `investedOffer` follows offered pieces of value at least two through up to eight half-moves. It tracks capture and promotion gains and the next same-square recapture. The actual tracked piece must be taken at a net deficit. An incomplete line with a possible immediate recapture is insufficient. This window misses some long combinations.
- `checkDeclinedOffer` handles offers of the moved piece that the main line does not establish at both depths. The deep cost must be at most 8 cp. It considers one or two legal immediate captures, checks possible recaptures, and searches each acceptance at depths 15 and 18. At the defender's root the score must be at most −150 cp or a negative mate. Check the sign carefully. More than two captures, a king move or promotion fall outside this branch.
- When the position is already winning, require a piece investment or verified acceptance. `alternativeWins` excludes the played move and searches the remaining legal moves at depth 15. Another mate disqualifies the candidate. A numeric alternative of at least +300 cp generally disqualifies it unless the played move demonstrates mate. A declined trap can bypass the alternative check if the root has a numeric evaluation and every tested acceptance loses at least another 200 cp or permits mate at both depths.
- The archive-based “already winning” column in the reports is an independent contextual measure. The live policy uses its own engine evaluations. These two judgments can disagree. The alternative search is shallower than the final confirmation and does not measure how difficult a move is for a person.

### Worker behavior and recovery

The app uses single-threaded Stockfish 18 Lite in a Web Worker and permits one search at a time per client. Depth is clamped to 6–18. Startup has a 9-second limit. Searches have a 20-second limit below depth 15 and 60 seconds at higher depths. A timeout retires the worker. A full review may retry one timed-out search per game with a fresh worker and two principal variations. It retains the same board, requested move and depth, and reads only the first variation's score. Cancellation and startup failure do not restart work.

The offline experiment used a longer deadline on one game. The app still has its normal limits. Retrying with two lines changes the order of the search and may change the resulting evaluation. Preserve retry counts, elapsed time and engine configuration in comparisons.

## 5. Path coach and Maia

### Separate three questions

| Question | Input given to the algorithm | What constitutes evidence |
| --- | --- | --- |
| Did the player make a brilliant move? | Position, prior moves and the actual move | Final played-move verdict compared with expert judgments, plus engine soundness |
| Can the coach find one now? | Position and prior history only | A valid recommendation without revealing the recorded or puzzle move |
| Can a setup lead to a future opportunity? | Position and prior history only | A safe setup, a credible reply and a separately verified target on the resulting board |

Do not use a supplied solution to generate a search recommendation. Revealing the first two moves and testing the third measures recognition. It cannot measure discovery. When the player chose a different setup, the historical reply says nothing about what they would have played against the proposed setup.

### Search sequence

1. `searchPosition` stops at terminal boards. It tests the engine's depth-12 first choice with the shared detector. A verified immediate candidate inside the cost budget takes priority.
2. `extendImmediate` can display a further target only after analyzing the resulting position separately and confirming the displayed defense at 15 and 18. A failed extension still leaves the immediate recommendation available.
3. If needed, screen legal moves at depth 6, sort alternatives by heuristic score minus loss and examine up to `4 + floor(creativity / 25)` alternatives. The creativity setting ranges from 0 to 100. Its setup loss budget is `round(10 + 0.2 × creativity)` cp. Default 50 means six alternatives and 20 cp. It changes search width and cost tolerance. It does not relax the played-move soundness threshold.
4. Retain the engine baseline and up to two high-ranked alternatives as setups. A score below 45 is allowed only for the engine's first choice. This quiet branch checks just the engine defense. The other branches merge the top three human replies, best engine defense and up to two forcing captures or checks, deduplicate and cap the set at five. An engine or forcing seed carries no invented human probability.
5. After each reply, rebuild the future board and assess the engine's target and any distinct legal suggestion from the earlier line. Each target must independently qualify as Brilliant. The planner cannot guarantee discovery of an idea outside this shortlist.
6. Confirm each eligible setup at depths 15 and 18 against the same baseline for that depth. Reject a changed best defense, an unsafe setup, loss of a forced win or an incomplete search. Compare the worst confirmed cost on a common zero baseline. A rejected favorite must not eliminate another eligible setup.
7. `rankSetupMoves` combines strength (45%), expected brilliance weighted by predicted reply probability (25%), practical pressure (15%) and setup score (15%). The selection rule admits a verified target against the engine defense, or a human-conditional route with setup score at least 45, verified probability mass at least 50% and expected brilliance at least 55. The display prefers a verified engine reply, then the most probable verified reply.

A safe setup may have its interesting target only against a human-like reply. The engine defense can prevent the tactic. Make that distinction visible in future UI work. The code does not search a complete game tree or prove a forced combination against every defense.

### Maia data flow

The default UI starts with coaching and Maia enabled, White selected, rating 1500 and creativity 50. The current UI uses one rating for both players. The separate reply experiment supplied the two recorded ratings, clamped to 800–2800. Reproduce that difference deliberately.

- The browser posts FEN, active rating, opponent rating and a request for eight moves to `/api/maia/predict`. Engine-only mode avoids this request. The model does not receive the whole PGN through this API.
- The client has an eight-second request budget, retries one 429, 502, 503 or 504 response, validates move legality, duplicate moves, probabilities and expected score, and shares in-flight requests. Its in-memory cache holds at most 128 entries for five minutes.
- The FastAPI service exposes `GET /health` and `POST /predict`. It loads Maia2 rapid once, serializes inference, limits active and queued requests to eight by default, and retries one inference failure. Relevant environment variables are `MAIA_WARMUP`, `MAIA_MAX_PENDING` and `MAIA_INFERENCE_RETRIES`. Invalid or finished positions receive 422, overload 429 and runtime failure 503.
- Model failure switches the coach to engine and forcing replies and exposes degraded state. Track this separately from a clean model-assisted result. Maia forecasts human behavior. Its move probability does not establish soundness or creativity.

## 6. Evidence timeline

Read dated run artifacts alongside the code. The original [roadmap](ROADMAP.md), [integration notes](INTEGRATIONS.md), [benchmark overview](BENCHMARKS.md), [restart plan](RESTART_PLAN.md) and [accuracy protocol](ACCURACY_PROTOCOL.md) record design intent and earlier work. Some “next” steps in those files have since been implemented. The latest controlled comparison is in [section 7](#7-latest-comparison).

### Restart and replay experiments

- [Restart report](benchmarks/runs/RESTART_RESULTS.md). The 208 development positions combined 108 provisional annotations, 60 supplied puzzle moves, ten discovery controls and 30 path puzzles. The early detector found two of eight annotated positives. The coach found the Evergreen move and stayed silent on nine controls. In the first 30 path puzzles it produced 11 immediate candidates and one explicit path.
- [Structural stress run](benchmarks/runs/restart-stress.json). The deterministic opening-based sample recorded 10,000 cases, 50,000 checks and 3,808 unique positions with zero failures. It contained no endgames. These checks test mechanical behavior on generated cases, separate from accuracy on real games.
- [Replay and quiet setups](benchmarks/runs/REPLAY_RESULTS.md). Searching the quiet engine-best setup recovered puzzle 006NL. The revised two batches of 30 puzzles produced five explicit paths, 20 immediate recommendations and 35 abstentions. The five paths matched the puzzle lines. The batches used different settings, including different Maia availability. They cannot establish human brilliance recall.

### January pilot on 100 real games

The [pilot report](benchmarks/runs/player-games/README.md) covers 70 blitz and 30 rapid games, 6,824 half-moves and 99 alerts in 41 games. The full engine matched the exact best move in 76 cases and supported 95 within the soundness rule. Of 99 alerts, 50 already had mate and another 29 were at least three pawns ahead. This prompted stricter conversion checks. The revised comparison later reran both policies on a different sample, so compare columns within that experiment.

The path tests used the same January games. They supplied only history through the decision point. Settings included Maia, creativity 50 and a 20-cp root budget.

| Search | Positions | Immediate | Explicit three-ply path | No suggestion | Sound first move |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier coach, one selected position per game | 100 | 5 | 1 | 94 | 6/6 |
| Revised coach, identical roots | 100 | 3 | 0 | 97 | 3/3 |
| Revised coach, other roots after a large error | 80 | 3 | 4 | 73 | 6/7 |

The earlier sole path depended on a defense that the stronger judge did not rank first. In the two revised groups, 9 of 10 recommendations met the cost test. The immediate **Nb5** failed at 45 cp and remained outside budget at 36 cp on depth-21 recheck. The full engine agreed with all three moves of each of four suggested paths. Only two historical players chose the setup. Both opponents played the displayed defense and one player found the target. Four lines are too few to estimate path precision. The 80 tactical roots were selected after a large preceding error and cannot estimate everyday opportunity frequency.

[Maia reply records](benchmarks/runs/player-games/replies.json) show the actual reply ranked first 48/100 times and in the top three 64/100 times. Removing two forced replies gives 46/98 and 62/98. This is a separate prediction task. No calibration or learning benefit follows from those hit rates.

**Current gap.** The new 1,000-game experiment measured move classification. It did not rerun the path coach across those games. The current detector is shared by the coach, so the earlier four paths might change. Record new planner results independently.

## 7. Latest comparison

The [full report](benchmarks/runs/thousand/README.md) and [method](benchmarks/runs/thousand/METHOD.md) are the primary evidence. The [source games](benchmarks/runs/thousand/sample.json) are a convenience sample of 646 rated blitz and 354 rated rapid games from the [Lichess open archive](https://database.lichess.org/). They are the first qualifying records from a 16 MiB prefix of the February 2024 standard archive, all from one date. No duplicate game ID or complete move sequence was found across these games and the January pilot. Players and common positions may recur.

The same **67,822 played moves** went through both policies. The revised search ran first. The [pilot decision code](scripts/comparison/pilot.ts) reused matching engine results per position, search restriction and depth. Three searches were pilot-only. This controls much of the search variance. The pilot shares underlying components with the app, so preserve the snapshot before changing them. These are paired policy results, not two fully isolated historical builds.

### Main results

| Measure | Pilot policy on new games | Revised policy on the same games |
| --- | ---: | ---: |
| Candidate labels | 1,087 | 158 |
| Games with a candidate | 533 | 133 |
| Exact match with full Stockfish 18 at depth 19 | 853/1,087 (78.47%) | 137/158 (86.71%) |
| Within 25 cp of best or preserving a winning mate | 1,060/1,087 (97.52%) | 156/158 (98.73%) |
| Alerts with an archived forced mate for the mover | 485 | 12 |
| Other alerts at least three pawns ahead | 393 | 41 |
| Share of alerts in these winning categories | 80.77% | 33.54% |
| Qualifying accepted sacrifices outside those categories | 15/34 (44.12%) | 29/34 (85.29%) |
| Qualifying accepted sacrifices in those categories | 28/56 (50.00%) | 18/56 (32.14%) |
| Qualifying accepted sacrifices overall | 43/90 (47.78%) | 47/90 (52.22%) |

The revised detector kept 103 previous alerts, added 55 and removed 984. Of the additions, 54 passed the deeper check. Of the removals, 958 also passed. Good engine play is common among moves the detector now withholds. Forty-five revised alerts had explicit acceptance evidence. The two revised disagreements were **46...Rxh7** in N3tHdoym, losing 83 cp while still winning decisively, and **14...Bxa2+** in w2FWfsdG, losing 39 cp and ending at −123 cp for Black.

The [90-case diagnostic CSV](benchmarks/runs/thousand/sacrifices.csv) starts from actual immediate captures. The reference script found 632 potential investments after filtering legal recaptures, book moves and sole replies. Archived score criteria retained 103. Full-network adjudication retained 90 with an acceptable outcome. Both policies found 25, only the revised policy found 22, only the old one found 18 and both missed 25. The CSV includes FEN, move, reply, link, scores and decisions. It reveals the answers and must stay outside blind review.

The [depth-19 audit](benchmarks/runs/thousand/audit.jsonl) includes 1,178 unique positions across both policies and the reference cases. The judge used the full Stockfish 18 network with cold searches, retaining history. When the played move differed from best, it searched the played move separately. The judge and browser engine are related. **98.73% measures engine support among alerts. Human brilliance precision and recall remain unknown.** Immediate accepted offers cover only one subset of sacrifices. The study cannot establish performance on declined sacrifices, all tactical motifs or other rating and time-control distributions.

### How to interpret changes

The [paired intervals](scripts/comparison/intervals.mjs) resample games 5,000 times. Effects below are revised minus previous, in percentage points. Negative change is desirable for the first measure.

| Measure | Observed change | 95% bootstrap interval |
| --- | ---: | ---: |
| Winning-position share among alerts | −47.23 | −54.27 to −39.83 |
| Coverage outside clear wins | +41.18 | +21.62 to +61.11 |
| Overall accepted-sacrifice coverage | +4.44 | −9.30 to +18.75 |
| Engine support | +1.21 | −0.68 to +2.77 |

The strongest evidence concerns selectivity and coverage outside wins. The intervals for overall coverage and engine support span zero. Do not advertise a statistically established overall improvement. The [earlier annotation rerun](benchmarks/runs/thousand/checks/summary.json) rose from 3/8 to 5/8 positives with 0/100 negative alerts, a useful development check on familiar examples.

### Recovery exception

The ordinary run completed 999 games. The last one, **xfcjrMjQ**, stalled on a forced reply and several exceptionally expensive searches. The recorded [recovery patch](benchmarks/runs/thousand/recovery.patch) skips confirmation of sole legal replies and adds a cold two-line retry after a timeout. It retains the scoring thresholds. The [offline runner](scripts/comparison/extended.mjs) allowed 600 seconds per search on the replacement worker. This extra time applies only to the measurement. Both policies saw the same evidence. The 77-move recovery completed with one retry. Across the completed game records there were seven cold retries. Failed attempts were not counted as no-alert games.

The archive records original and recovery identities in [complete.json](benchmarks/runs/thousand/paired/complete.json). The recovered game contributed three previous alerts, no revised alerts and no reference cases. Excluding it gives 97.51% versus 98.73% engine support. The separate depth-19 judge also needed longer wall time on hard positions. It retained depth 19. The recovery means a single uninterrupted, untouched evaluation of the current build on all 1,000 games has yet to be done.

## 8. Verification and reproduction

### Software tests

The handoff rerun passed **163 tests**, plus the build, lint, benchmark schema and whitespace checks. The local service reported a loaded rapid model before the Chromium run. It was stopped after the suite. Evidence is saved as [core checks](handoff-evidence/handoff-checks.txt) and [browser checks](handoff-evidence/handoff-browser.txt). The previous completed [core](handoff-evidence/previous-core-tests.txt) and [browser](handoff-evidence/previous-browser-tests.txt) logs are preserved separately. Do not add repeat runs to the test count.

| Layer | Passed | Examples of coverage |
| --- | ---: | --- |
| Vitest | 106 | Replay legality, labels, offers, pins, recaptures, depth checks, ranking, two-line parsing, timeouts and cancellation |
| Node pipeline | 30 | Observation identities, confusion metrics, confidence limits, case integrity, review and promotion rules |
| Python service | 5 | Capacity and failure handling, resource recovery and model behavior with test doubles |
| Playwright | 22 | Actual browser worker, imports, replay, variations, grade display, setup discovery, cancellation, stale state, model fallback, real Maia and layout |

Use the root commands below. The explicit Vitest options limit CPU contention. For a standard run, `npm test` combines the core and Python service suites. Browser tests run separately.

```sh
npm run build
npm run lint
npx vitest run src --maxWorkers=2 --testTimeout=60000
npm run test:benchmark-schema
npm run test:corpus-pipeline
npm run test:maia-service
npx playwright install chromium --only-shell
npm run test:e2e -- --workers=1
```

With Maia running and ready, use `npx playwright test --workers=1` for all browser tests or `npm run test:e2e:maia -- --workers=1` for just the Maia subset. Playwright uses 127.0.0.1 port 4173 and a Vite test server. Check for a stale existing server before debugging inconsistent results. The CI workflow on push and pull request uses the ordinary browser subset. Real-model tests are an optional manual workflow input. The existence of this workflow does not establish a successful remote run.

### Recreate the reports without engine searches

Run from the root with Node and the locked dependencies installed. Use these commands before changing the code. The final command checks that the recovery patch can be reversed without applying it.

```sh
node scripts/report-player-games.mjs | cmp - benchmarks/runs/player-games/results.json
node scripts/comparison/report.mjs | cmp - benchmarks/runs/thousand/results.json
node scripts/comparison/export-sacrifices.mjs | cmp - benchmarks/runs/thousand/sacrifices.csv
git apply --reverse --check benchmarks/runs/thousand/recovery.patch
```

All three saved outputs matched during handoff. These are consistency checks of recorded evidence. The expensive search was not repeated during packaging. When using a source-only extract, Git-dependent scripts may need a repository as described in section 1.

### Plan a new engine experiment

Keep the supplied run tree intact. Use an isolated working copy for experiments that write to fixed paths. Many scripts deliberately refuse to overwrite existing outputs. Several read fixed inputs from the January and February folders. Changing an output directory alone will not change the dataset.

| Operation | Entry point | Notes |
| --- | --- | --- |
| Small app comparison | [measure-app.mjs](scripts/measure-app.mjs) | Playwright and local Vite. Supports TASK, ENGINE_ONLY, PATH_OFFSET and PILOT_PORT. Answers remain outside the browser search. |
| Player sample | [sample-player-games.mjs](scripts/sample-player-games.mjs) | Takes a decompressed PGN prefix, skips the incomplete final record and selects eligible games. Default January pilot and optional February thousand mode are tied to their original sources. A new month needs explicit source metadata. |
| Pilot search and review | [measure-player-games.mjs](scripts/measure-player-games.mjs) | Modes sample, tactics and full. Reads the January sample. Separate scripts audit [plans](scripts/audit-player-plans.mjs), [alerts](scripts/audit-player-alerts.mjs) and [actual replies](scripts/measure-replies.mjs). |
| Paired move classification | [measure.mjs](scripts/comparison/measure.mjs), [pilot.ts](scripts/comparison/pilot.ts) | Fresh review engine per game. Saves completed games and the union of alerts. Reuse a directory only for a matching resume. |
| Sacrifice reference | [reference.mjs](scripts/comparison/reference.mjs) | Selects accepted material investments from historical play and archive evaluations independently of alerts. |
| Full-network audit | [audit.mjs](scripts/comparison/audit.mjs), [judge](scripts/full-engine-judge.mjs) | Parent writes one completed row per distinct game and ply. WORKERS defaults to four for the audit. JUDGE_TIMEOUT_MS changes time, not depth. |
| Interrupted run | [extended.mjs](scripts/comparison/extended.mjs), [merge-recovery.mjs](scripts/comparison/merge-recovery.mjs) | For the recorded exception. Verify IDs, all moves, fingerprints and missing rows first. Never merge partial, duplicate or substituted games. |
| Statistics | [report.mjs](scripts/comparison/report.mjs), [intervals.mjs](scripts/comparison/intervals.mjs), [CSV export](scripts/comparison/export-sacrifices.mjs) | Checks alert identities, score rules, missing cases and comparison counts. The CSV is unblinded. |
| Earlier corpus and release work | [review guide](benchmarks/review/README.md), [schema](benchmarks/CORPUS_SCHEMA.md), [scripts](package.json) | Separate tooling for coverage, evidence ledgers, human review, stress testing and promotion. Several commands regenerate canonical files. Inspect outputs first. |

Use a new output directory for a smoke run in a Git working copy.

```sh
ENGINE_ONLY=1 TASK=annotation,discovery npm run measure:app -- benchmarks/runs/next-smoke
```

For complete historical steps follow [METHOD.md](benchmarks/runs/thousand/METHOD.md) and [the January evidence notes](benchmarks/runs/player-games/README.md#evidence-and-reproduction). The stored game samples contain move sequences and evaluations. The raw compressed archive prefixes are unnecessary for report generation and are not in the transfer. For a new study record source, sample criteria, exclusion list, commit and dirty status, source fingerprint, browser, engine build, model hash, settings, elapsed time, attempts and failures. Freeze both policies' dependencies if you change shared code.

### Debugging guide

| Symptom | First check |
| --- | --- |
| Worker fails to load | Serve the site over HTTP. Check the JS and WASM requests under /engine and the opening file under /data. Verify binary hashes against the manifest. |
| No path appears | Check side to move, coaching/manual mode, replay state and terminal status. Inspect setup rejection traces, changes in defense and cost before changing thresholds. |
| Brilliant score looks high but no award | Inspect the final evidence gap, both depth checks, mate state, legal captures, material balance and alternative win. Record the actual reason. |
| Maia is unavailable | Check /health, model directory, working directory, Python environment and proxy. Keep the engine-only result and mark degraded operation. |
| Review stalls | Log game ID, zero-based index, history, search restriction, requested depth, timing and retry count. Reproduce alone. The pathological positions in xfcjrMjQ begin around 29.Rxf2, 29...Qxg3+, 30.Rg2 and 31...Qh3+. |
| Reproduction refuses to resume | Compare the input, source, engine and book identity. Start a new directory if anything differs. Preserve prior evidence. |
| Report totals differ | Confirm case-sensitive IDs, zero-based indices and the combined recovery record. Avoid counting the extra retry row twice. The January completed review is split between played and recovered. |

## 9. Risks and open issues

### Release status

The current [readiness output](handoff-evidence/readiness.json) says **NOT_PRODUCTION_READY**. It checks the canonical locked benchmark, separate from the newer game experiments. Run `npm run readiness` to inspect it. The enforcing command `npm run readiness:enforce` exits unsuccessfully while the gates are unmet. The recorded challenge set meets its 1,500-case structural count. The locked manifest has only ten cases, one positive, nine negatives and six categories. None has the required independent review evidence. The canonical engine observations are stale for the current source fingerprint. The statistical quality gate is unmet.

The existing policy calls for at least 100 positives, 1,000 negatives, ten motif categories and corresponding sourcing, evidence and review conditions. The [accuracy protocol](ACCURACY_PROTOCOL.md#report-and-release-decisions) gives played-move targets of at least 95% expert precision, at least 80% recall, at most 1% false positives and at least 98% depth stability. The proposed discovery and path goals require their own validation. No current result establishes these targets. A clean software suite and an engine agreement rate cannot substitute for a reviewed holdout.

### Independent review

1. Read the [human validation procedure](benchmarks/review/HUMAN_VALIDATION_PROCEDURE.md). Its frozen older baseline and the newer working tree are different. Keep each review session tied to its own predictions and revision.
2. The [older packet](benchmarks/review/human-review/README.md) and the [January packet](benchmarks/runs/player-games/review-packet/README.md) serve different purposes. The January set contains 99 alerts and one sampled non-alert from each game, 199 cases. No independent judgments are claimed. The February sacrifice CSV is diagnostic only.
3. Separate the coordinator from two independent reviewers. Give each reviewer the blinded cases and their own blank template. Keep private mappings, labels, probabilities, game links where identifying and engine predictions with the coordinator. Do not fabricate reviewer identities, verdicts or agreements.
4. Freeze data and scoring before showing results. Separate development and final evaluation by game and study, check transpositions and overlaps, record inclusion probabilities for negative sampling and preserve disagreements. Apply task-specific grading. A move may be strong, obvious, imaginative, an only move or a conditional trap for different reasons.
5. Use the validation and review scripts described in the packet documentation. Keep reject and unresolved cases visible. A handpicked set of spectacular moves will overstate precision for ordinary users.

### Operational boundaries

- There is no verified public release, deployment pipeline for the Python service, persistent database, authenticated API, production capacity test or measured learning benefit. The fast local setup does not demonstrate mobile or public-service performance.
- Keep the local service bound to loopback during development. Before a public deployment decide how to route requests, protect the endpoint, limit resource use, handle logs and explain transmission of board positions and ratings. Treat imported game metadata as potentially identifying.
- Preserve [Stockfish notices](public/engine/Copying.txt) and [opening data attribution](public/data/LICHESS_OPENINGS_COPYING.txt). Before redistribution check the obligations for the exact engine build, source availability, model weights and all third-party assets. Do not assume the entire repository has one license.
- The detector can miss delayed or indirect offers, long combinations, defensive resources and quiet play, especially in winning or losing positions. The best alternative is checked at one depth. Search stability, model reliability and actual human difficulty remain distinct concerns.

## 10. Continuation plan

The following is a recommended work order. Product priorities can change. Keep the archived comparisons as development evidence.

### A. Audit the 43 missed accepted sacrifices

Start with [sacrifices.csv](benchmarks/runs/thousand/sacrifices.csv) and filter Revised alert to false. There are 38 in already-winning positions and five outside them. Of the 43 misses, 18 were flagged by the earlier policy and 25 were missed by both. Reconstruct from [sample.json](benchmarks/runs/thousand/sample.json) when history matters. Use the game ID and the CSV ply minus one.

The paired log stores detailed decisions only for the union of alerts. Cases missed by both need a fresh diagnostic replay. Record the screen score, candidate reason, both depth scores, relevant legal captures, same-square recapture, net balance, PV evidence, acceptance lines and best alternative. Distinguish rejection by the winning rule from shallow screening, lack of a verified investment, an unstable line or genuine unsoundness. Do not presume that all 43 deserve a brilliant label.

**First experiment.** Compare the current rule against a variant that verifies the competing win again at depth 18 and records how the alternative wins. Ask reviewers whether an independently creative investment remains exceptional even with a simpler win available. Include 26.Rxf5+ in BlKSRxxG, routine Bxf3 in Uc67rR5N and the two depth-19 disagreements. Preserve the soundness limit. Measure added alerts, removed alerts, time cost, and accepted-sacrifice coverage separately in and outside wins. Use unseen games for the final comparison.

### B. Test the current path coach

Recheck the four January examples and known negative boards as regressions. Then sample fresh roots from completed games before looking at future moves. Include ordinary roots and an explicitly separate tactical cohort. Compare engine-only and Maia-assisted modes on identical roots, with identical budgets and full history. Record immediate hits, displayed routes, abstentions, timeouts, degraded runs and rejection stage. Audit setup, defense and target with a stronger search and test alternate defenses. Count how often a player actually reaches the proposed position separately. Investigate the earlier Nb5 budget violation. Report conditional opportunities separately from paths that survive best defense.

### C. Make recovery reliable for players

Profile the pathological game with time per search, depth, nodes and worker restarts. Verify one cold retry preserves the position, requested move, cancellation and depth. Consider a resumable review with an explicit unresolved state for pathological plies. Avoid caching a timeout as a negative. Measure latency on realistic hardware before increasing search width.

### D. Prepare a release-quality evaluation

Recruit independent reviewers with the owner's approval, preserve blind mappings, and build a fresh locked corpus. Keep the development set visible but separate. Freeze thresholds, collect uncertainty intervals and reproduce evidence from a clean revision. Update the canonical observations and evidence ledger only when the new evidence actually supports them. Revisit product experience, performance and distribution after the claims are defensible.

### Brief for the next agent

> Read HANDOFF.md and the thousand-game report. Preserve the existing working tree and archived evidence. Reproduce the summaries before changing code. Start with the 43 missed sacrifices and explain the rejection causes. Test changes on the same development positions, preserve routine-win controls, then evaluate on fresh games. Keep played-move recognition, position-only discovery, future paths and human forecasting separate. Explain uncertainty plainly to the owner.
