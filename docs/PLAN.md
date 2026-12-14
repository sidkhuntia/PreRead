# PreRead | Build plan

*Which team habits are worth reviewing?*
Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 1 (VAL/GC). Deadline **Tue 12 Jan 2027, 11:00 PST**.

**Legend.** **[V]** = verified by me this session against a primary source. **[B]** = taken from the brief, not re-checked by me. **[A]** = assumption, to be confirmed. **[P]** = my proposal.

## 0.5 Synthetic focus preview

The branch `preview/focus-plan` implements the [focus plan](FOCUS_PLAN.md) for synthetic review. Open `/?mode=mirror` to start on the wall. The public preview uses invented matches, and the private judge deployment remains separate. Later checks now use earlier definitions for both team and comparison counts. Game-level coverage cannot detect every partial recording. Historical Gate 5 and Lotus numbers need a local rerun before reuse as revised results. Human evaluation and video recording remain open.

The preview now separates setup rounds from planted chain rounds. Verify each list independently, including chains that failed the later check. The local API and synthetic preview can show the benchmark behind each verdict. The judge snapshot retains its approved fields, so missing benchmark details must remain explicitly unavailable.

Synthetic acceptance covers the 66 authored rounds, the first replay action, restored setup links and keyboard focus. Opponent comparison pools and auxiliary scoreboard figures (assists, average damage and headshot percentage) remain illustrative. The demo checks two selected chains without running candidate discovery or multiple-testing correction. Use the local pipeline for real validation.

## 0.4 Approved focus plan

**14 December 2026.** Follow the [complete working plan](FOCUS_PLAN.md) for remaining submission work. It supersedes conflicting scope, claims, judging guidance and demo instructions below. Older sections are historical. Section 0.3 records the existing build. Approval does not mean these changes have shipped.

Help a coach decide which habits deserve review. Open the judge demonstration with “If Cloud9 were scouting Cloud9, what would stand out?” Explain the wall, compare it with other teams, check later games and open a supporting round. Show the same workflow for opponents.

Check the method and missing data before finalising figures. Keep site claims conditional, coverage verifiable and the judge flow usable without replay. Test comprehension with a non-player and usefulness with an analyst separately. Offer Patterns in both demos. Pool only approved game aggregates in the judge build and link to scoreboards. Choose map and side first, then optionally select teams, events and games together to pool matching rounds. Keep Before site hits directly accessible. Defer expanded exports. Only claim tools actually used.

## 0.1 Update after the gates (10 Dec 2026)

Gate results are in `docs/gates/SUMMARY.md`. Decision: **Go, with Detect as the headline.**
- Detect passes (median 21 rehearsed clusters per team and map). Half could be default spots, so the UI compares to league frequency. Buy-phase casts are included.
- Landing passes for 6 abilities only (Snake Bite, Frag-ment, Nanoswarm, Hot Hands, Razorvine, Incendiary), with 3 to 27% coverage. All other abilities show an aim ray with an "aim only" badge.
- Interpret passes the oracle test at 10 s before the execute but is weak at fixed round times. It is an evidence panel ("what appeared in the last 10 to 20 seconds"), not the hero and not an early warning.
- VOD sync (Gate 4) is closed and dropped (owner decision, 12 Dec 2026). Round lists open in the 2D replay instead.
- **The hero insight becomes the Detect one**: "Their Viper wall from this spot is rehearsed (n casts, k games), and the league rarely repeats it." The backup hero (Detect + Change Radar + Mirror) is now the main line.

## 0.3 Update after Gate 5, the Brief and Option B (13 Dec 2026)

The sections below are the original plan and keep their wording, including placeholder numbers and the VOD idea. Where they conflict with this section, this section wins.

- **Gate 5 (baselines, later-games persistence, sequences) is run.** Results in [docs/gates/gate5_sequences.md](gates/gate5_sequences.md). The strictest baseline cuts distinctive placements from 79% to 62%. Of placements with a later-games count, 38% were seen again and 17% clear every baseline. 11 sequences survived the correction and none could be tested on later games (0 validated, 0 not confirmed, 11 not testable). A shuffled-site control produced a finding in 1% of runs. **No sequence claim is made anywhere.**
- **The hero insight now has real numbers.** [docs/gates/lotus_case.md](gates/lotus_case.md): Cloud9 GC on Lotus attacking, the Viper Toxic Screen from one spot and aim in 42 of 76 rounds across 7 games (55.3%, range 44.1% to 65.9%). League 2.1%, teams with a Viper 4.7% (149 of 3,201), same-competition peers 0 of 33 (thin). Later games: 10 of 20 rounds. 18 placements, none with a sequence. The "66 of 76" figure in earlier files is superseded. The hero is repetition evidence, not a prediction and not a destination claim, and it is not a Gate 5 result because Cloud9 GC has 7 games on Lotus and Gate 5 needs 8.
- **Built.** The Brief (up to three habits per team, map and side), the Mirror Audit (repetition and destination as separate verdicts per setup), fair baselines, the later-games check, sequence analysis (with no validated result), Change Radar, the last-10-to-20-seconds panel, Replay & Stats. The Brief and Audit show only the backend's `repeated` and `sequence.validated` flags (true, false, or null for not checked); the web app has no thresholds of its own. 99 Python and 75 web tests, independently verified, all on synthetic fixtures.
- **Option B (judges' build) is deployed (13 Dec 2026).** Worker password gate, a private Workers KV namespace (free plan; R2 would have needed a payment method) with the aggregate snapshot cut into verified chunks, no replay and no synthetic fallback. The owner's narrow exception to the no-upload rule is recorded in `AGENTS.md`. The full `deploy/option-b/rehearse.sh` passes on a synthetic league with no typecheck bypass (569 requests), and the real snapshot (2883 entries) passed locally and then live: 401 without the password, every exported request with it, Cloud9 GC Lotus 42 of 76. Torn down when winners are announced. This replaces the private Hugging Face Space as the judges' plan; the Space code stays in the repo and is not planned.
- **Video.** The storyboard in section 8 is superseded by [docs/VIDEO_SCRIPT.md](VIDEO_SCRIPT.md) (about 320 words of voiceover, built on the Lotus case, the Audit and a synthetic replay cut, matched to the screens as built).
- **Still open.** Screenshots must be retaken (the committed ones show superseded figures). No analyst has evaluated the tool. The owner's JetBrains verdicts are not written.

## 0.2 Update after the Discord channel (11 Dec 2026)

The organisers answered the licence, hosting and data questions in `#hackathon-2026-general` between 18 Nov and 10 Dec. Verbatim quotes and dates are in [LICENCE_NOTES.md](LICENCE_NOTES.md). What changes:

- **Hosting (Q3).** A password-protected demo is allowed and "encouraged because it will simplify judging". The licence covers deployment, so no written permission is needed, and testing instructions should be visible only to judges. Derived aggregates may be served. Raw GRID files and bulk derived exports stay out of git and off the host. The repo's `AGENTS.md` rule is stricter ("never upload ... outside the owner's machine"), so a judge-only demo needs a narrow owner exception before deployment. Local-first remains the default. **[V]**
- **Riot assets (Q4).** Official VALORANT minimaps via valorant-api.com are allowed, as are agent, map and ability names and outlines drawn from player positions. The shipped view keeps the self-built outlines; the official minimap stays an optional runtime overlay. **[V]**
- **Riot policy (Q7).** The scouting clause is read as targeting pre-match overlays and PII, not post-hoc analysis of official tournament data. GRID-only entries need no Riot registration or key. The non-endorsement footer stays. **[V]**
- **Video.** A round-level table (date, opponent, round, cast time) is allowed, and broadcast clips are allowed with care for copyright. The storyboard stays aggregate-first. **[V]**
- **Data limits.** There are no replays or denser data beyond the starter repo. GRID does not emit player-used-ability events for some agents; an entrant's count reported zero ultimate casts for Neon, Jett, Astra, Phoenix, Reyna and Veto, and about half of Viper's Pit casts appear only in the supplement. Any ultimate-based feature needs the supplement and phase-level timing. The hero uses the Viper wall (Toxic Screen), so it is unaffected. **[V]**
- **Judging.** Judges may use laptops, so test the UI at 1280x800 and 1440x900. **[V]**
- **Open.** The raw meta CSVs (`series.csv`, `games.csv`, `rosters.csv`) were asked about on 10 Dec and not answered. Do not serve them verbatim. Cloud9's presence in the 2026 data is unclear in the channel; verify team IDs before framing the Mirror. The licence ends at the winners-announced date, "for now". **[A]**

## 0. Status, corrections to the brief, and open questions

**What I could and could not do this session**
- Re-read: Submission Specifics, Official Rules, Resources, the starter repo's README / AGENTS.md / ability-supplement README, the C9 Scout Devpost page, Riot's general developer policy, and valorant-api.com's map endpoint. **[V]**
- **I did not run the feasibility gates.** The README and AGENTS.md say the data may not be uploaded or mirrored "outside the user's machine". This planning session runs in a cloud container, so I fetched only the three documentation files and no feed data. All four gates are therefore plan items (section 2) with thresholds, to be run locally in week 1. Every number in the brief's `data_facts` stays **[B]** until then.

**Corrections to the brief**
1. **LICENSE file.** The Submission Specifics page lists five items (working project, code repo, YouTube video ≤3 min, methodology write-up, JetBrains tooling explanation). It does **not** mention an open-source LICENSE at the repo root, nor a separate "description". **[V]** The brief says it is required; I could not confirm that on those pages (the repo-license wording may sit in a Devpost form field). We will include one anyway. The "tooling explanation" is a distinct required item.
2. **Committing .idea / .junie / .air** is encouraged in the brief. I found no such statement on the three pages. **[V, absence]** The Discord confirms it (21 Nov: commit `.idea`, `.junie`, `.air`, `.run` and `AGENTS.md`, and declare the use). We do it regardless (it is also our evidence for criterion 1), after scrubbing machine-specific paths and secrets.
3. **Hosted demo.** Submission Specifics asks for "a functional access link or judge-accessible build". **[V]** That is satisfied by a public repo with run instructions, as C9 Scout did (local `python run.py`). It does not say a hosted site is required. **Answered 9-10 Dec:** a password-protected judges' demo may serve derived aggregates, and is encouraged (see 0.2).
4. **C9 Scout's JetBrains use** is PyCharm, DataGrip (DuckDB exploration) and Junie (tests from synthetic fixtures). **[V]** It does **not** list JetBrains Air or WebStorm. That is the opening on criterion 1, which is also the first tie-breaker.
5. **Prizes.** $6k / $2k per category and a $1k bonus **[V]**, plus a $100 Cloud9 Store gift card and JetBrains All Products Pack discount per prize. A project can win only one category prize and one bonus prize.
6. **Riot policy.** Rules require compliance with Riot developer policies. **[V]** The general policy says nothing about map images, points developers to Riot's own asset sources, requires a visible non-endorsement disclaimer, and bars products that "give some players an advantage others wouldn't otherwise have". Whether pro-scouting from official tournament data is fine is not addressed. **Answered 20 Nov:** the clause is read as targeting pre-match overlays and PII, not post-hoc official-data analysis (see 0.2).
7. Equal 20% weighting of the five criteria is inferred from "equally weighted". **[V]** Judging runs 27 Jan-3 Feb; winners about 8 Feb.
8. The README states the usual data rules the brief paraphrases, and adds: the licence ends when the hackathon ends, and a **"small excerpts acceptable only to demonstrate to judges"** clause. **[V]** Screenshots in the video and write-up must stay aggregate and small.

**Questions that shape the plan**
Q3, Q4 and Q7 are answered in Discord (see 0.2). They stay in the table so the trail is visible.

| # | Question | Plan position |
|---|---|---|
| Q1 | Primary user: Cloud9 GC staff or the VCT team? | **[A]** GC (5 Hz, current 2026 data). VCT 2025 only for league-wide training and the Cloud9 mirror, flagged low-precision. |
| Q2 | Team size and weekly hours? | **[A]** 1-2 people, ~25 h/week each. The schedule below is written for that; cut list in section 7 if less. |
| Q3 | May a hosted demo serve derived data? **Answered 9-10 Dec: yes, a password-protected judges' demo is encouraged.** | Local-first by default; optional judge-only demo after a narrow exception to the `AGENTS.md` no-upload rule. |
| Q4 | Map visuals: Riot art vs self-built outlines? **Answered 19 Nov: official minimaps are allowed.** | **[P]** Outlines rebuilt from player positions stay the shipped path. The official minimap is an optional runtime overlay, never committed. |
| Q5 | Is a VALORANT specialist among Category 1 judges? | **[A]** No; write for smart non-specialists. |
| Q6 | Does `meta/teams.csv` list earlier names for Cloud9 GC, and is there a current C9 VCT or GC team in the 2026 data? | Check on day 1 (also resolves team IDs and the Mirror framing). |
| Q7 | Is Riot-policy "competitive advantage" language a problem for this tool? **Answered 20 Nov: no, the clause targets pre-match overlays and PII.** | Closed. Keep the non-endorsement footer; no Riot key for a GRID-only entry. |

## 1. Concept and hero insights

**PreRead** answers one question: *"Which of this opponent's utility is rehearsed, and what does it give away?"* It finds the placements a team repeats (lineups on attack; trips, alarm bots and walls on defence, including buy-phase setups), estimates where thrown damaging utility lands (badged *damage-confirmed* or *estimated*), learns league-wide which early utility predicts the site hit and how many seconds ahead, flags what is new or dropped against a reference window, and opens the exact rounds behind every number against the broadcast VOD. The same view runs on Cloud9 ("what opponents can read about you"). It is a VOD-first tool: data tells the analyst what to watch and why, not a report generator or chatbot.

**Hero insight (primary) [P].** *"Their Viper's B-main wall from spot X is a rehearsed lineup (n casts, k games). League-wide that wall precedes a B hit in 78% of rounds; for this team it is 7 of 9. It shows ~18 s before the execute and is visible from B site."* (Format only; numbers are placeholders from the brief and must come from real data.) It is chosen because it uses every component (Detect + Interpret + VOD) in one sentence and reads in 10 seconds.

**Backup hero [P].** A **Detect + Change Radar + Mirror** story that needs no model: *"Cloud9's own Lotus defence set the same Cypher trapwire spot in N of M rounds across K games, and an opponent could see it in the buy phase."* It survives if the Interpret gate fails, because it only needs counting.

## 2. Feasibility gates

**Results (10 Dec 2026):** see [docs/gates/SUMMARY.md](gates/SUMMARY.md). Gates 1 to 3 run: Detect passes, Landing passes for 6 abilities, Interpret passes at 10 s before the execute but not as a fixed-time early warning (downgrade to evidence panel). Gate 4 is closed and dropped (12 Dec). Gate 5 (13 Dec) is in [docs/gates/gate5_sequences.md](gates/gate5_sequences.md): see 0.3.

Run **locally**, week 1 (10-16 Dec), against a clone at `STL_DATA_DIR`. Gate code is throwaway and results are written only as aggregate tables into `docs/gates/` (no event-level data). A gate that fails must be reported with its number, not re-tuned until it passes.

### Gate 1 - Interpret (does early utility predict the site?)
- **Label.** Plant site where a plant occurred (~60% of attack rounds **[B]**). For no-plant rounds: use the site-zone of the attackers' first kill/damage event *only* if it falls inside a site polygon; otherwise exclude, and report results on both "planted only" and "planted + inferred". Never treat "no plant" as a third class.
- **Defining "pre-execute" without leakage [P].** Execute time `T_e` = earliest of: first attacker cast or damage event inside a site-zone polygon, or plant time minus the median walk time. Features use only events with timestamp ≤ `T_e - k`, for k ∈ {0, 5, 10, 15, 20, 30 s}. Attacker casts located inside the site polygon are excluded from features at every k. Because `T_e` uses the outcome, also report a **deployable variant** that cuts at absolute round time (30, 45, 60 s). Rank the deployable variant as the headline.
- **Features.** Counts by (ability, zone, side-of-caster) with a coarse zone grid per map (about 8-12 zones); no player identity.
- **Model.** Per-map multinomial logistic regression with L2 (plus a gradient-boosted tree as an upper-bound comparison only).
- **Validation.** Leave-whole-games-out (grouped K-fold by game; also by event to detect drift). Compared against (a) map base rate and (b) opponent's own base rate (leave-game-out, with Laplace smoothing).
- **Pass (proposed) [P].** Per map, on ≥300 held-out labelled rounds: log-loss improvement ≥0.03 nats over **both** baselines at k=10 s, with a paired-bootstrap 95% CI over games that excludes zero. **Go** if ≥3 maps pass (including Lotus or Haven, since those are Cloud9's deepest). The 0.03 threshold is about 4% of a two-site coin flip (0.693), small enough to be reachable and large enough that a 10-second signal is real. It is a judgment call; if every map sits at 0.02-0.03 report it as "weak" and downgrade Interpret to an "evidence panel" rather than a headline.
- **Fail ⇒ fallback (below).**

### Gate 2 - Landing (which abilities have a usable landing model?)
- Data: all 5 Hz GC series with `quality=ok`. Label = position of the first victim damaged by that ability within a per-ability time window (start with 6 s **[B]**; tune per ability on validation games only).
- **Pass per ability [P].** ≥150 damage-labelled casts across ≥40 games; held-out (leave-game-out) bearing error median ≤10° and distance MAE at least 25% lower than the "always predict that ability's median distance" baseline. Abilities that fail are shown as aim-ray-only and badged *estimated, unvalidated*.
- **Known bias.** Only casts that hurt someone are labelled (15-35% **[B]**), and victims stand anywhere within the area of effect. Report this plainly as a coverage figure, and present damage-confirmed zones as zones (~radius of the ability), not points.
- Excluded from the model: bounce-based and map-placed utility (Brimstone/Astra placements), and non-damaging utility other than the aim-ray display.

### Gate 3 - Detect (do rehearsed placements exist in sufficient number?)
- Filter: GC 5 Hz, `quality=ok`, horizontal speed below a threshold (start at 30 cm/s; sweep 10-60).
- Cluster casts per (team, map, ability) with DBSCAN on position and aim jointly (start: ε≈150 cm position, ≈4° aim; sweep).
- **Pass [P].** For the top-8 GC NA 2026 teams, the median (team, map) pair on that team's top-3 maps yields ≥5 clusters with ≥3 casts in ≥2 different games. Control: the same procedure with cast times shuffled across rounds within a team (a permutation null) must yield markedly fewer clusters (report both).
- **Buy-phase check.** Count placeables with `in_grid=false` versus true by ability, and their timing relative to round start and to the end of freeze time. Decide whether buy-phase casts are included in Detect (needed for the "trap set before the round" story).
- **Fail ⇒** Detect narrows to attack lineups only, and the headline moves to Interpret; if both fail, stop and call the owner (this changes the concept).

### Gate 4 - VOD (closed, dropped 12 Dec 2026)
Owner decision: no VOD feature. The text below is the original plan, kept for history.
- Sample 5 GC NA 2026 matches including two Cloud9 matches: is a public full-match VOD on YouTube/Twitch available, are maps separable, and does one sync point per map hold within ±3 s through tactical pauses (check start, mid, and last rounds)? **Pass [P]:** ≥4/5 matches have VODs and ≥80% of checked rounds align within ±3 s on a single sync point; otherwise sync per round (more manual work, tell the user) or fall back to "round number + game clock" (no embedded video).

### Go / no-go and fallback
| Date | Decision |
|---|---|
| gate completion | Gates 1-4 reported. **Gate 1 fail ⇒ drop Interpret.** Ship Detect + Landing + Change Radar + VOD + Mirror under the same name and tagline (the question becomes "which utility is rehearsed and what is new"). |
| gate completion | Gate 3 fail ⇒ stop and ask the owner (concept change); Gate 2 fail ⇒ Landing becomes aim-ray display only. |
| late in the build | Last chance to cut Interpret from the demo if its held-out result is borderline in practice. |

## 3. Data pipeline

- **Layout.** Data lives at `$STL_DATA_DIR` (default `../stl-hackathon-2026-grid-starter`), outside the repo. Derived data goes to `$PREREAD_CACHE` (default `~/.cache/preread`, outside the repo; also gitignored). **[V]** The README `.gitignore` entries are copied verbatim plus `.preread-cache/`.
- **Index first.** Use `val/series.csv` and `meta/*.csv` (games, teams, players, rosters, characters) to choose series. Never glob the data dirs.
- **Streaming.** `zstandard.open(path, "rt")`, line-by-line, per feed session. One worker per series; write per-series Parquet/DuckDB tables to the cache. **[V]** Data is ~160 GB uncompressed; never decompress to disk wholesale (AGENTS.md says to ask before decompressing many files).
- **State reconstruction.** Merge `seriesState` into the last full state only when `includesFullState` is true; otherwise merge partial states by ID. Apply `!` events as reversals. Group events into rounds from `game-started-round` / `game-ended-round` segments; round clock from freeze-time end.
- **Rollbacks / invalid.** Drop events for any game ID rolled back by `series-!started-game`. Exclude `session_valid=false` series from results (58 series end invalid **[V]**); series 2855902 has no games and no supplement **[V]**. Process the three two-session files (2855006, 2890336, plus an LoL one) per session, since `sequenceNumber` restarts **[V]**. Drop supplement rows for maps GRID merged or omitted (2855906, 2877148, 2890334, 2890361 **[V]**).
- **Supplement join.** `grid_event_id = events[].id` for `player-used-ability`; keep `in_grid=false` rows as their own table. **[V]** Use `interpolated` only when `quality=ok`; for `gap_exceeded` use the frame with the small `offset_ms`. Use supplement positions in preference to GRID's own 2D position. **[V]** Mark series as low-rate if `frame_after.offset_ms - frame_before.offset_ms ≈ 1000` (VCT Americas 2025). **[V]**
- **Team identity.** Join on team IDs only; names change and collide. **[V]**
- **Map transform.** Per-game map bounds in GRID state give the playable area **[B]**. For the optional overlay, valorant-api.com's `/v1/maps` returns per-map `xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd` and named callouts (Lotus: 28 callouts) **[V]**. The standard conversion is `px = y·xMultiplier + xScalarToAdd`, `py = x·yMultiplier + yScalarToAdd` (note the swapped axes) **[A: from community convention; verify against a plotted Cloud9 match on day 2]**. Default view: outlines rebuilt from positions (Q4). Callouts come from valorant-api.com data only if policy review allows; otherwise our own zone grid with numbered zones.
- **Schema.** Tables: `casts`, `damage`, `kills`, `rounds`, `plants`, `clusters`, `landing_pred`, `signals`. A `provenance` column (series, game, round, event id) on every row so any number opens its rounds (component 5).
- **Keeping data out of git.** (1) The `.gitignore` above; (2) a pre-commit hook that fails if any staged path matches `\.(zst|jsonl|parquet|sqlite|duckdb)$` or the data dir name (the README's own check **[V]**); (3) CI check with the same command; (4) never `git add -A`; (5) committed artefacts are code, tests on **synthetic** fixtures only, and aggregate gate tables; (6) screenshots/video use aggregates and few rounds. Trained weights are derived data: keep them in the cache, never publish (rule **[B]**, consistent with the README's no-outliving-pipelines clause **[V]**).
- **Model training.** Small models retrained from the local clone by a documented `make train` command; no weights shipped. Judges who run it get the data from the starter repo, as the README intends. **[V]**
- **AI tooling.** Turn on every "do not train on / retain my inputs" opt-out in each AI tool used. **[V, rule]**

## 4. Analytics and models

### 4.1 Detect (Lineup Fingerprint) - counting, no model
- **Method.** Gate 3 pipeline on `quality=ok` casts below the speed threshold; cluster on position + aim; each cluster = a candidate "rehearsed placement". Retain clusters with ≥3 casts in ≥2 games.
- **Defence.** Placeables (Cypher trips, Killjoy alarm bot/turret, Vyse walls, Chamber trips) and recon from stationary spots; buy-phase casts included if Gate 3 says they exist.
- **Post-plant.** Plant spots (from plant events), post-plant lineups (casts after plant by attackers), defuse habits (tap / stop / half-defuse from `beginDefuseBomb`, `stopDefuseBomb`, checkpoint, `defuseBomb` events **[B]**) shown against a **league-wide prior** with the sample size.
- **Shown to user.** Marker on the map per cluster with: casts, games, rounds, last seen date; the aim ray; list of rounds.
- **Failure modes.** 1 Hz VCT data (aim blurred, flagged); a stationary caster at a common default spot is "popular" but not "rehearsed", so compare to league frequency for the same cell; casts clustered because of one game only (hence ≥2 games); map or patch changes; position jitter.

### 4.2 Landing (small supervised model)
- **Target.** Landing zone of thrown damaging abilities (e.g. Snake Bite, Paint Shells, Hot Hands; start list **[B]**, final list from Gate 2).
- **Features.** Cast position, aim vector (bearing, pitch), velocity, ability, map. Aim gives bearing well (median error 4°-16° on one match **[B]**); the model mostly learns distance. Per-ability gradient boosting or monotone regression; baseline = per-ability median distance.
- **Validation.** Leave-game-out; report bearing and distance error per ability; only abilities passing Gate 2 are badged.
- **Shown.** *Damage-confirmed* (a victim was hurt in that cast's zone) or *estimated* (model) badge; zone, not point; coverage line: "X% of this ability's casts can be confirmed".
- **Failure modes.** Selection bias toward casts that hit someone; bounce and wall-clipping abilities; areas of effect larger than the error; non-damaging utility has no label (ray only).

### 4.3 Interpret (Read the Round)
- **Method.** Gate 1 model per map (patch as a feature or stratum if sample allows), trained league-wide on all teams.
- **Output.** For a chosen utility signal: P(site | signal seen by time t) vs map base rate, plus median lead time to execute. Opponent view: their rate vs league ("7 of 9 vs 78%") with an interval; display the interval, not just the point.
- **Visibility tag.** Each signal tagged *visible / audible / hidden* to defenders by a hand-written rule table (e.g. a wall is visible from sites X/Y), authored by us. **[A]** Needs review by someone who plays VALORANT.
- **"No reliable tell".** Shown whenever no signal passes the held-out test (lift ≥ threshold, CI excludes zero), and for any opponent×signal with fewer than 5 observations.
- **Failure modes.** Leakage (see Gate 1 definition); confounding by agent comps or economy (stratify and include in the model as controls); defenders react to the utility rather than utility predicting the site; patch shifts; multicollinearity among utility counts; too few rounds per map.

### 4.4 Lens (Change Radar)
- **Method.** Presence/absence of a cluster, signal or setup in a reference window (previous split, patch or roster, chosen in the UI) vs the current window. "New" = ≥3 casts in ≥2 games in the current window, zero in the reference with at least the same number of rounds. "Abandoned" is the mirror case. No rates compared.
- **Shown.** Per item: counts in both windows, the rounds in each window, and a plain-language note on window size.
- **Internal surprise score.** A smoothed count-based "how unusual was this round" used only to **rank rounds to watch**, never shown as a prediction.
- **Failure modes.** Roster changes, sparse windows (flag "reference window too thin"), map pool rotation.

### 4.5 Mirror on Cloud9
- Same components on Cloud9 GC (2026, deepest maps first: Lotus 7 games/147 rounds, Haven 4/81, Summit 3/65 **[B]**) and Cloud9 VCT 2025 (Lotus 289 rounds, Haven 172 **[B]**), under "what opponents can read about you". Check team IDs and earlier names (Q6).
- Evidence is identical; VCT items carry a *1 Hz positions* badge.

### 4.6 Evidence-to-VOD
- Every number opens a round list: game, round, clock time, player, ability. Convert clock to VOD time with one manual sync point per map (Gate 4 decides per-map vs per-round). Stored as a small annotation JSON under the user's cache; sync points for demo matches may be committed since they contain no event data (**[A]**: confirm this is acceptable).

## 5. Product and UX

**User:** an analyst or coach who reviews VOD and has minutes, not hours. No stats vocabulary.

**Flow.** Opponent → map → *Tells* (default view) → click a marker → *Evidence drawer* → *Watch rounds* (VOD list).

**Screens**
1. **Home / pick.** Choose opponent (default: next-match selector), map, side (Attack/Defense), window ("last 3 months", "this patch", "since roster change"). Shows data strength (rounds on this map) before anything else.
2. **Tells (map).** Outline or minimap with numbered rehearsed placements. Marker size = number of casts; colour = agent. A one-line sentence per marker.
3. **Evidence drawer.** The sentence, then "9 casts · 4 games · 7 of 9 rounds before a B hit · league 78%", a mini bar for league vs this team, the interval in words ("could plausibly be 40-95%"), a visibility tag, and a *Watch rounds* button.
4. **What's new.** Change Radar list: new / dropped placements and tells with counts.
5. **Mirror.** The same screens for Cloud9, with a banner "what opponents can read about you".
6. **Round list / VOD.** Timestamped rounds, ordered by usefulness (surprise score), with a sync-point widget the user sets once per map.
7. **Method & limits.** One page that explains each badge in plain words.

**Filters** (all simple chips, no free text): team, map, side, agent, player, ability, window/patch, plus composition and weapon where the data supports them. Persist filters in the URL (**[V]** C9 Scout has this; we match it, it is not a differentiator).

**Confidence display.** Always counts first ("9 casts, 4 games"), then comparison, then words. Three levels: *Reliable* (≥3 games), *Early signal* (2 games), *Not enough* (hidden by default). Never a bare probability.

**Limits labelled in the UI (badges):** *1 Hz positions (VCT 2025)*; *cast position only (no trigger events)*; *landing: damage-confirmed / estimated*; *placed before round (buy phase)*; *window too thin*; *no reliable tell*.

**Visual language.** Custom design system (WebStorm-developed), no Riot art in screenshots unless Q4 clears it. Includes a non-endorsement footer ("not endorsed by Riot Games" **[V]** policy requirement).

## 6. Tech stack and JetBrains usage

| Layer | Choice | Why (judging / licence) |
|---|---|---|
| Ingest + analytics | Python 3.12, `zstandard`, DuckDB/Parquet, scikit-learn | Streaming, local, reproducible; derived data stays in the cache. |
| API | FastAPI over the local cache | Small, typed, easy to test. |
| Frontend | TypeScript + React + Vite, SVG map | Gives the "complete product" feel (criterion 2); built in WebStorm. |
| Run | `make setup && make ingest && make train && make serve`, `STL_DATA_DIR` env var | Judges can reproduce with their own copy of the data. |
| Hosting | Local-first by default; optional judge-only demo (Q3 answered) | Licence-safe. Aggregates only, behind a password, removed after judging; deployed under the owner's recorded exception (private Workers KV). |

**JetBrains evidence plan (criterion 1 and tie-breaker).** The rules require at least one tool; we aim for all four and record real use. **[V]** (rule), **[P]** (plan).
- **PyCharm** - pipeline and model code, profiler for streaming speed, debugger on state reconstruction, scientific tools for gate notebooks. Shared run configs in `.idea/runConfigurations`.
- **DataGrip** - DuckDB/Parquet exploration of the cache; saved queries for each gate committed under `.idea/` or `docs/queries/` (queries contain no data).
- **WebStorm** - frontend, with its TypeScript tooling and Vitest/Playwright runners.
- **JetBrains Air** (the featured tool this year **[V]**) - parallel agent tasks for well-bounded work: a test suite per pipeline stage, the zone-grid generator, the evidence-drawer component. Keep the task transcripts or screenshots.
- **Junie** - focused tasks with written briefs (unit tests on synthetic fixtures, refactors, README run-instructions checks). C9 Scout used Junie for tests only, so we additionally use it on refactors and review. **[V]**
- **Capture.** Commit `.idea/` (runConfigurations, codeStyles, shared inspection profiles, DataGrip queries), `.junie/` (guidelines, tasks) and `.air/` if produced, after scrubbing; keep a `docs/AI_WORKFLOW.md` journal updated weekly (what each tool did, one example prompt, one failure). The methodology write-up has a "Tools" section; the AI workflow story (bonus, needs a direct URL **[V]**) reuses the journal.
- Honesty rule: only claim what actually happened and is in the journal.

## 7. Sequencing (no calendar; owner opted out of timelines)

Order of work: gates first, then a thin end-to-end slice (one opponent, one map), then depth, then packaging (video, write-up, README, AI workflow story). The only fixed date is the 12 January 2027, 11:00 PST deadline. Cut order if time runs short: Landing breadth, Lens, VCT mirror, second map, Interpret (use the backup hero).

## 8. Demo video storyboard (≤3:00, written for non-specialists)

*Superseded 13 Dec by [docs/VIDEO_SCRIPT.md](VIDEO_SCRIPT.md), which has no VOD and no sequence claim. Kept for history.*

| Time | Scene | Voiceover idea |
|---|---|---|
| 0:00-0:15 | Analyst scrubbing a VOD, clock spinning | "Before every match, analysts spend hours hunting for what an opponent repeats." |
| 0:15-0:30 | PreRead home: pick opponent, Lotus, Defence | "PreRead shows which of their utility is rehearsed, and what it gives away. For Cloud9's Game Changers staff." |
| 0:30-1:30 | **Hero insight**: marker for the Viper wall → evidence drawer ("n casts, k games; 7 of 9 vs league 78%; ~18 s before the execute; visible from B") → *Watch rounds* → VOD at the exact moment | Show the real numbers; zoom on sample sizes; name the badge (damage-confirmed or estimated) |
| 1:30-2:00 | What's new radar: "new this split / dropped" | "Change since last split, no stats degree needed." |
| 2:00-2:30 | Mirror: Cloud9 on Lotus, "what opponents can read about you", a buy-phase placement | "The same lens, pointed at ourselves." |
| 2:30-2:50 | Honest limits slide: where it can't tell (1 Hz VCT, no trigger events, held-out test result, "no reliable tell" shown) | "When it can't tell, it says so." |
| 2:50-3:00 | Built with PyCharm, DataGrip, WebStorm, Air and Junie (one line); repo link | |

Rules: the first 20 seconds must contain the problem and the user; no jargon; judges may stop watching at 3:00 **[V]**. Keep any data on screen aggregate and small (README excerpt clause **[V]**).

## 9. Submission checklist

| Requirement | Source | Plan item | Done |
|---|---|---|---|
| Working project / judge-accessible build | Submission Specifics **[V]** | Public repo + `make` run instructions; clean-machine dry run; optional judge-only demo now allowed (Q3), subject to the `AGENTS.md` exception | ☐ |
| Public code repository with source | Specifics **[V]** | Public GitHub repo, no data (hook + CI check) | ☐ |
| Open-source LICENSE at root | Brief **[B]** (not on the pages I read) | MIT file at root (change if the team prefers another OSI licence) | ☑ drafted |
| YouTube video ≤3 min, public | Specifics **[V]** | Section 8 storyboard | ☐ |
| Methodology write-up | Specifics **[V]** | `docs/METHODOLOGY.md`: data, models, validation tables, limits | ☐ |
| JetBrains tooling explanation | Specifics **[V]** | `README` section + `docs/AI_WORKFLOW.md`, committed `.idea/.junie/.air` | ☐ |
| Bonus: AI workflow story URL | Rules **[V]** | `docs/AI_WORKFLOW.md` linked on the form | ☐ |
| Data licence | README/AGENTS **[V]** | Section 3 safeguards | ☐ |
| Riot policy: non-endorsement, assets | Rules + policy **[V]** | Footer; self-built outlines shipped (Riot art allowed but not used) | ☐ |
| AI tools' training opt-out | README **[V]** | Set in each tool; recorded in journal | ☐ |

| Judging criterion | How PreRead addresses it |
|---|---|
| 1 Technological Implementation (and tie-breaker) | [Documented Junie work and PyCharm use](AI_WORKFLOW.md), automated tests, reproducible pipeline and held-out validation |
| 2 Design | Coach-first flow; badges; one-page limits; polish time reserved |
| 3 Potential Impact | One user (Cloud9 GC staff), one problem (VOD hours); Mirror |
| 4 Quality of the Idea | "Rehearsed vs popular" and "what is new", with honest tells; not a report generator or chatbot |
| 5 Presentation | Storyboard, one hero, end-to-end on real data, limits shown |

## 10. Risk register (top 10)

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| 1 | **Overlap with C9 Scout** (submitted 3 Dec; covers zones, sentinel setups, league comparison, Operator, self-scout, shared URLs, anti-strat **[V]**) | High / High | One-sentence pitch: **"C9 Scout tells you what a team does; PreRead tells you which of it is rehearsed, what it gives away, and which rounds to watch."** Do not build features they already have (Operator tab, rulebook). Re-check their repo weekly. Differentiators: lineup fingerprinting, landing estimate, tell lead-time, Change Radar, VOD links. |
| 2 | Interpret fails Gate 1 | Med / Med | Fallback in section 2; backup hero needs no model. |
| 3 | Too few rounds per team/map (GC NA: ~46 rounds per map **[B]**) | High / Med | Count casts not rounds; "not enough" state; league prior for rare habits. |
| 4 | Landing model qualifies few abilities | Med / Low | Honest badges; ray display for others. |
| 5 | VODs missing or sync unreliable | Med / Med | Gate 4; fall back to round and clock list. |
| 6 | Data-licence breach (data or derived data in git) | Low / Severe | Hook + CI + `.gitignore`; synthetic test fixtures; scrub `.idea`. |
| 7 | Map assets / Riot policy objection | Low / Low | Official minimaps and Riot API data are allowed (19-20 Nov); self-built outlines stay the default; non-endorsement footer; no Riot key for GRID-only. |
| 8 | Hosted demo allowed; our no-upload rule was the blocker, now lifted for one private KV namespace (13 Dec), so the judges' build is live; risk left is a quota or consistency hiccup (503, not wrong data) | Low / Med | Strong video; screenshots in the write-up; `make` path tested on a clean machine; one-command sample on synthetic data; optional judge-only demo after a narrow exception to the `AGENTS.md` rule. |
| 9 | Scope creep / low hours / holidays | High / High | Thin slice first; freeze 3 Jan; cut list in section 7. |
| 10 | Non-specialist judges don't grasp the insight in 3 minutes | Med / High | Plain-language sentences, one hero, no jargon; test the video on someone who doesn't play VALORANT. |

*Also watch: leakage in Interpret (Gate 1 design), coordinate-transform bugs (day 2 plot check), and the 2026 project gallery for new overlaps (check weekly).*
