# Next-Level Chess Intelligence Integrations

This plan prioritizes independent evidence sources over additional hand-tuned bonuses.

## Recommended stack

### 1. Lichess open evaluation and puzzle databases

**Priority: highest for benchmark construction**

Lichess publishes CC0 datasets containing hundreds of millions of Stockfish-evaluated positions and millions of rated, tagged puzzles. The evaluation records include FEN, search depth, node count, multiple principal variations, centipawn or mate scores, and concrete lines.

Use these datasets to:

- generate hard tactical positives and tempting negative alternatives
- compare local Stockfish results with much deeper stored analysis
- create motif-specific benchmark slices
- test top-1, top-3, and top-5 candidate discovery
- prevent tuning against only famous handcrafted examples

Do not treat every puzzle as Brilliant. Puzzles provide verified tactical and motif evidence, not creative judgment.

### 2. Maia-3

**Priority: high after runtime compatibility testing**

Maia-3 uses the Chessformer architecture and is the successor to Maia-2 for human chess modeling. Evaluate it offline against the same hidden human-move test set before replacing Maia-2.

Use it for:

- human discoverability
- natural-alternative ranking
- rating-aware reply trees
- practical path probability

Never use Maia probability as objective chess proof.

### 3. Leela Chess Zero

**Priority: high as an independent second opinion**

Lc0 combines neural-network evaluation with MCTS and can disagree meaningfully with alpha-beta/NNUE Stockfish in strategic positions. Use engine agreement and disagreement as evidence:

- Stockfish verifies tactical soundness
- Lc0 contributes strategic and policy evidence
- disagreement triggers deeper analysis instead of automatic Brilliant classification

Lc0 should not replace Stockfish. It should be an independent verifier, especially for quiet and positional candidates.

### 4. Syzygy tablebases

**Priority: highest for positions with seven or fewer pieces**

Syzygy provides exact win/draw/loss and distance-to-zero information. In supported endgames it must override heuristic evaluation.

Use it to:

- reject incorrect endgame brilliance
- verify only moves and defensive resources
- distinguish winning, drawing, and losing transformations exactly
- benchmark promotion and sacrifice ideas with ground truth

### 5. Official Lichess chess-openings dataset

**Priority: medium-high**

Replace the current curated opening subset with the official CC0 ECO dataset. It includes UCI lines, opening names, EPD positions, and transposition-aware entries.

This will make Book labeling comprehensive and reproducible without calling online APIs during analysis.

### 6. Classical EPD suites and Strategic Test Suite

**Priority: medium for engine and motif regressions**

Use curated tactical and strategic suites such as Arasan and STS as external regression inputs. They test difficult best moves, avoid moves, and positional concepts, but are not direct Brilliant labels.

### 7. Expert-reviewed brilliance corpus

**Priority: essential before public accuracy claims**

No available engine dataset supplies authoritative human creative judgment. Build a blinded corpus reviewed by titled players with:

- Brilliant / candidate / great / ordinary / unsound labels
- motif and goal annotations
- best defenses and counterfactual alternatives
- confidence and reviewer agreement
- separate tactical, quiet, defensive, strategic, and endgame categories

## Required evidence hierarchy

1. Legal chess state
2. Syzygy truth when applicable
3. Stable deep Stockfish proof
4. Independent Lc0 agreement or documented disagreement
5. Counterfactual and compensation proof
6. Motif and goal evidence
7. Maia human-difficulty evidence
8. Expert creative judgment

An LLM may explain stored evidence but must not create chess facts.

## Accuracy program

- Maintain tuning, validation, and locked test splits.
- Report precision, recall, and false positives by brilliance category.
- Include attractive but unsound sacrifices and ordinary best moves as hard negatives.
- Run browser-level tests through Stockfish, Maia, planner, and UI boundaries.
- Add benchmark cases before fixing every discovered false positive.
- Never weaken a failing benchmark merely to make a release pass.

## Immediate implementation sequence

1. Formalize and validate the benchmark manifest.
2. Import the official Lichess opening dataset offline.
3. Add Syzygy probing for supported endgames.
4. Build a sampled Lichess puzzle/evaluation benchmark importer.
5. Prototype Lc0 as a backend verifier.
6. Evaluate Maia-3 against Maia-2 before migration.
7. Begin expert review of the locked brilliance corpus.
