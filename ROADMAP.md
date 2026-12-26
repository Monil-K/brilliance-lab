# Brilliance Lab Development Roadmap

## Product contract

Brilliance Lab has two distinct responsibilities:

1. **Brilliant Move Detector:** find and verify a brilliant move available in the current position or classify a move already played.
2. **Brilliance Path Coach:** recommend objectively safe setup moves that may create a future brilliant opportunity, then recalculate after every opponent response.

A move must never earn a Brilliant label from creativity bonuses alone. Objective soundness and defensive verification are hard gates.

## Current state

### Working foundations

- Legal PGN/FEN replay and interactive board
- Local Stockfish 18 Lite worker
- Move-quality classification from engine loss
- Maia-2 prediction service
- Immediate sacrifice-oriented brilliance heuristic
- One-ply future opportunity search over likely, engine, and forcing replies
- Unit, browser, responsive-layout, and real Stockfish workflow tests

### Critical limitations

- `assessBrilliance()` is a hand-tuned heuristic centered on apparent sacrifices, checks, attacked material, and king pressure.
- A piece moving to an attacked square is treated as an apparent sacrifice without proving that the piece can or should be captured.
- Quiet moves receive a generic bonus rather than proof of a difficult strategic or tactical purpose.
- Move scores use shallow, fixed-depth Stockfish searches and are not checked for stability.
- The planner evaluates only Stockfish's best continuation after each sampled response. It does not search multiple creative continuations.
- Response probabilities mix normalized Maia probabilities with invented engine/forcing weights, so the displayed opportunity percentage is not calibrated.
- The path horizon is one setup move, one opponent reply, and one target move.
- No motif engine, goal engine, compensation ledger, counterfactual proof object, or expert benchmark exists yet.
- The UI calls candidates “verified” more strongly than the current evidence supports.

## Evidence model

Replace a single opaque score with a structured report:

```ts
type BrillianceEvidence = {
  soundness: EngineProof
  alternativeComparison: AlternativeProof
  defensiveSurvival: DefenseProof
  materialInvestment: CompensationProof
  goal: GoalEvidence
  motifs: MotifEvidence[]
  humanDifficulty: HumanDifficultyEvidence
  creativity: CreativityEvidence
  confidence: 'insufficient' | 'candidate' | 'verified'
}
```

The final aggregator should consume this evidence. It should not independently invent chess facts.

## Phase 1: trustworthy engine evidence

1. Normalize engine scores to the player whose move is being judged.
2. Add MultiPV candidate analysis instead of repeatedly forcing every legal move at low depth.
3. Add iterative-depth stability checks for candidate score, best move, and principal variation.
4. Store principal variations and best defensive replies in every assessment.
5. Distinguish mate scores from centipawn scores throughout the domain model.
6. Rename current output to **Brilliance candidate** until verification gates pass.

### Exit gates

- No side-to-move score inversion errors in a dedicated test matrix.
- Candidate evaluation remains within a configured tolerance over the final search depths.
- Every displayed factual claim maps to a stored engine line.

## Phase 2: counterfactual and compensation proof

1. Determine whether an offered piece can be captured legally.
2. Analyze accepting, declining, and best defensive responses.
3. Track material balance, initiative, king safety, forced gain, and recovery horizon.
4. Compare the candidate against natural alternatives and a no-idea baseline.
5. Reject fake sacrifices where compensation disappears under accurate defense.

### Exit gates

- Adversarial unsound-sacrifice suite has zero Brilliant false positives.
- Every sacrifice label includes an accepting line and a verified compensation result.

## Phase 3: motif and goal recognition

Start with deterministic tactical motifs:

- fork, pin, skewer, discovered attack
- removing defender, deflection, attraction
- clearance, interference, zwischenzug
- mating net, promotion breakthrough, perpetual resource

Then add measurable strategic goals:

- improve worst piece
- create or advance a passed pawn
- gain king safety or king-zone pressure
- secure an outpost or key square
- restrict counterplay or execute prophylaxis

Each goal must include before/after features and continuation evidence.

## Phase 4: calibrated human difficulty

1. Use Maia probability only as evidence of human discoverability, never as proof of brilliance.
2. Compare the candidate probability with probabilities of natural alternatives.
3. Record model, rating band, probability coverage, and missing probability mass.
4. Calibrate difficulty against human game data and expert test positions.
5. Keep objective quality, human difficulty, and creative brilliance as separate displayed values.

## Phase 5: real Brilliance Path Coach

1. Search multiple safe setup candidates with MultiPV.
2. Build two trees for each setup:
   - **Best-defense tree** for safety
   - **Human-response tree** for practical opportunity probability
3. Search several candidate continuations at future nodes, not only Stockfish's first move.
4. Replan after every actual opponent move.
5. Classify routes as:
   - **Forced:** survives all important defenses
   - **Robust:** remains promising against best defense
   - **Practical:** depends on likely human responses
   - **Conditional:** requires a specific inaccuracy
6. Never recommend a setup outside the configured objective-loss budget.

## Phase 6: benchmark and scientific validation

Create a versioned benchmark with positive and negative positions across tactical, quiet, defensive, strategic, and endgame brilliance.

Required measurements:

- Brilliant-label precision and recall by category
- false-positive rate on ordinary best moves
- false-positive rate on attractive but unsound sacrifices
- top-1, top-3, and top-5 candidate discovery
- defensive-survival accuracy
- motif and goal accuracy
- explanation factuality
- setup-path safety and probability calibration

Keep tuning, validation, and locked test sets separate. Publish failures as well as successes.

## Immediate implementation order

1. Introduce `BrillianceEvidence` and proof-oriented result types.
2. Fix score perspective and add engine stability tests.
3. Implement capture acceptance and compensation verification.
4. Change UI wording from unconditional “verified” to evidence-based confidence levels.
5. Add a small adversarial benchmark fixture before adding more heuristics.
6. Add deterministic tactical motifs.
7. Replace synthetic response probabilities with explicit best-defense and Maia trees.
8. Expand the planner horizon with strict node and time budgets.

## Release standard

A **Brilliant** label requires:

- objectively sound at stable search depth
- survives strongest defensive branches
- materially outperforms or meaningfully differs from natural alternatives
- contains a supported tactical or strategic idea
- has meaningful impact or compensation
- has calibrated non-obviousness evidence
- has an explanation fully derived from stored proof

When any gate lacks evidence, use **Brilliance candidate**, **Great/only move**, **Interesting but unsound**, or **Insufficient evidence** instead.
