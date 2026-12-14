# PreRead focus plan (proposal, 14 Dec 2026)

**Status: proposal, waiting for the owner's go.** Nothing in this file is built yet. When the owner approves it, `docs/PLAN.md` gets a section 0.4 that points here, each decision goes into `designs.decisions.md`, and the Notes listed in section 8 are filed.

Where this file and `docs/PLAN.md` disagree, `docs/PLAN.md` wins until this plan is approved.

## 1. The plan in six lines

1. Keep PreRead on one question: **which of a team's habits are really theirs, not the league's, and did they hold in later games?**
2. Get one analyst to try it (owner action). This is the biggest single gain for the Impact score.
3. Trim the main flow so a judge can follow it on the hosted judges' build, which has no replay: **Brief, then the rounds behind each number, then Audit, then Mirror.**
4. Show both verdicts on every habit: "Repeats?" and "Gives away the site?". Repetition stays the headline.
5. Show what every number is based on: games used, games left out and why, and the size of each comparison group.
6. Lead the pitch with the Mirror: **"Which habits would an opponent spot in our play, and which still hold up?"**, then retake the screenshots and update the documents.

No new analysis features before the deadline. Pistol and economy splits wait until there are enough games.

## 2. Why: what we looked at

### 2.1 The two League of Legends repos

Both are public, MIT-licensed and by the same author.

**[grid-minion](https://github.com/Iznardo/grid-minion)** is a Python library on PyPI (version 0.5.0, started July 2024).
- GRID GraphQL and REST clients that handle rate limits (HTTP 429 and GRID's `ENHANCE_YOUR_CALM`), retries with backoff, and a typed error hierarchy.
- An observer pattern: a processor feeds events one by one to small classes (teams, draft, post-game stats, objectives, wards, builds, mid-game stats, solo kills, combat, mobility). Each observer can declare which event types it needs, so the rest are skipped without parsing. If one observer throws, the others keep going.
- Several sources merged in a fixed order, and each result records where it came from, for example `winner_source` is `summary`, `tencent_details`, `game_end` or `gold_heuristic`.
- **Captures and packages.** A ~100 MB feed per game is streamed once into a ~100 KB capture (positions once a second plus a normalised event log `{t, kind, pid, side, x, y, detail}`), saved to disk. "Packages" are pure functions over a capture with versioned output (`grid-minion/package/<name>/v1`): level 1 positions, jungle pathing, recall openings, support openings and roams, and proximity. A new package can run over every old game without downloading anything again.
- Ganks and invades are returned as **candidates, not verdicts**: each carries the data that justifies it, and the thresholds are parameters.
- A golden contract test (`tests/golden/gridextractor_contract.json`) pins the output shape the app depends on.

**[gridExtractor](https://github.com/Iznardo/gridExtractor)** is the app built on the library.
- Postgres, FastAPI (read-only, SQL only) and React, self-hosted per team with Docker Compose.
- Three sources in one `games` table with a `game_type` column: official matches, scrims, and ranked solo queue through the Riot API.
- Ingest that only adds new games and can be re-run safely. Games skipped on purpose go into a `discarded_games` table with the reason and are retried later. Reprocessing a series is atomic.
- Roster facts (team, role, starter) are updated only from official matches, in date order; the role a player played is stored per game.
- Screens: Drafts, Games, Scouting dashboard, Scrims dashboard, a matchup explorer, and position tabs (Level 1, Jungle, Support, Proximity, Vision).
- **Patterns** (`src/positions/patterns.py`): each game is described as short facts; a fact that holds in at least 60% of games and at least 3 games, overall or per side, becomes a pattern such as "On red side: starts Red buff (7/9)", and keeps the IDs of the games behind it. There is **no league baseline**, so it cannot tell a team's habit from what everyone does.
- `docs/BACKLOG.md` removes views that did not answer a coach's question ("one line per roam is unreadable") and sketches better ones (flow maps, a "where is he at minute X" slider).

### 2.2 How they differ from PreRead

| | grid-minion and gridExtractor | PreRead |
|---|---|---|
| Game | League of Legends: one map, draft-heavy, game-long macro | VALORANT: many maps, rounds, attack and defence, utility |
| Data | Live GRID API key, including scrims; Riot API for ranked | The frozen hackathon dump; the licence ends at judging |
| Method | Broad descriptive counts with thresholds | One question, answered against three league baselines and a later-games check |
| Shape | A working tool a team uses daily | A sharp, honest answer to one scouting question |

The biggest difference is not LoL against VALORANT. It is **live API access with scrims against a frozen dump**, and **breadth against rigour**. Our Gate 3 found that about half of the clusters could be default spots, so the league comparison is a real edge, and the pitch should say so plainly: *other tools count what a team does; PreRead tells you which of it is really theirs, and whether it held up.*

We cannot tell from the repos whether the author entered the hackathon. Either way the work is LoL, so it is not in our category. C9 Scout remains our real overlap (`docs/PLAN.md` section 10, risk 1).

### 2.3 Second opinion (Codex, GPT-6.3 Astra, low effort, 14 Dec 2026)

The reviewer saw a summary of PreRead, both repos and an earlier draft of this plan. It read the repo docs but no GRID data or cache.

| Its point | Our response |
|---|---|
| The narrow question and the league baselines are the differentiator | Agreed |
| Pistol rounds are a poor first expansion: Cloud9 GC has 7 games on Lotus, so at most 7 attacking pistols | **Accepted.** Pistol splits are deferred (section 6) |
| The judges' build has no replay, so a path that ends in the replay is impossible there | **Accepted.** The main path ends in the Audit and Mirror, not the replay |
| Keep validated Landing information in context instead of hiding it all | **Accepted.** Landing stays as an inline badge for the 6 abilities that passed Gate 2 (it already is) |
| Validate impact with an analyst | **Accepted.** It is step 1 |
| Show eligible games, exclusions and comparison groups | **Accepted.** It is step 4 |
| Lead with the Mirror: "Which habits would an opponent spot in our play?" | **Accepted** for the pitch and video. The product stays an opponent scouting tool |
| Make the site question ("A, B or a fake?") central | **Partly.** Our data mostly cannot answer it (Gate 1 weak at fixed round times, Gate 5 validated 0 sequences). Both verdicts appear on every habit, but repetition stays the headline |
| Commercialising needs data rights, scrim isolation and proof of time saved, not only API access | **Accepted** into section 7 |

## 3. Where PreRead stands today (checked in the repo, 14 Dec 2026)

| Piece | State | Where |
|---|---|---|
| Brief (up to 3 habits per team, map and side) | Built | `web/src/components/BriefTab.tsx`, `web/src/brief.ts` |
| Mirror Audit with two verdicts ("Do you repeat it?", "Is it followed by one site?") | Built | `web/src/components/AuditTab.tsx` |
| Evidence panel with three baselines and their round counts | Built | `web/src/components/FindingEvidence.tsx` (all other teams, teams with the agent, same-competition peers) |
| Later-games check | Built | `src/preread/validation.py`, shown in the evidence panel |
| Site verdict in the **Brief** | Only shown when a chain exists (`ChainSummary`); otherwise nothing is said | `BriefTab.tsx` around line 173 |
| "Before site hits" (last 10 to 20 seconds) | A tab under Explore, and linked twice from the Brief | `App.tsx` line 42, `BriefTab.tsx` lines 79 and 127, `InterpretTab.tsx` |
| Sequences | No screen of their own; only the chain summary and the Audit's second column. 0 validated | `src/preread/sequences.py` |
| Landing | Inline badge in All placements, 6 abilities | `App.tsx` around lines 931 and 1000 |
| Split changes (Change Radar) | Explore tab | `RadarTab.tsx` |
| Replay and stats | Explore tab; the judges' build has scoreboards but no replay frames | `ReplayTab.tsx`, `RoundReview.tsx` |
| Games left out of the analysis | Dropped at ingest (invalid sessions, rolled-back games, missing supplement), **not counted or shown anywhere** | `src/preread/ingest/series.py` |
| Judges' build | Live behind the password Worker, Workers KV snapshot, no replay | `deploy/option-b/` |
| Video script | Already built on Cloud9 GC Lotus and the Mirror Audit ("Know their habits. Find your own tells.") | `docs/VIDEO_SCRIPT.md` |
| Screenshots | Stale: the four files predate the Brief and show the superseded 66 of 76 | `docs/screens/` |
| Analyst evaluation | None | `docs/PLAN.md` section 0.3 |

## 4. Principles for everything below

- **One question.** Anything that does not help answer "is this habit theirs, and did it hold?" leaves the main flow.
- **The web app has no thresholds of its own.** Verdicts come from the backend's flags as sent: true is held, false is not held, null is "not checked" and is never shown as held (`designs.decisions.md`, 13 Dec).
- **Never invent numbers.** The judges' build shows an error instead of made-up data; the public demo is synthetic and labelled.
- **No claim about where a team will hit.** Repetition is evidence, not a prediction.
- **Aggregates only** leave the owner's machine, under the narrow exception in `AGENTS.md`.
- **No new analysis features before the deadline.** New ideas go to section 7.

## 5. Steps

The order matters: step 1 depends on someone else's time, so it starts first; steps 2 to 4 change the product; step 5 records it.

### Step 1: one analyst session (owner action)

**Why.** Impact is a fifth of the score, and our own docs say no coach or analyst has seen the tool. One real reaction is worth more than any feature.

**How.**
- Find one VALORANT analyst or coach (Game Changers or VCT staff if possible; a semi-pro coach is fine).
- Use only the **public synthetic demo** and the aggregates already committed in `docs/gates/lotus_case.md`. Do not give them the judges' password, and do not show real data that is not already public. The licence covers demonstrating to judges, not to third parties.
- About 30 minutes, screen share is fine. Script:
  1. Tell them the one question PreRead answers. Nothing else.
  2. Let them use the Brief and Audit on the synthetic demo without help for 5 minutes. Note where they get stuck.
  3. Show the Lotus case numbers (42 of 76 rounds, 4.7% for teams with a Viper, 10 of 20 in later games).
  4. Ask: "Would this change a scouting note you write? What would you do with it?"
  5. Ask: "What is missing that you would need before using this for a real match?"
  6. Ask: "How long would finding this habit take you by hand?"
  7. Ask permission to quote one sentence, with or without their name.
- Write the result in `docs/ANALYST_FEEDBACK.md`: who (role only, unless they agree to be named), what they did, what they said, what we changed because of it.

**Done when.** The note exists with honest results, even if the feedback is negative. If no analyst is available, the docs keep saying "not evaluated by analysts".

**Guardrail.** Nothing in the video, Devpost or README says "validated by analysts" unless this happened, and it quotes only what was said.

### Step 2: trim the main flow and make the judges' path complete

**Why.** The judges' build cannot open a replay, and the "Before site hits" result is weak (Gate 1 passes only 10 to 20 seconds before the execute). Both currently sit on the path a judge is likely to click.

**Changes.**
- **Brief** (`BriefTab.tsx` lines 79 and 127): remove the two links to "the last 10 to 20 seconds before site hits".
- **Explore tabs** (`App.tsx` lines 40 to 45): remove "Before site hits" from the tab bar. Keep `InterpretTab` reachable from the Guide (`VisualGuide.tsx`) under a "Research results" heading, with the Gate 1 result stated plainly. Old `?tab=window` links keep working.
- **Replay and stats in the judges' build:** rename the tab "Match stats" and show no replay control at all, instead of a disabled one. Round lists in `RoundReview.tsx` show the rows (game, round, time, ability) without an "open replay" button. The public synthetic demo keeps the replay.
- **Landing:** no change. It stays an inline badge for the 6 abilities that passed Gate 2.
- **Sequences:** no change to the backend. They already have no screen of their own; the Audit's second column and step 3 cover them.
- **Change Radar** stays under Explore. It answers an analyst question ("what is new since last split?") with counts only.

**The judges' path, end to end:**
1. Pick team, map and side; the Brief opens with up to three habits.
2. Open a habit: the evidence panel shows the team's count, the three baselines with their round counts, and the later-games line.
3. Open the rounds behind it: a list, no replay needed.
4. Switch to Mirror: the Audit shows Cloud9's own setups with both verdicts.
5. Explore if wanted: All placements, Split changes, Match stats.

**Done when.**
- Every control on that path works in the judges' build, with no dead ends or 404s, at 1280x800 and 1440x900 (the judges' laptop sizes), and nothing overflows at 390x844.
- `deploy/option-b/smoke.mjs` checks every request the main path makes.
- Web tests cover: no "Before site hits" tab, no replay control when `isJudge()` is true, `?tab=window` still resolves.

### Step 3: both verdicts on every habit, in the Brief too

**Why.** The Audit already asks "Do you repeat it?" and "Is it followed by one site?" separately, but the Brief only mentions the site when a chain exists. Saying nothing reads as if the site question was never asked. An honest "no tell" is useful to a coach: it means "do not read this setup as a sign of where they go".

**Changes.**
- Move the site-verdict wording into one shared function in `web/src/brief.ts`, used by both `BriefTab.tsx` and `AuditTab.tsx`, so there is one definition and one wording.
- Every Brief finding shows two short lines:
  - **Repeats?** from `repeated` (held, not held, not checked).
  - **Gives away the site?** from `sequence.validated`: true shows the existing chain summary; false shows "No chain of casts including this setup was followed by one site often enough"; null shows "Not checked"; on defence, "Only applies to attacks".
- Repetition stays the visual headline; the site line is secondary text.

**Done when.**
- `brief.test.ts` covers the four states (true, false, null, defence) for both views.
- The Brief and the Audit show the same wording for the same setup.

### Step 4: show what every number is based on

**Why.** Analysts need to know which matches were used and which were left out, and why. gridExtractor's discarded-games table does exactly this, and it fits our honesty story. The comparison group sizes are already shown (`FindingEvidence.tsx`); games left out are not.

**Changes.**
- **Ingest** (`src/preread/ingest/series.py`): record every series or game we skip, with its reason, in a local cache table (`exclusions.parquet` under `PREREAD_CACHE`). Reasons as in `docs/PLAN.md` section 3: session invalid, game rolled back, series with no games, supplement missing or map dropped. Games from the 1 Hz feed are not left out, only counted. This table holds IDs and **never leaves the machine**.
- **API** (`src/preread/service/scout.py`): add a `coverage` block to the existing scout response, counts only: games and rounds used, games left out by reason, games from the 1 Hz feed. No IDs.
- **UI:** one line under the Brief and Audit headers, for example "Based on 7 games, 76 attack rounds. 0 games left out.", with an info tip listing the reasons and counts.
- **Judges' snapshot:** re-export with `scripts/export_aggregates.py`, verify, re-upload with `deploy/option-b/upload.sh` (about 40 KV writes of the free plan's 1,000 a day), then run the live checks again (401 without the password, every exported request with it, Cloud9 GC Lotus 42 of 76).

**Licence check before the upload.** The new field is counts and reason names only, inside the existing scout response, so it stays within the approved snapshot format. Record this in `designs.decisions.md` before re-exporting. If there is any doubt, file a `DECISION:` note and ship the UI with the coverage line hidden in the judges' build until the owner answers.

**Done when.**
- Python tests on synthetic fixtures with one invalid session and one rolled-back game produce the right counts.
- A snapshot test proves the `coverage` block contains no IDs.
- The live judges' build shows the coverage line for Cloud9 GC Lotus.

### Step 5: pitch, video, screenshots and documents

**Why.** The Lotus hero is Cloud9's own Viper wall, so the Mirror question gives Cloud9 judges a direct reason to care. Most of the video already does this; the documents and screenshots lag behind.

**Changes.**
- **Pitch line** in README, `docs/DEVPOST.md` short description and the video opening: "Which habits would an opponent spot in our play, and which still hold up?" Then the opponent view: "The same check works on any opponent." Keep the existing story line "Know their habits. Find your own tells."
- **Video** (`docs/VIDEO_SCRIPT.md`): keep the structure and every number from `lotus_case.md`. Changes: the opening line above; a beat for the coverage line from step 4; if step 1 happened and they agreed, one quoted sentence from the analyst. Stay under 3:00.
- **Screenshots:** retake all four in `docs/screens/` from the current build at 1280x800, aggregates only, round lists collapsed on real data. Check desktop and 390x844 for overflow. Re-embed them in the README.
- **`docs/METHODOLOGY.md`:** move Interpret (section 5) and sequences (section 3a) under one "Research results" heading with their gate numbers; add a short section on coverage and exclusions.
- **`docs/PLAN.md`:** new section 0.4 pointing here and listing what changed.
- **`designs.decisions.md`:** one entry per decision in section 8.
- **`changelog.md`:** one entry per shipped step.
- **`docs/AI_WORKFLOW.md`:** record the Codex second opinion as it happened.

**Done when.** Every document quotes the same figures as `docs/gates/lotus_case.md`, no superseded figure appears outside "superseded" notes, and the screenshots match the shipped screens.

## 6. Not doing before the deadline, and why

| Idea | Why not now |
|---|---|
| Pistol-round split of the Brief | Cloud9 GC has 7 games on Lotus, so at most 7 attacking pistols; the later-games check would have about 2 rounds. It would weaken the statistics that make PreRead credible |
| Eco, force and full-buy splits | Same sample problem, and loadout values in the feed are not checked |
| Defensive setup at freeze end, or "where is player X at 0:30" | GRID VALORANT positions update about 40 to 60 times a round (`designs.decisions.md`, 11 Dec); a time slider would be coarse. Revisit with denser data |
| Agent comps, drafts, matchups, builds | Commodity stats that public sites and C9 Scout already cover |
| Riot API ranked data | Needs a Riot production key and pro accounts; a GRID-only entry needs no Riot key |
| Postgres, Docker, cron ingest | The hackathon data is a fixed dump; DuckDB and Parquet in the cache are enough |
| A headline about which site a team hits | Gate 1 is weak at fixed round times and Gate 5 validated 0 sequences |
| Any new tab | The point of this plan is fewer places to click |

## 7. After the hackathon: the commercial path

Ordered by what blocks the most.

1. **Data access and rights.** A commercial agreement with GRID for live VALORANT data, including each customer team's scrims. Without it there is no product. The judges' snapshot, KV namespace, Worker and password are torn down when winners are announced or the licence ends (`deploy/option-b/teardown.sh`).
2. **Proof of value.** Two or three analysts using it on real preparation, measuring time saved per opponent and whether findings change their notes.
3. **Architecture, borrowed from grid-minion and gridExtractor:**
   - a core library (`preread-core`) separate from the app: streaming GRID client with rate-limit handling, extractors, versioned outputs (`preread/package/<name>/vN`), and contract tests between core and app;
   - a `source` column on every game (`OFFICIAL`, `SCRIM`) and source filters in the UI;
   - ingest that only adds new games and can be re-run safely, a table of games left out with reasons and retries, and atomic reprocessing;
   - per-row provenance fields (where each value came from).
4. **Multi-team safety.** Each team's scrims are visible only to that team and never feed another team's league baselines. Accounts, roles and audit logs.
5. **Features once the data supports them:** pistol and economy splits; defensive setups at freeze end; positions over time with a slider if position data is dense enough; a flow view for rotations (from gridExtractor's backlog ideas).

## 8. Notes to file when the plan is approved

In the Notes folder `projects/preread`, one note each:

- `DECISION: Trim the main flow to Brief, rounds, Audit, Mirror` (step 2), recommended: yes.
- `DECISION: Show both verdicts on every Brief habit` (step 3), recommended: yes.
- `DECISION: Add coverage counts to the judges' snapshot` (step 4), recommended: yes, counts only.
- `DECISION: Lead the pitch with the Mirror question` (step 5), recommended: yes.
- `DECISION: Defer pistol and economy splits until after the hackathon`, recommended: yes.
- `ACTION: Run one analyst session` (step 1), with the script above.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Removing "Before site hits" from the tab bar hides ML work from the Technical Implementation judges | It stays reachable from the Guide and in `METHODOLOGY.md` with the Gate 1 numbers; the video never used it |
| The coverage field is questioned as outside the approved snapshot format | Counts only, recorded in `designs.decisions.md` before upload; if in doubt, hide it in the judges' build and file a `DECISION:` note |
| No analyst is available | Docs keep saying "not evaluated by analysts"; nothing else changes |
| The analyst session leaks licensed data | Synthetic demo and already-public aggregates only; no judges' password |
| KV re-upload fails or half-propagates | `upload.sh` reads every key back before switching the `active` pointer; the Worker answers 503, never mixed data |
| Scope creep | Anything new goes to section 7 |

## 10. How each step ships

For every step, in this order:
1. `uv run pytest`, `uv run ruff check .`, and in `web/`: `pnpm test` and `pnpm build` (type-checks), plus `pnpm build:judge` when the judges' build changes.
2. `scripts/check_no_data.sh`.
3. Check the staged files with `git diff --cached --name-only` (never `git add -A`).
4. Update `changelog.md` (and `designs.decisions.md` where a decision is made).
5. Commit and push to `main`.
6. Deploy what changed: the public synthetic demo, and the judges' build if the web app or snapshot changed, then run the live checks.

If tests or the build fail, stop and report instead of shipping.

## Appendix: what to borrow, mapped to VALORANT

| From | Their feature | VALORANT version | When |
|---|---|---|---|
| gridExtractor | `discarded_games` with reasons | Games left out, counted by reason (step 4) | Now |
| grid-minion | Per-result source fields (`winner_source`) | Coverage counts now; per-row provenance later | Now and later |
| gridExtractor | `docs/BACKLOG.md` habit of removing views that do not answer a coach | Step 2 | Now |
| gridExtractor | Patterns: facts that hold in at least 60% and 3 games, with game IDs | Already our Brief, plus league baselines and the later-games check they lack | Already done |
| grid-minion | Candidates, not verdicts; thresholds as parameters | Already our approach (flags from the backend, "not checked" state) | Already done |
| grid-minion | Captures and versioned packages | Versioned outputs in a core library | After |
| gridExtractor | `game_type` source column and source filters | Official and scrim games | After |
| gridExtractor | Incremental, re-runnable ingest | Live GRID ingest | After |
| gridExtractor | Level 1 tab, moment slider, unusual games | Defensive setups at freeze end, unusual rounds | After, if position data allows |
| gridExtractor | Drafts, champion pools, builds, solo queue | Not carried over | Never |
