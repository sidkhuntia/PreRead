# Feasibility gate results (run locally 10 Dec 2026)

Data: all 857 VALORANT series, 42,598 rounds, 1.51M ability casts, extracted by `scripts/extract.py` into a local cache. Tables per gate are in this folder; they hold aggregates only.

| Gate | Result | Key numbers |
|---|---|---|
| 3 Detect | **Pass**, with a caveat | Median 21 rehearsed clusters per (team, map) on the top-8 GC NA 2026 teams' top-3 maps (threshold 5). 23 of 24 pairs reach 5. Aim-shuffled control gives a median 10.5, so roughly half of the clusters could be default spots. Buy-phase casts are common (trapwire 83%, toxic-screen 97% before freeze end): include them. |
| 2 Landing | **Pass for 6 abilities** | Snake Bite, Frag-ment, Nanoswarm, Hot Hands, Razorvine, Incendiary pass (bearing median 7-9 degrees, distance error 27-37% below baseline). Coverage is low, 3-27% of casts. Shock Bolt (20% gain) and Paint Shells (11%) miss. 17 other abilities are ray only. |
| 1 Interpret | **Pass on the plan's test, fail as an early warning** | Oracle cut 10 s before the execute: 11 of 12 maps pass planted-only (12 of 12 with inferred labels), including Lotus and Haven. Mean gain 0.070 nats over the map rate and 0.085 over the team rate. The gain falls to 0.009 at 30 s before. Deployable cut at fixed round time (30, 45, 60 s): 1-2 of 12 maps pass, mean gain about 0.01 over map rate. |
| 4 VOD | **Closed, dropped** | Owner decision 12 Dec 2026: no VOD feature. Round lists open in the built-in 2D replay instead. See gate4_vod.md. |
| 5 Baselines, persistence, sequences | **Fairer, mostly unconfirmed** | Strictest baseline cuts distinctive placements from 79% to 62%. 38% of held-out placements are seen again in later games, 17% clear every baseline. 11 sequences survive Holm correction, none could be tested on later games. Shuffled-site null: 1% of runs. See gate5_sequences.md. |

Call: **Go**. Detect is the headline. Interpret is kept as an evidence panel that says what utility appears in the last 10-20 s before an execute, not as a headline early warning. Landing is shown only for the 6 passing abilities, the rest as aim rays. The Interpret fallback applies in part: the plan's formal test passes, but the deployable variant, which the plan ranks as the headline, is weak.
