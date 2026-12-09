# Gate 3: Detect (rehearsed placements)

Data: Game Changers NA 2026 (Kickoff, Split 1, Split 2), 5 Hz, quality ok. Top 8 teams by games played. Aggregate counts only.

| Team | Games | Top-3 maps (games) |
|---|---|---|
| FlyQuest Red | 39 | split (9), haven (8), breeze (5) |
| SEN Otters | 39 | haven (9), pearl (7), split (7) |
| Ghost Gaming | 34 | haven (9), split (8), pearl (7) |
| Wadadaa | 28 | split (5), breeze (4), pearl (4) |
| Shopify Rebellion Gold | 27 | split (6), breeze (5), haven (4) |
| SwimTrek Blue | 23 | fracture (6), lotus (5), haven (3) |
| :3 | 22 | split (6), pearl (5), lotus (4) |
| Cloud9 GC | 21 | lotus (7), haven (4), summit (3) |

## Clusters per (team, map) on each team's top-3 maps

Rehearsed cluster = at least 3 casts, from at most 30 cm/s, within 150 cm and 4 degrees, in at least 2 games. Counted over all abilities of the team on that map. Null A shuffles aim vectors within (team, map, ability); null B shuffles game labels of casts. (The plan's 'shuffle cast times' leaves position and aim unchanged, so it cannot differ from the observed count; these two nulls test the same idea.)

| Team | Map | Games | Observed | Null A (aim shuffled) | Null B (games shuffled) |
|---|---|---|---|---|---|
| FlyQuest Red | split | 9 | 31 | 29 | 33 |
| FlyQuest Red | haven | 8 | 46 | 33 | 48 |
| FlyQuest Red | breeze | 5 | 28 | 14 | 65 |
| SEN Otters | haven | 9 | 32 | 13 | 36 |
| SEN Otters | pearl | 7 | 36 | 13 | 72 |
| SEN Otters | split | 7 | 24 | 19 | 25 |
| Ghost Gaming | haven | 9 | 56 | 28 | 105 |
| Ghost Gaming | split | 8 | 41 | 34 | 41 |
| Ghost Gaming | pearl | 7 | 42 | 11 | 100 |
| Wadadaa | split | 5 | 19 | 16 | 21 |
| Wadadaa | breeze | 4 | 9 | 2 | 13 |
| Wadadaa | pearl | 4 | 18 | 8 | 49 |
| Shopify Rebellion Gold | split | 6 | 23 | 12 | 25 |
| Shopify Rebellion Gold | breeze | 5 | 19 | 10 | 19 |
| Shopify Rebellion Gold | haven | 4 | 18 | 8 | 20 |
| SwimTrek Blue | fracture | 6 | 1 | 0 | 6 |
| SwimTrek Blue | lotus | 5 | 10 | 8 | 11 |
| SwimTrek Blue | haven | 3 | 8 | 3 | 9 |
| :3 | split | 6 | 18 | 7 | 19 |
| :3 | pearl | 5 | 21 | 8 | 45 |
| :3 | lotus | 4 | 20 | 1 | 19 |
| Cloud9 GC | lotus | 7 | 39 | 11 | 39 |
| Cloud9 GC | haven | 4 | 21 | 9 | 26 |
| Cloud9 GC | summit | 3 | 11 | 8 | 12 |

Median observed clusters per (team, map) pair: **21.0**. Median null A: 10.5, null B: 25.5.
Pairs with at least 5 clusters: 23 of 24.
**Gate 3 pass criterion (median >= 5): PASS**

## Sweep (median clusters across the same pairs)

| Speed max cm/s | Position eps cm | Aim deg | Median clusters |
|---|---|---|---|
| 10 | 150 | 4 | 19.5 |
| 30 | 150 | 4 | 21.0 |
| 60 | 150 | 4 | 23.0 |
| 30 | 100 | 4 | 18.5 |
| 30 | 200 | 4 | 23.5 |
| 30 | 150 | 2 | 18.5 |
| 30 | 150 | 8 | 26.0 |

## Abilities with the most rehearsed clusters (summed over the 24 pairs)

| Ability | Clusters |
|---|---|
| dark-cover | 165 |
| stars | 107 |
| poison-cloud | 41 |
| toxic-screen | 39 |
| trapwire | 31 |
| haunt | 30 |
| recon-bolt | 26 |
| shear | 19 |
| razorvine | 13 |
| spycam | 12 |
| snake-bite | 10 |
| zero-point | 9 |

## Buy-phase check (GC, 5 Hz, abilities with at least 2000 casts)

Share of casts made before the end of freeze time (buy phase) and share reported by GRID (in_grid).

| Ability | Casts | Share before freeze end | Share in GRID |
|---|---|---|---|
| toxic-screen | 26217 | 97% | 100% |
| shear | 15359 | 86% | 100% |
| trademark | 8726 | 86% | 98% |
| trapwire | 41769 | 83% | 99% |
| high-gear | 54118 | 67% | 98% |
| alarmbot | 12792 | 60% | 92% |
| turret | 18519 | 57% | 83% |
| razorvine | 20465 | 57% | 100% |
| sonic-sensor | 6601 | 56% | 97% |
| nanoswarm | 15308 | 49% | 100% |
| stars | 68396 | 46% | 92% |
| cyber-cage | 29945 | 44% | 100% |
| gatecrash | 25468 | 42% | 93% |
| poison-cloud | 21485 | 39% | 100% |
| spycam | 28765 | 36% | 84% |
| headhunter | 8938 | 21% | 100% |
| shrouded-step | 27573 | 21% | 100% |
| updraft | 5288 | 20% | 100% |
| blast-pack | 17117 | 16% | 100% |
| fakeout | 9154 | 15% | 100% |

Casts not in GRID: 93284 (1% before freeze end); in GRID: 1154011 (24% before freeze end).
