# Fresh-game validation plan

Written 26 December 2026, before any detector result on these games was produced or read.

## Sample

[sample.json](sample.json) holds 1,000 rated blitz and rapid games from the Lichess open database (CC0), 250 each from June 2024, November 2024, April 2025 and September 2025. Each block is the first qualifying games in an 8 MiB prefix of that month's archive. The eligibility rules match the February sample. Both earlier samples are excluded by game ID and by full move sequence. Prefix hashes and skip counts are in the file. It is still a convenience sample: early hours of the first day of each month, and only games someone had analysed.

## Policies

- **Baseline:** `scripts/comparison/frozen`, a byte copy of the detector as handed over.
- **Candidate:** `scripts/comparison/candidate`, variant `both`. It changes two things.
  1. A capture that gives up a more valuable piece no longer cancels a real offer.
  2. A competing win that only works by playing the same sacrifice later does not count. The detector sets it aside and looks for an independent win, at most four times. This never applies when the sacrifice wins its material back on the next move.

The 25-centipawn limit, the −100 floor, mate handling, both confirmation depths and the +300 winning line are unchanged. Fingerprints of both policies, the sample and the engine are stored in the run folder, and the runner refuses to resume if any of them differ.

## Measures

Alerts, alerts per 1,000 moves, games with an alert, depth-19 full-network support (loss of at most 25 centipawns, or a winning mate), exact best-move agreement, and coverage of accepted sacrifices selected by the same rule as February. Coverage is split three ways: outside winning positions, winning positions where another move also wins (at least +300 for the best other move at depth 19), and winning positions where only the sacrifice wins. Differences get 95% intervals from 5,000 paired resamples of whole games. Unresolved games are listed and never counted as negatives.

## Adoption rule

Adopt the candidate as the default only if all of these hold:

1. Every added alert is supported by the depth-19 judge.
2. No added alert in a winning position has an independent winning alternative at depth 19 that the candidate failed to see.
3. No baseline alert is removed.
4. Alerts rise by no more than 10%.
5. Extra engine time is no more than 3% of baseline time.

I expect very few changed verdicts, because the development games produced only a handful. With so few, this run can show that the change is safe. It cannot establish a coverage gain, and I will not claim one. If nothing changes on the fresh games, the candidate stays opt-in.
