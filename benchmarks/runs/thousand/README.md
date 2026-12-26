# Brilliance detection across 1,000 new games

The revised detector found **29 of 34** engine-supported, immediately accepted sacrifices outside clearly winning positions. The previous version found **15**. It also withheld more genuine material offers in winning positions, so the overall gain was smaller.

The two policies reviewed the same **67,822 moves** in 646 blitz and 354 rapid games from the [February 2024 Lichess archive](https://database.lichess.org/). No game ID or full move sequence repeated from the [January pilot](../player-games/README.md). The positions come from games with archived analysis. They do not represent the whole chess community.

## What changed in the detector

The original detector could praise several routine steps of the same mating sequence. The new detector requires evidence of a piece investment at both confirmation depths in a clearly winning position. It checks the strongest alternative at depth 15 and generally withholds the label if another move also wins decisively. Exceptions include a forced mate when the alternative has a winning evaluation without a demonstrated mate, or a declined trap where accepting allows mate or costs the opponent another two pawns at both confirmation depths.

The detector also looks for offers the opponent can decline. It now checks plausible captures of the offered piece even if neither main line takes it. It tracks the offered piece through the line and counts recaptures. A noisy initial search can trigger deeper checks, while both deep searches still have a 25-centipawn loss limit. It withholds praise when the mover remains more than a pawn worse. That last rule can miss a difficult defensive resource in a losing game.

## What changed in the results

| Measure | Previous | Revised |
| --- | ---: | ---: |
| Candidate alerts | 1,087 | 158 |
| Games with at least one alert | 533 | 133 |
| Exact match with depth-19 Stockfish | 853/1,087 (78.5%) | 137/158 (86.7%) |
| Within 25 centipawns of best or preserving a winning mate | 1,060/1,087 (97.5%) | 156/158 (98.7%) |
| Alerts when the player already had forced mate | 485 | 12 |
| Other alerts with an advantage of three pawns or more | 393 | 41 |
| Share of alerts in either winning category | 80.8% | 33.5% |
| Accepted sacrifices found outside those winning categories | 15/34 | 29/34 |
| Accepted sacrifices found in those winning categories | 28/56 | 18/56 |
| Accepted sacrifices found overall | 43/90 | 47/90 |

The revised detector kept 103 original alerts, dropped 984 and added 55. The depth-19 engine supported 54 of those 55 additions. It also supported 958 of the removed moves. Many strong moves no longer receive the special label. The **98.7%** figure measures soundness among flagged moves. Independent human judgments of brilliance are still missing.

Two revised alerts exceeded the loss limit. [46...Rxh7](https://lichess.org/N3tHdoym#91) gave up 83 centipawns and left Black winning by about nine pawns. [14...Bxa2+](https://lichess.org/w2FWfsdG#27) lost 39 centipawns and left Black about 1.23 pawns worse.

The game records supply the actual responses. The separate [sacrifice reference](reference.json) starts with 103 offers that met the archived score and material criteria. Full-network Stockfish supported 90 of them at depth 19 with a resulting position no worse than minus one pawn. This tests a narrow class of sacrifices. An immediately accepted offer can still be routine. Declined offers and sacrifices accepted several moves later are outside this reference.

The [90-case comparison](sacrifices.csv) includes the starting position, played move, response, score, game link and both decisions. Of 90 qualifying offers, both detectors found 25, only the revised one found 22, only the previous one found 18, and both missed 25. Five of the 43 revised misses occurred outside clearly winning positions. This list reveals the decisions and is intended for diagnosis.

## How reliable are the changes?

The 95% intervals below use 5,000 paired resamples of whole games. Differences are in percentage points. The biggest changes were fewer alerts in already-winning positions and higher coverage outside those positions. The data leave room for either a small decline or an improvement in overall engine support and overall sacrifice coverage.

| Change from previous to revised | Observed | 95% interval |
| --- | ---: | ---: |
| Share of alerts in already-winning positions | −47.2 | −54.3 to −39.8 |
| Coverage outside winning positions | +41.2 | +21.6 to +61.1 |
| Coverage of all qualifying sacrifices | +4.4 | −9.3 to +18.8 |
| Engine support among alerts | +1.2 | −0.7 to +2.8 |

One game required [special recovery](METHOD.md#timeouts-and-recovery) after the original run. The app now skips deep confirmation for forced replies and requests two engine lines on a cold retry. The offline benchmark also allowed extra search time. Excluding that game, engine support was 97.51% versus 98.73%. It contributed no cases to the sacrifice reference. The standard app timeout can still interrupt unusually complex reviews.

The earlier [annotation check](checks/summary.json) went from 3/8 to 5/8 provisional positives with 0/100 provisional negatives flagged in either version. The Evergreen sacrifice was found again, with no alerts on the nine discovery controls. These familiar examples were used during development.

## Replay specific decisions

Import one PGN into Brilliance Lab, pause after the indicated move and try the next move yourself. All four examples round-trip to the recorded moves and final positions.

| Game | Pause after | Decision |
| --- | --- | --- |
| [Play Black](examples/UV0325pL.pgn) | 23.Be4 | The new detector flagged 23...Rxc3 24.bxc3 d5. The deeper engine chose the same three moves. |
| [Play Black](examples/TSzhUsqa.pgn) | 30.Rg2 | Black played 30...Bg4. The engine preferred 31.e6, while White played 31.fxg4. Checking acceptance recovered the offer. |
| [Play Black](examples/Uc67rR5N.pgn) | 32.Nxf3 | The revised label for 32...Bxf3 was Best. Black already had a large advantage and the line showed no confirmed investment. |
| [Play White](examples/BlKSRxxG.pgn) | 25...Ra7 | The new detector withheld 26.Rxf5+ because it found another decisive continuation. The deeper engine still chose the rook sacrifice. This is a useful case for human review. |

## Remaining uncertainty

Independent reviewers have not yet rated these moves for creativity. A reduction in alerts does not tell us how many false positives disappeared. The biggest open question is how often another winning move should disqualify a genuinely creative sacrifice. A blind comparison should include retained, added and removed alerts as well as moves neither policy flagged.

Local verification passed 106 app tests, 30 pipeline tests, 5 Maia service tests and 22 browser tests. Build and lint passed.

See the [method and reproduction steps](METHOD.md), [game records](sample.json), [paired decisions](paired/games.jsonl), [depth-19 searches](audit.jsonl) and [computed results](results.json).
