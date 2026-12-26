# Capability matrix

Generated: 2026-08-27T11:44:40.193Z

## Direct answer

Can it find all kinds of brilliant moves? **No**.

Current strongest area: sound realized tactical sacrifices and conservative future-opportunity suggestions.

Main weakness: quiet, defensive, forcing non-sacrifice, purely strategic, and endgame brilliancies remain under-covered by current proof modeling.

## AI integration

- Stockfish immediate detection: yes
- Stockfish future-opportunity finder: yes
- Maia immediate detection: no
- Maia future-opportunity finder: yes
- Non-sacrifice proof gates: yes

## Evidence

- Review sample: 0/100 negative false positives, 4/8 provisional positives detected.
- Sacrifice challenge: 500 observed, 308 verified, 0 failed.
- Non-sacrifice challenge: 1000 observed, 480 detector-verified, 520 rejected, 0 failed.
- Coverage benchmark: 300 provisional candidates, 132 detected, 44% coverage, failure reasons {"defensive-resource-proof-not-modeled":32,"depth-unstable":9,"endgame-proof-not-modeled":24,"forcing-non-sacrifice-proof-missing":24,"quiet-pv-proof-missing":32,"sacrifice-proof-or-score-gate-not-met":21,"strategic-proof-not-modeled":26}.

## Capability table

| Area | Status | Evidence |
| --- | --- | --- |
| Immediate realized tactical sacrifices | strong | Central verifier requires soundness and principal-variation realization. 500 sacrifice challenge cases observed. |
| False-positive resistance on ordinary and negative positions | strong | 100 provisional negatives had zero false positives; stress tests challenge 9,725 legal moves and browser ordinary-position workflows. |
| Opening book and normal best-move separation | covered | Browser workflow labels recognized theory as Book and Rxd5/Qe4 regression separates sacrifice from ordinary follow-up. |
| Future brilliance opportunity finder | partial | Uses Stockfish for candidate safety and verified continuation, Maia for human response probabilities, human-response pressure, and gates out ordinary future paths. Lacks expert-reviewed future-opportunity truth corpus. |
| Human discovery difficulty | supporting-evidence-ready | Maia probabilities are converted into non-authoritative human-difficulty evidence. They support ranking and explanation, but cannot override Stockfish correctness or proof gates. |
| Motif and goal explanations | foundation-ready | Motif/goal primitives identify quiet tactical threats, multi-threats, deflection/removing-defender patterns, forcing sequences, material goals, mate goals, and king-pressure goals for explanation and future verification expansion. |
| Auditable evidence object | foundation-ready | Verifier output now carries structured objective, human, motif, goal, proof, sacrifice, and verdict evidence so errors can be traced to the responsible subsystem instead of a single opaque score. |
| Quiet non-sacrifice brilliancies | partial-with-strict-proof-gates | The verifier can now promote quiet tactics only when an exact-best, deep principal variation proves a decisive hidden gain. It still needs real expert positives for broad recall claims. |
| Positional or long-term strategic sacrifices | partial | Works when material is offered and the principal variation realizes compensation. It does not yet model long-horizon strategic compensation deeply enough for all cases. |
| Pure strategic/non-tactical brilliant moves | proof-api-ready-but-not-automatic | External proof objects can promote strategic ideas only after depth-stable, best-defense, counterfactual-gain gates pass. Automatic motif detection for prophylaxis, domination, fortress, and zugzwang remains future work. |
| Endgame brilliancies | weak-positive-coverage | Endgame negatives are tested, but the benchmark lacks expert-approved positive endgame brilliancies. |
| Coverage benchmark and recall blind-spot measurement | baseline-ready | 300 provisional candidates across quiet, strategic, endgame, defensive, sacrifice, and forcing categories now report benchmark coverage and subsystem failure reasons without claiming human-ground-truth recall. Current category coverage: quiet 34%, strategic 44%, endgame 50%, defensive 30%, sacrifice 56%, forcing 50%. |

## Next algorithmic targets

- Extend quiet and forcing non-sacrifice proof so sourced quiet candidates are not rejected only because current PV proof is too narrow.
- Add automatic strategic, defensive, and endgame proof modeling so current coverage blind spots can improve without weakening precision gates.
- Add positive expert examples for quiet, positional, endgame, and future-opportunity categories.
- Keep current conservative gates until each new category has hard negative tests.
