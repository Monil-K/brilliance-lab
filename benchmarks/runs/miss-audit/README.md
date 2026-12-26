# Why the detector rejected 43 accepted sacrifices

> **Later finding.** These traces repeat whole-game reviews as they worked then, with Stockfish's memory kept between moves. With [consistent grading](../consistency/README.md), 22.Rd5 is awarded by the same detector without any change.

**Most rejections were right.** Of the 38 misses in winning positions, 36 have another move that also wins without the sacrifice. Two do not, and those are the ones to recover: **22.Rd5** in eFdYjlig and, less clearly, **20...Rxh4** in kW9r55NR. None of the five misses outside winning positions is a strong case.

These are engine facts plus my own reading of the chess. No human reviewer has judged any of these moves.

## What happened to each case

| Stage that rejected the move | In winning positions | Outside | Reading |
| --- | ---: | ---: | --- |
| Another move also wins | 22 | 0 | 21 justified, 1 wrong (kW9r55NR) |
| Depth-12 screen, never checked deeper | 13 | 0 | Right outcome, weak reason. Another move wins in all 13 |
| Sacrifice evidence differed between depths 15 and 18 | 2 | 5 | 1 wrong (eFdYjlig), 1 known gap (8ZwLaUqo), 5 acceptable |
| Loss limit at depths 15 and 18 | 1 | 0 | 3DPlKn8j. Another move wins as well |

[misses.csv](misses.csv) has one row per case with the position, scores at each depth, legal captures, recaptures, net material, lines, best alternative, stage and assessment. Stages that never ran say so. [assessments.json](assessments.json) holds the hand-written judgments.

## Findings

1. **"Already winning" mixed two situations.** The archive score before a move assumes best play, and best play can be the sacrifice itself. I searched every position again at depth 19 without the played move. Of the 56 reference sacrifices in winning positions, another move also won in 43 and only the sacrifice won in 13. The current detector flagged 7 of 43 and **11 of 13**. The fall from 28/56 to 18/56 reported earlier is mostly the detector declining sacrifices that were not needed.
2. **Rechecking the rival at depth 18 does not help.** All 22 rivals still win at depth 18 in a fresh search. Used live, that check changed one verdict, mKekzdO2 55...Bxb6+, by swapping a long mate for a score of +13. I rejected it.
3. **Some rivals were the same sacrifice.** In BlKSRxxG the rival 26.Qe8+ repeats the position and then plays 26.Rxf5+ anyway. The rejection reason was wrong. The outcome stands, because 26.Nxc8 (app engine, +5.65) and 26.Rd3 (depth 19, +8.01) win without it. In kW9r55NR no independent win exists: +1.91 at depth 19 against +3.21 for the sacrifice. That is close to the +3.00 line, so treat it as borderline.
4. **One bad capture could cancel a real offer.** After 22.Rd5 in eFdYjlig the knight can take the rook, and so can the queen. Taking with the queen loses it to exd5. The code read that recapture as proof that nothing was offered, so it never tested the knight capture. Without 22.Rd5 the position is about level (−0.18).
5. **Many awards are short tactics.** In the February run, 65 of the 158 awards were accepted at once in the engine's main line, and in 26 of those the mover wins the material back on the next move, on another square. 20.Nh6+ gxh6 21.Qxd7 is typical. Whether players would call that Brilliant is a question for reviewers. I did not change it.
6. **Verdicts near a limit can flip.** 89 of 90 verdicts matched the archived run. fR6gjxWV 53...Rxb7+ went from Brilliant to Best, because the rival's score moved across +3.00 with a different search history.

## Named cases

| Case | Now | Reading |
| --- | --- | --- |
| BlKSRxxG 26.Rxf5+ | Withheld | Keep withheld. Other wins exist |
| Uc67rR5N 32...Bxf3 | Withheld | Correct. A routine recapture with nothing invested |
| 8ZwLaUqo 67.Rxe2 | Withheld | The only drawing move. The rules cannot see defensive sacrifices that save a draw. One case is too few to design a rule |
| Ep3RFRNy 21.Qxc8 | Withheld | A queen trade, with the queen won back on g5 |

## Reproduce

```sh
node scripts/diagnosis/report.mjs
node scripts/diagnosis/replay.mjs benchmarks/runs/miss-audit/cases.json NEW_DIRECTORY
node scripts/diagnosis/judge-alternatives.mjs benchmarks/runs/miss-audit/cases.json NEW_FILE.jsonl
```

The replay plays each game from move one with one engine, so the search history matches normal use. Fresh searches the detector never made use a separate cold engine and sit under `extra` in [traces.jsonl](baseline/traces.jsonl). Historical decisions stay in `benchmarks/runs/thousand` and were not edited.
