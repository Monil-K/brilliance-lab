# One move, one grade: plan

Written 26 December 2026, before the rerun started.

**Problem.** Another agent's audit found that a move could get one label when graded alone and another in a whole-game review. I repeated its ten examples in the app and eight disagreed ([before](app-before.json)). A whole-game review kept Stockfish's memory of earlier moves. A move graded alone started fresh.

**Fix.** The review now clears the engine before every move, so both ways run the same searches from the same state. All ten examples agree ([after](app-after.json)).

**Consequence.** The [1,000-game results](../fresh/README.md) describe reviews with the old memory. They must be measured again.

**Rerun.** The same 1,000 games through the finished app code, with the handed-over detector's decision taken from the same searches. The full-network judge checks every award at depth 19. I report awards, judge support, coverage by group, which labels changed, unresolved games and time.

These games are no longer unseen, so this is a new measurement and not a fresh test. Nothing will be tuned to it. The fix stays because two answers for one move is wrong either way. I will look for another approach if judge support drops below 95% or reviews take more than 1.5 times as long.
