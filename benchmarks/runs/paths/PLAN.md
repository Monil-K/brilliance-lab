# Future Paths evaluation plan

Written 26 December 2026, before any path result on the fresh roots was produced. The planner (`src/lib/coach.ts`, `src/lib/planner.ts`) is unchanged since the handoff. The detector it calls now includes the missed-sacrifice fix.

## Runs

1. **Development recheck.** The 80 January tactical roots, which include the four earlier routes (Elvctwpw, NQQYI2fx, iSjpt213, CHs01lK8) and the Nb5 suggestion that broke the budget (FTXRGHsh). Known positions, so this is a regression check only.
2. **Fresh ordinary roots.** The first 200 games of [the fresh sample](../fresh/sample.json), each at the decision point drawn when the sample was built.
3. **Fresh tactical roots.** The first 120 games of the same sample with an opponent error of at least two pawns from a roughly level position (within ±2). These are picked because something just went wrong, so their hit rate says nothing about ordinary play. The two groups are never pooled.

Every root runs twice, engine-only then Maia-assisted, with creativity 50 and a 20-centipawn budget. The browser sees only the moves up to the decision point.

## Audit

The full-network judge at depth 19 checks every suggestion: setup cost against the budget, the best defence, every reply the planner considered, and the target after each displayed reply.

- **Immediate:** the suggested move is itself the sacrifice and is within budget.
- **Survives best defence:** the target is sound after the judge's own best reply.
- **Conditional:** the target is sound only after another reply.
- **Over budget** or **target not supported:** failures.
- **No suggestion:** counted as an abstention, never as a correct answer.
- Errors and timeouts are reported separately.

I report counts and denominators for each group and mode, reasons for rejection, time per root and budget violations. The player's actual replies count only where the player really chose the setup. Maia's reply forecasts are a separate task and are not mixed in.

I will change the planner only if the audit shows a clear fault. Any change would then need new roots.
