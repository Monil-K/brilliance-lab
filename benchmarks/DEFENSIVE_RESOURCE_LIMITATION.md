# Defensive resource proof limitation

Generated from the Defensive Resource Proof Sprint on 2026-08-27.

## Scope

This note documents why Brilliance Lab did **not** add a new automatic defensive proof path after auditing the remaining defensive misses on the fixed 300-case coverage benchmark.

## Audited evidence

Source: `benchmarks/defensive-audit.txt`

Observed on the remaining defensive misses:

- 35 audited defensive benchmark misses
- 32 rejected by the verifier classifier
- 3 rejected as unrealized sacrifices
- 29 classifier misses were exact-best, no-offer moves
- 15 of those 29 exact-best no-offer misses showed some immediate defensive relief
- 0 of those 29 exact-best no-offer misses showed both:
  - defensive relief, and
  - a decisive material conversion of at least 5 points inside the audited principal variation

Recurring pattern:

> Exact-best defensive resources often reduce pressure or force exchanges, but the current depth-15 audited principal variation usually does **not** prove a decisive conversion strongly enough to justify a new automatic brilliance rule without risking false positives.

## Benchmark and corpus comparison against `0d8d702`

The representative reruns for this sprint did **not** show a justified accuracy gain from a new defensive rule, which is why no verifier logic was loosened.

- Fixed 300-case coverage benchmark: unchanged at **132 / 300 detected** overall
- Defensive category coverage: unchanged at **15 / 50 detected (30%)**
- Defensive category rejection profile: unchanged at **35 rejected**, with **32 defensive-resource-proof-not-modeled** and **3 depth-unstable**
- Fresh from-scratch 1000-case non-sacrifice rerun: matched the canonical baseline exactly at **480 verified / 520 rejected / 0 failed / 853 depth-stable**

This stable rerun result supports the conclusion that the remaining defensive misses are a real modeling limitation, not a transient artifact that should be patched with a permissive local rule.

## Why no new automatic rule was added

The strongest recurring remaining cases were pressure-relief or exchange-forcing resources that looked impressive but failed one of these conservative proof requirements:

- no decisive material conversion inside the audited PV
- no stable non-sacrifice proof already modeled by the existing quiet, forcing, strategic, or endgame paths
- some cases still depended on offered material that the PV did not realize

A naive rule such as:

- "defensive relief + exact best = Brilliant"
- "forcing check + relief = Brilliant"
- "quiet defensive move + pressure relief = Brilliant"

would be too permissive and would weaken the project's core false-positive defenses.

## Regression guards added

To preserve this limitation deliberately, the sprint added tests that keep two representative audited cases rejected:

- a quiet relief line without decisive conversion proof
- a relief-heavy exact-best line that preserves or wins too little material

These guards ensure future changes do not silently loosen the verifier just to raise defensive coverage.

## Current implication

The remaining defensive blind spot is real, but the safe next step is **not** a broader local rule.

It likely needs one of these stronger evidence forms instead:

- counterfactual threat-prevention proof
- only-move defensive necessity modeling
- deeper best-defense conversion evidence
- externally reviewed proof objects with depth stability and counterfactual gain

Until that evidence exists, Brilliance Lab should continue rejecting these cases rather than overclaiming defensive brilliance.
