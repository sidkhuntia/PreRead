# Methodology

What PreRead computes, how, and where it stops being reliable. Every number below comes from the local cache built from the GRID hackathon data, or from the gate reports in `docs/gates/`. Aggregates only; no data is in this repository.

## 1. Data and licence handling

- Input: the official starter repo (857 VALORANT series, 42,598 rounds, 1.51 million ability casts after extraction). The licence allows hackathon use only, so the data stays on the owner's machine in a clone outside this repository (`STL_DATA_DIR`).
- Derived tables (rounds, casts, kills, damages as Parquet) are written by `scripts/extract.py` to `PREREAD_CACHE` (default `~/.cache/preread`), outside the repository and ignored by git. Trained weights, if any, would count as derived data. There are none: no model weights are stored.
- `scripts/check_no_data.sh` fails the build if a data or derived file is tracked or staged. CI runs it on every push. Tests use synthetic fixtures only.
- Committed: code, tests, aggregate gate reports, and screenshots that show aggregate counts only.
- No Riot art is committed to the repository. Agent visuals, official minimaps, and callout metadata are fetched live at runtime from `valorant-api.com` (section 8).

## 2. Pipeline

1. **Stream** each series file (`zstandard`, line by line; no file is loaded whole).
2. **Extract** rounds (map, attacker and defender team, freeze end, plant time and position), ability casts, kills and damages.
3. **Cast positions** come from the ability supplement joined to the main feed by event id. The caster's position and view vector at the cast moment are interpolated between frames (`quality = ok`, 99.0 percent of casts); where the frame gap is too large we use the nearest frame (1.0 percent, excluded from detection). Casts also carry horizontal speed and a flag for the 1 Hz feed.
4. **Serve** through a local API (`preread.service`) that reads the cache, with results cached per team, map and side. The UI (React, TypeScript) reads only that API, or synthetic demo data when the API is absent.

## 3. Detect: rehearsed placements

A placement is a group of casts of one ability by one team, on one map and side, that share a spot and an aim.

- Usable casts: `quality = ok` and horizontal speed at most 30 cm/s (the caster is nearly still).
- Same placement: within 150 cm and within 4 degrees of aim. Groups are connected components of that relation.
- Rehearsed: at least 3 casts in at least 2 different games. Reliability is counted in games: 3 or more games is "reliable", 2 is an "early signal".
- Buy-phase casts are kept and labelled "placed before the round". They are common (before freeze end: toxic screen 97 percent of casts, trapwire 83 percent), and an opponent can see them.
- **League baseline.** For each placement we count the share of other teams' rounds (same map and side, every team in the data, all seasons) that contain a slow cast of the same ability within the same position and aim tolerance. The team's rate is rounds with the placement over the team's rounds on that map and side, with a Wilson 95 percent interval. A placement is "distinctive" when the lower end of the team's interval is above the league rate. The UI hides non-distinctive placements by default.
- **Null checks (Gate 3, top 8 GC NA 2026 teams, top 3 maps each, 24 team-map pairs).** Median clusters per pair: 21.0 observed, 10.5 when aim vectors are shuffled within (team, map, ability), 25.5 when game labels are shuffled. 23 of 24 pairs reach 5 clusters. Plainly: shuffling aim halves the count, so about half of the clusters could be default spots that many teams use, which is why the league baseline is part of every row. The game-shuffle null does not separate (it keeps positions, so it cannot test repetition across games), so we do not cite it as evidence of rehearsal. The parameter sweep (speed 10 to 60 cm/s, position 100 to 200 cm, aim 2 to 4 degrees) moves the median between 18.5 and 23.5.
- **Example.** Cloud9 GC on Lotus, attacking: Viper Toxic Screen from one spot in 66 of 76 rounds across 7 games (87 percent, interval 77 to 93 percent), placed before the round. The league rate for that spot is 2 percent.
- The league baseline mixes seasons and leagues. It describes "other teams in this dataset", not a specific league, and the UI says so.

## 4. Landing: where utility ends up

We only have the cast position and aim, not trigger events. For abilities that damage, we test how well the aim direction and a predicted distance locate the first victim damaged by that ability within 6 seconds. Bearing error is the angle between the aim and the direction to the victim. Distance is predicted by a gradient-boosted regressor on cast height, vertical aim, speed, aim steepness and map, cross-validated by game, and compared with a baseline that always predicts the median distance.

- Result (Gate 2, GC data): 6 of 23 abilities pass: Snake Bite, Frag-ment, Nanoswarm, Hot Hands, Razorvine, Incendiary. Median bearing error 7 to 9 degrees, and distance error 27 to 37 percent below a naive baseline.
- Coverage is low: only 3 to 27 percent of casts of these abilities have a damage label, so "landing" is shown only for these six and only as "estimated". Everything else is labelled "aim only". Shock Bolt (20 percent gain) and Paint Shells (11 percent) missed the bar.
- The landing label itself comes from damage events, so it is biased toward casts that hit someone. We do not extend it to other abilities.

## 5. Interpret: what appeared in the last 10 to 20 seconds

This is an evidence panel, not a forecast, and the UI never calls it an early warning.

**Setup (per map, planted rounds only).**
- Sites: k-means on spike plant positions (2 or 3 sites, chosen by silhouette). Sites are numbered in screen order because the data has no site labels.
- Moment of attack, T: the earlier of the first attacker action inside the site area (cast, damage or kill) and the plant time minus the median walk time. Rounds with T of 20 s or less are dropped.
- Window: casts from 20 to 10 seconds before T, outside the site areas. Features are presence in a round of (ability, zone, caster side). Zones are 10 k-means regions of cast positions per map.
- Shown evidence: a feature appears for a site when its share of rounds attacking that site and its share elsewhere have non-overlapping Wilson intervals, and it occurs in at least 20 rounds on the map. At most 6 per site.

**Held-out check.** Multinomial logistic regression on the presence features (L2, C = 0.1), 5-fold cross-validation grouped by game, compared with the map's site rate and with the team's own site rate. Gain is in log-loss per round (nats). The 95 percent interval is a bootstrap over games (500 draws). The panel is "reliable" only when both gains are at least 0.03 and both intervals are above zero. Otherwise it says "No reliable tell on this map".

**Results.** 10 of 12 maps pass (Bind fails, Summit has 36 rounds). Lotus: 4,061 rounds in 338 games, gain 0.130 over the map rate (0.118 to 0.142). Haven: 4,201 rounds in 419 games, gain 0.037 (0.030 to 0.043). Ascent 0.085, Split 0.110, Bind 0.009 (fails).

**Design difference from Gate 1, stated plainly.** Gate 1 (`docs/gates/gate1_interpret.md`) used cumulative features: log counts of everything cast from round start up to T minus k seconds, with the regularisation strength tuned by inner cross-validation and 1,000 bootstrap draws. The shipped panel uses a window only (20 to 10 seconds before T), presence instead of counts, a fixed regularisation strength and 500 draws, and drops rounds where T is 20 seconds or less. The numbers are therefore higher than the Gate 1 table: Lotus 0.130 here against 0.102 (k = 10), 0.064 (k = 15) and 0.039 (k = 20) there; Haven 0.037 here against 0.065, 0.041 and 0.031. The two are not the same test and should not be compared as one result. Gate 1 remains the stricter statement: at fixed round times (30, 45, 60 s) only 1 to 2 of 12 maps pass and the mean gain is about 0.01, and the gain falls to 0.009 at 30 s before T. That is why this is "what appeared in past rounds" and not a live warning.

**Shuffled-label check.** Shuffling the site labels across rounds (Lotus) gives a gain of -0.011 over the map rate (interval -0.015 to -0.006) and 0.029 over the team rate, which is under the 0.03 bar, so a model with no real signal does not pass.

Limits: T depends on in-site events and plant times, so it is noisy; zones are coarse; the check says the window carries information about which site is attacked, not what the opponent should do about it.

## 6. Change Radar

- Windows are events (for example Kickoff 2026 and Split 1 2026) taken from `val/series.csv`.
- We detect the team's rehearsed placements in each window with the Detect rules, then count, for every placement found in either window, the rounds in both windows that contain a matching cast.
- New: rehearsed in the current window and no matching cast in any reference round. Dropped: the reverse. "Used more" or "less often" appears only when the two Wilson intervals do not overlap. Counts and rates for both windows are shown.
- "Window too thin" is shown when either window has under 40 rounds or under 3 games, on the screen and on each row. A window with no rounds returns no rows.
- Example: Ghost Gaming, Haven attack, Kickoff 2026 against Split 1 2026: 15 new, 3 dropped, 1 used less often, 8 unchanged. The reference window is 24 rounds in 2 games, so it is flagged thin.

## 7. Mirror on Cloud9

The same screens for Cloud9 GC (21 games) and Cloud9 VCT 2025 (45 games), framed as what an opponent scouting them can read. There is no separate model. VCT 2025 positions come from a 1 Hz feed (76 percent of Cloud9 VCT casts, against 0.1 percent for Cloud9 GC), so aim is blurred; the banner and the placement badges say "1 Hz positions (VCT 2025)". A placement is flagged when at least half of its casts are 1 Hz.

## 8. Map rendering and coordinate projection

Official VALORANT top-down minimaps, coordinate transforms (`xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd`), and callout names are loaded at runtime from `valorant-api.com/v1/maps` in the browser (never committed to git). Game-space `(x, y)` positions in cm project onto the `0..100` SVG minimap via `mx = (y * xMultiplier + xScalarToAdd) * 100` and `my = (x * yMultiplier + yScalarToAdd) * 100` (screen right is game `+y`, screen up is game `+x`). Clustered plant sites are paired uniquely to official `Site` callouts (`A`, `B`, `C`), and cast spots resolve their nearest callout label.

## 9. Limits

- **1 Hz VCT data.** Aim and position are blurred; VCT findings are leads.
- **Cast position only.** We see where a utility was cast from and aimed, not where it triggered. Landing exists for 6 abilities, at low coverage.
- **Site labels.** Sites are clustered from spike plants and matched to official `valorant-api.com` `Site` callouts by nearest distance (unmatched outlier clusters keep numbered labels).
- **Few games.** Most GC teams have 2 to 17 games per map. Reliability is counted in games and thin windows are flagged.
- **Default spots.** Many placements are popular rather than rehearsed; the league baseline reduces but does not remove this.
- **Interpret is retrospective.** At fixed round times it is weak (Gate 1).
- **Gate 4 (VOD) is closed and dropped.** PreRead has no VOD sync. Round lists open in the built-in 2D replay.

## 10. What we did not build

VOD embedding or sync (dropped; rounds open in the 2D replay); landing for abilities outside the six; live or in-game use; a hosted multi-team version (the architecture allows it, nothing is deployed); committing Riot art to the repository; automatic recommendations of what to do about a finding.
