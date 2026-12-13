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
- **One match rule.** The team's rate and every baseline use the same function: a slow, usable cast of the same ability within 150 cm and 4 degrees of the placement's centre, counted once per round. The cluster (connected components) only proposes the spot. Casts, games, rounds and the round links shown for a placement are the ones that pass the shared rule, and a placement that no longer has 3 casts in 2 games under it is dropped. Before this, the team was counted over a chained cluster that can be wider than the tolerance while the league was counted around the centre, which flattered the team.
- **Baselines.** Three rates, each a fraction of other teams' rounds on the same map and side, or null when it cannot be computed (never 0 for "no data"):
  - `leagueRate`: all other teams' rounds in the data, all seasons.
  - `eligibleRate`: only rounds where that team had the placement's agent in that game (agent seen in any of its casts that game, or the ability itself cast). Teams that could not cast it are left out of the denominator.
  - `peerRate`: eligible rounds in the same competitions (events from `val/series.csv`) the team played in on this map and side. It is null when any of the team's series has no event name, because the period cannot then be matched.
  The team's rate is rounds with the placement over the team's rounds, with a Wilson 95 percent interval. A placement is "distinctive" when the lower end of that interval is above the highest available baseline, and not distinctive when no baseline exists.
- **Repeated, not presumed.** Distinctive says a spot is unusual on the data it was found in, which is biased upward (we kept the spots that repeat). So placements are also checked on later games. Per team and map the games are ordered by start time and about the last third (at least one) are held out. Spots are found again using the earlier games only; each shown placement is matched to its earlier-games counterpart, and the counterpart's centre (never the later casts) is counted in the later games. `heldOut` is `{hits, rounds, games}`: later rounds with a match, all the team's later rounds on that map and side, later games. It is null when the team has fewer than 3 games, game start times tie at the boundary, or no earlier-games counterpart exists (a spot that only appears in later games is not validated). `repeated` is true when the lower end of the later-rounds interval is above the highest baseline, false when it is not, null when `heldOut` is null.
- **Null checks (Gate 3, top 8 GC NA 2026 teams, top 3 maps each, 24 team-map pairs).** Median clusters per pair: 21.0 observed, 10.5 when aim vectors are shuffled within (team, map, ability), 25.5 when game labels are shuffled. 23 of 24 pairs reach 5 clusters. Plainly: shuffling aim halves the count, so about half of the clusters could be default spots that many teams use, which is why the league baseline is part of every row. The game-shuffle null does not separate (it keeps positions, so it cannot test repetition across games), so we do not cite it as evidence of rehearsal. The parameter sweep (speed 10 to 60 cm/s, position 100 to 200 cm, aim 2 to 4 degrees) moves the median between 18.5 and 23.5.
- **Example.** Cloud9 GC on Lotus, attacking, run on 13 Dec 2026 and written up with a reproduction script in `docs/gates/lotus_case.md`: Viper Toxic Screen from one spot and aim in 42 of 76 rounds across 7 games (55.3 percent, interval 44.1 to 65.9 percent), mostly placed before the round clock starts. Rates for the same spot: all other teams 2.1 percent (149 of 6,933 rounds); other teams that had a Viper 4.7 percent (149 of 3,201); same-competition peers 0 of 33 rounds, too few to lean on. On the later 2 of 7 games it appears in 10 of 20 rounds (29.9 to 70.1 percent). The whole brief has 18 placements, 13 distinctive, 7 repeated in later games and none carrying a sequence. An earlier version of this file quoted 66 of 76 (87 percent) and 17 placements; the current endpoint does not reproduce that, and the cause of the difference was not investigated (`lotus_case.md`, last section). Seven games is below the 8-game minimum of Gate 5, so Gate 5 rates are not results for this team.
- The league baseline mixes seasons and leagues and teams that could not cast the ability; it is the weakest of the three. The UI should show the eligible and peer rates beside it and say which are unavailable.
- **Gate 5 (all 134 team and map pairs with at least 8 games, both sides, 6,359 placements; `docs/gates/gate5_sequences.md`).** Distinctive drops from 5,041 (79 percent) against the league rate to 3,925 (62 percent) against the strictest baseline. 4,129 placements have a held-out count; 1,556 (38 percent) were seen again in a later round and 688 (17 percent) are marked repeated. The pooled later-round rate is 0.035 against 0.066 on all games, which is the selection effect the held-out count removes. Peer rate is unavailable for 57 placements (missing event name).

## 3a. Utility sequences and the site that followed

Question: after a team's rehearsed spots are used in a given order, does the spike go down on one site more often than in the team's other attacking rounds? An observed tendency in past rounds, not a forecast and not a cause. Attacking side only; defending rounds have no sequence.

- **Elements.** Rehearsed spots found on the earlier games only. Spots whose caster stands inside a site area are dropped, since they name the site trivially. Casts after the plant are ignored.
- **Sequences.** Ordered pairs and triples of distinct spots, in strictly increasing cast time (first cast of each spot in a round, at most 10 spots per round). Bounded: at most 45 pairs and 120 triples per round.
- **Outcome.** The plant site, clustered from plant positions and numbered in screen order, the same numbering as the interpret panel. Rounds with no plant have no outcome and are not counted.
- **Test.** On the earlier games, a candidate needs 5 rounds in 3 games with the sequence, 3 hits in 2 games, and a lift of 0.15 over the team's other planted rounds. The p-value is the exact one-sided Fisher test against those other rounds, corrected with Holm over every (sequence, site) pair that met the support rule. Adjusted p must be at most 0.05.
- **Validation.** On the later games only: with at least 3 later rounds that contain the sequence, `validated` is true when the later hit rate beats the earlier rate of that site without the sequence (smoothed) by a one-sided binomial test at 0.05, and false otherwise. With fewer later rounds the answer is null, never true.
- **Counts shown.** `hits` and `rounds` count all games; selection used the earlier games, the check used the later games, and the later counts are in `later`.
- **Gate 5.** 306 hypotheses passed the support rule across all pairs; 11 sequences passed correction and are shown. None could be validated (all 11 had fewer than 3 later rounds): 0 confirmed, 0 not confirmed, 11 not testable. With site labels shuffled across rounds, 3 of 402 runs produced any finding (1 percent, under the 5 percent target). The honest summary is that few sequences survive and none is validated. No sequence claim is made anywhere in this repository, and Cloud9 GC on Lotus has none at all.
- **How the screens label a sequence.** The Brief and Audit add no thresholds of their own. A setup shows a chain only when the API returns a sequence for it, and the chain's verdict is the API's `validated` flag taken as sent: true is "held on later games", false is "did not hold on later games", null or missing is "not checked", never "held". With Gate 5's results, no real setup reaches the held label.
- **Limits.** Rounds in one game are not independent, so the support is counted in games and the later-games check carries the weight. Positions are the caster's, not where the utility lands. A team that is reading the opponent can change sites for reasons unrelated to its own utility.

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

The same data for Cloud9 GC (21 games) and Cloud9 VCT 2025 (45 games), framed as what an opponent scouting them can read, shown in the Audit view. For each distinctive setup the Audit asks two questions separately: does the team repeat it (repetition), and does it show which site comes next (destination). A setup can do one without the other.

Both verdicts come from the API and the web app applies no rule of its own (`web/src/brief.ts`). The repetition verdict is the placement's `repeated` flag (lower end of the later-rounds interval above every baseline): true is "repeats, and held on later games", false is "did not hold on later games", null or missing is "not checked on later games". The destination verdict is the sequence's `validated` flag in the same way. The Audit only lists setups the API marks distinctive, so its tiles count the same flags as `docs/gates/lotus_case.md` (13 distinctive setups, 7 repeated, 0 with a sequence for Cloud9 GC on Lotus attack). A missing flag is never shown as a pass.

There is no separate model. VCT 2025 positions come from a 1 Hz feed (76 percent of Cloud9 VCT casts, against 0.1 percent for Cloud9 GC), so aim is blurred; the banner and the placement badges say "1 Hz positions (VCT 2025)". A placement is flagged when at least half of its casts are 1 Hz.

## 8. Map rendering and coordinate projection

Official VALORANT top-down minimaps, coordinate transforms (`xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd`), and callout names are loaded at runtime from `valorant-api.com/v1/maps` in the browser (never committed to git). Game-space `(x, y)` positions in cm project onto the `0..100` SVG minimap via `mx = (y * xMultiplier + xScalarToAdd) * 100` and `my = (x * yMultiplier + yScalarToAdd) * 100` (screen right is game `+y`, screen up is game `+x`). Clustered plant sites are paired uniquely to official `Site` callouts (`A`, `B`, `C`), and cast spots resolve their nearest callout label.

## 9. Limits

- **1 Hz VCT data.** Aim and position are blurred; VCT findings are leads.
- **Cast position only.** We see where a utility was cast from and aimed, not where it triggered. Landing exists for 6 abilities, at low coverage.
- **Site labels.** Sites are clustered from spike plants and matched to official `valorant-api.com` `Site` callouts by nearest distance (unmatched outlier clusters keep numbered labels).
- **Few games.** Most GC teams have 2 to 17 games per map. Reliability is counted in games and thin windows are flagged.
- **Default spots.** Many placements are popular rather than rehearsed; the eligible and peer baselines and the later-games check reduce but do not remove this.
- **Later-games checks are small.** Teams have 8 to 24 games on a map, so about 3 to 8 are held out. A false `repeated` or null `validated` often means too little later data, not a changed habit.
- **Interpret is retrospective.** At fixed round times it is weak (Gate 1).
- **Gate 4 (VOD) is closed and dropped.** PreRead has no VOD sync. Round lists open in the built-in 2D replay on a local build with the data.
- **Sequences.** None is validated on later games (Gate 5: 0 of 11). No destination claim is made for any team.
- **Judges' build.** Option B (section 11) serves aggregates for selected teams and maps only, with no replay and no synthetic fallback. A request outside the snapshot is an error, not a number.

## 10. What we did not build

VOD embedding or sync (dropped; rounds open in the 2D replay); landing for abilities outside the six; live or in-game use; a hosted multi-team version (the architecture allows it, nothing with real data is deployed); committing Riot art to the repository; automatic recommendations of what to do about a finding; any validated utility sequence.

## 11. Judges' snapshot (Option B, built locally, not deployed)

`scripts/export_aggregates.py` reads only the local cache and writes a snapshot of the API responses (an index plus a pack of JSON documents) for the leagues, years and teams listed in `deploy/option-b/selection.toml`, with Cloud9 always included. `--verify` checks that an export is consistent and aggregate-only. The Worker in `deploy/option-b/` puts the whole site behind a password and answers `/api/*` from a private bucket, with the same parameters and defaults as the FastAPI app. The web build with `VITE_JUDGE=1` shows a visible error for any missing, unreachable, malformed or synthetic response. Replays are not exported: `/api/replay/*` answers 404 and the app does not substitute a synthetic one.

Status: rehearsed end to end on a synthetic league (`deploy/option-b/rehearse.sh`: local bucket, local Worker, nothing uploaded). Not deployed with real aggregates; that needs the owner exception recorded in `AGENTS.md`.

The two hosted builds differ. The public demo (`VITE_DEMO=1`) is synthetic everywhere, including its replay, and labels it. The judges' build is real aggregates only and shows no replay.
