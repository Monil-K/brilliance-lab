# Move-only mate PV limitation

Generated from the next internal recall sprint on 2026-09-01.

## Scope

This note documents why Brilliance Lab did **not** keep a new automatic proof rule that treated a one-move principal variation ending in mate as sufficient endgame brilliance proof.

## Audited evidence

Sources:
- `benchmarks/strategic-audit.txt`
- `benchmarks/endgame-audit.txt`

Observed on the remaining audited misses:

- 28 strategic misses
- 25 endgame misses
- all audited misses were exact-best at depth 15
- the dominant audited strategic pattern remained `strategic-proof-not-modeled`
- the dominant audited endgame pattern remained `endgame-proof-not-modeled`

A tempting local rule appeared in a small subset of endgame misses:

- exact-best, no-offer, move-only principal variations that already ended in mate
- representative audited cases included `001cr`, `003IX`, and `004zI`

## What was tried

A narrow verifier change was tested:

> treat an exact-best no-offer endgame move as automatically proven when the principal variation contains only the mating move.

The change also fixed a wording issue so immediate mating moves would no longer be described as "quiet moves" in audit reasons.

## Why the auto-proof was rejected

The move-only mate rule looked promising in the fixed benchmark rerun, but it failed broader proof-preservation checks.

### Temporary apparent gain

With the move-only mate rule enabled, the fixed benchmark briefly rose from:

- **132 / 300** detected to **137 / 300**

and the canonical non-sacrifice corpus briefly rose from:

- **480 / 1000** verified to **492 / 1000** verified

### But the rule broke safety checks

The broader feedback loop found two unacceptable failures:

1. **Challenge proof-removal failure**
   - `src/lib/brilliance.challenge.test.ts`
   - case `001cr` became verified even when continuation proof was intentionally removed
   - this violated the invariant that tactical candidates must not verify without continuation proof

2. **Real Maia browser false-positive failure**
   - `tests/e2e/workflows.spec.ts`
   - the ordinary-position benchmark, which should show **NO VERIFIED BRILLIANCE OPPORTUNITY FOUND**, instead surfaced a fake immediate brilliant path (`Qe5#`)
   - this violated the public end-user acceptance path

Those failures show that a move-only mate PV is **not** a safe standalone proof object under the current verifier architecture.

## Final decision

The automatic move-only mate rule was reverted.

Only the wording fix was kept:

- immediate mating moves are no longer described as "quiet" in audit reasons

## Restored validated baseline

After reverting the unsafe rule and rerunning the same representative checks:

- fixed 300-case coverage benchmark returned to **132 / 300 detected (44%)**
- endgame category returned to **25 / 50 detected (50%)**
- canonical non-sacrifice corpus returned to **480 verified / 520 rejected / 0 failed / 853 depth-stable**
- full regression passed
- browser E2E passed
- real Maia E2E passed
- hardening and evidence checks passed

## Implication

The remaining endgame blind spot is real, but a move-only mating PV is too permissive to promote automatically.

A safe future solution likely needs one of these stronger evidence forms instead:

- explicit continuation proof beyond the mating move
- tighter counterfactual proof showing why alternatives fail
- deeper best-defense survival evidence
- externally reviewed endgame proof objects with stability and counterfactual gain

Until then, Brilliance Lab should keep rejecting these cases rather than weakening its false-positive guarantees.
