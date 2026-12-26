# Brilliance Lab

**Reading this as another agent or reviewer?** This public repository is a read-only snapshot for everyone except its owner. Clone it, then follow [Development](#development) to run and test it. Current work:

- [Why the detector rejected 43 sacrifices](benchmarks/runs/miss-audit/README.md) is finished.
- The app now gives a move [the same grade alone and in a whole-game review](benchmarks/runs/consistency/README.md). Another agent's audit found that it did not.
- A detector change from the first study was tried and then removed, because it failed its own rule once grading was consistent. It is kept in [scripts/comparison/candidate](scripts/comparison/candidate).
- [Future Paths](benchmarks/runs/paths/README.md) was tested on 320 new positions. Its suggestions were sound, but it suggested nothing on 200 ordinary positions.
- Start with the [continuation note](CONTINUATION.md) for the current state and next steps.
- Four `*.private.json` files are left out on purpose. They are the answer keys for the blinded human review. `HANDOFF_MANIFEST.sha256` still lists them, so a checksum run reports those four as missing. It also reports edited files, such as this one, as changed.
- `.github/workflows/checks.yml` is not uploaded yet, because GitHub needs an extra permission for workflow files.
- The Maia weights and installed packages are not included. See [Development](#development).

**Continuing development?** Start with the [engineering and research handoff](HANDOFF.md) for setup, architecture, saved experiments, limitations and the next work items.

Replay a completed game, explore a variation and look for tactical opportunities with browser Stockfish and optional Maia reply forecasts.

**Research preview.** Read the [1,000-game detector comparison](./benchmarks/runs/thousand/README.md), [100-game evaluation](./benchmarks/runs/player-games/README.md), [replay and path update](./benchmarks/runs/REPLAY_RESULTS.md) and [restart results](./benchmarks/runs/RESTART_RESULTS.md) before interpreting a label. Independent review is still pending.

## Try it

1. Load the example game or paste a PGN. Choose **Replay game** below the board. Each move stays on screen while Stockfish grades it. Pause to inspect the feedback, or use **Play from here** to continue. With continuous coaching on, selecting a move in the timeline also grades it. Choose **Analyze game** for a full review.
2. Select an earlier move, click **Try a variation**, and drag the pieces to play both sides. Use **Return to game** to restore the original line and its analysis. Returning or importing a new position discards the practice branch.
3. Choose your side for automatic coaching. With coaching off, choose **Find brilliance path** for a single search. The coach checks immediate moves first. A future path shows a setup, a reply and a target. The creativity slider changes the search width and the setup budget from 10 to 30 centipawns.
4. The move analyzer screens at depth 12. Candidates require agreement at depths 15 and 18. A blank search can miss a tactic. Engine lines are examples and scores are heuristics.
5. Turn **Use Maia for replies** off for local engine-only analysis. When enabled, the browser sends positions and rating settings to the configured Maia endpoint. It falls back to engine replies if that service fails.

## Development roadmap

Start with the [restart plan](./RESTART_PLAN.md) for the repair sequence and the [accuracy protocol](./ACCURACY_PROTOCOL.md) for separate tests of played moves, discovery and future paths. These documents include later work and release criteria. The original roadmap below records the longer-term vision.

The evidence model, verification gates, benchmark requirements, and phased plan for evolving this MVP into a trustworthy brilliant-move detector and Brilliance Path Coach are documented in [ROADMAP.md](./ROADMAP.md). Reproducible checks, discovered failures, fixes, and current limitations are tracked in [BENCHMARKS.md](./BENCHMARKS.md).

Candidate data, model, tablebase, second-engine, and expert-review integrations are prioritized in [INTEGRATIONS.md](./INTEGRATIONS.md). The locked regression inventory is machine-validated from [benchmarks/manifest.json](./benchmarks/manifest.json) during `npm test`.

## Development

Use Node 24 or 26 and install dependencies for the host architecture. Run from the project root.

```bash
npm ci --ignore-scripts
npm run dev
```

### Validation

```bash
npm run test:core
npx playwright install chromium --only-shell
npm run test:e2e -- --workers=1
# After preparing the Python environment below
npm test
# With the real Maia server running
npm run test:e2e:maia -- --workers=1
npm run lint
npm run build
```

## Maia service

Maia runs as a separate Python service because its PyTorch model is too large for the browser. It requires Python 3.10–3.12:

```bash
cd services/maia
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000
```

The Vite development server proxies `/api/maia` to this service. The service warms the model on startup and may download weights. Check the runtime field at `http://127.0.0.1:8000/health` before running model tests.

## Technology and licensing

- React, TypeScript, Vite
- `react-chessboard` under the MIT license
- `chess.js` for legal moves and PGN/FEN handling
- Official `lichess-org/chess-openings` ECO/EPD data under CC0 for offline Book labels and transpositions

Stockfish is isolated behind a typed Web Worker adapter with bounded depth and timeouts. The Maia service runs separately. The included Stockfish assets are GPLv3 and their license is provided by the `stockfish` package. This project is intended for learning, imported-game analysis, and play against the application, not live assistance in rated games.
