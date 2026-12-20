# Changelog

Newest first.

## 2026-12-21 (AI showcase filled in)

- Opt-out checked by the owner: Claude "Help improve our AI models" is off and PyCharm "Send detailed code-related data" is unchecked. Codex and opencode are not checked and not claimed.
- Junie's part in the 13 Dec deploy is now recorded: its session recorded the exception, exported the snapshot and rehearsed on R2, then stopped because R2 was not enabled (commit `e110573`, Junie trailer). Claude Code then swapped R2 for KV and deployed. The Junie trailer count is seven commits. The first Junie UI pass looking generic is added to the list of things the AI got wrong.
- `docs/AI_SHOWCASE.md` now has the owner's verdicts on Junie and PyCharm, in their words: model choice and the CLI helped, the first UI pass ignored the design system, PyCharm's test runner and debugger helped, no WebStorm, DataGrip or Air.
- New `docs/ai-showcase/junie-sessions.md`, generated from Junie's local session records: 12 PreRead sessions with their models (Claude Sonnet 5.5 5, Gemini 4 Neon 4, GPT 6.2 Sol 2, GPT 6.1 Terra 1) and approval setting. No prompts or transcripts.
- Two screenshots of the project open in PyCharm (the `pytest in tests` run and Junie's panel on Gemini 4 Neon), taken 21 Dec 2026, with the account email blurred, in `docs/ai-showcase/`.
- `docs/AI_WORKFLOW.md`: PyCharm and WebStorm rows corrected, a tip about writing agent rules in `AGENTS.md`, and the opt-out line now states that the setting was not checked tool by tool. The DEVPOST text no longer names specific bugs debugged in PyCharm, because that was not the owner's account.

## 2026-12-21 (Submission pass)

- README opens with the video, the public demo and the method links, and describes Scout opponent and Audit Cloud9. The Screens section uses six screenshots retaken from the current public synthetic demo (Brief, rounds, evidence, Audit, Before site hits, Patterns). The older four predated the map-first Brief and the Audit layout.
- `docs/DEVPOST.md` now holds the text that was submitted (story, tags, JetBrains answer, methodology, limits, testing instructions without credentials) and a checklist with the repository, video and judge-build checks marked done.
- `docs/VIDEO_SCRIPT.md` is the voice-over of the submitted 2:54 video, recorded on the judges' build. Statements about the public video now say it shows aggregate counts and no replay frames.
- JetBrains line corrected to six commits with a Junie trailer (the 13 Dec integration commit was missing from the README count). Test counts at submission: 137 Python, 228 web.

## 2026-12-20 (Audit matches the Brief)

- The Audit now has the same shape as the map-first Brief: the map on the left, a ranked list of setups on the right and one selected setup below it, instead of a stack of long finding cards. The list shows 3 setups, with "Show all" for the rest. The selected setup keeps the round to start with, the three questions with their bars, the chain note, the supporting rounds and the evidence. The Audit keeps its question as the heading and its cyan accent. The percentage beside each bar no longer wraps onto two lines.
- Updated the two Audit tests that looked for the old card markup. No data or API change, so the judges' snapshot was not re-uploaded; the public demo and `preread-judge-r2` were redeployed with the new web build.

## 2026-12-15 (Production demo parity)

- Restored tab hints for mouse and keyboard, removed the remaining Audit copy action and labelled direct synthetic Patterns links.
- Judges can combine teams, events and games in Patterns and open a matching scoreboard. The password gate still excludes replay data. Pattern searches and replay highlights now use separate URL fields.

## 2026-12-15 (Patterns in the judges' build)

- The judges' snapshot now carries Patterns: for each selected map and side, all teams or one selected team, as counts per ability against the other teams. Event and game choices, the game list and example rounds are not in the snapshot, so the judges' Patterns page offers a single team selector and no replay links. The Worker answers any other combination with `not_in_snapshot`.

## 2026-12-15 (Brief redesign restored)

- Before site hits is a tab on the tab bar again, in the public demo and the judges' build. The preview merge had moved it under Guide. 
- The merge of `preview/focus-plan` had replaced the map-first Brief from `a87142c` with the preview's text-heavy one. Restored the map-first Brief: numbered pins with an aim arrow, a short list of repeated setups, two comparison bars, one Watch a round button, and the setup rounds and evidence collapsed.
- The Brief no longer has the scouting note or the copy button. The Audit keeps its note for now.
- Rounds from a planted-chain list open at the right time in the replay without highlighting a cast, as the preview had it.
- Rewrote the Brief tests and the demo check for the restored layout.
- Redeployed the public demo to Pages from `main`. Re-exported the judges' aggregate snapshot (id `33e9021e9a909bc8`, 2,883 entries), uploaded it to the private KV namespace and redeployed `preread-judge-r2`. The live smoke test passed.

## 2026-12-15 (synthetic Patterns, judge redeploy)

- The public synthetic build now has the Patterns tab, computed in the browser from the 66 invented rounds (`web/src/demoPatterns.ts`). It makes no match-service request and is labelled synthetic. The judges' build still omits it.
- Re-exported the judges' aggregate snapshot (new id `34787fa3223775d0`, 2,883 entries), uploaded it to the private KV namespace and redeployed `preread-judge-r2`. The live smoke test passed.
- Deleted the merged `preview/focus-plan` branch.

## 2026-12-15 (merge of preview/focus-plan)

- Merged the synthetic focus preview into main. Where the two lines changed the Brief, the preview's finding list, round sets and scouting note won. Patterns, filters, navigation and the aim arrow from main stay.

## 2026-12-15 (Patterns filters and navigation)

- Grouped all Patterns controls above the tabs. Search and select multiple teams, tournament events and games. Choices persist through reloads and replay review.
- Removed redundant green dots beside the game count. Added short hover and keyboard hints to the page tabs.

## 2026-12-15 (placement game counts)

- All placements spells out game counts. Hover over the green dots to see why the display stops at three.

## 2026-12-15 (desktop navigation and Patterns)

- Added Patterns to local scouting with optional team and tournament event filters, counts, comparison bars and replay examples. Added a real-only local build setting that keeps replays available without demo fallback.
- Removed the Explore label. Guide opens each page directly. Before site hits remains on the tab bar. The desktop layout uses the available width and tooltip placement follows the viewport.
- Changed the Brief action to Watch a round. Removed the preview note and copy action from the planned workflow. Clarified setup timing, percentage points, uncertainty, split labels and replay markers.

## 2026-12-15 (visual Brief)

- Select a numbered setup on the map or in the list to compare round frequency and open a matching round. More rounds and evidence expand on demand. The judge build opens match stats.
- Added a directional aim arrow, keyboard navigation between map pins and regression tests for comparison selection, missing rounds and empty results.

## 2026-12-14 (preview round consistency)

- Derive setup and chain references, scores, plants and replay events from 66 synthetic rounds. Check both cited and uncited rounds against replay events.
- Put a replay next to each finding, distinguish the two validation rules and clarify the scope of opponent filters.
- Preserve the cast marker on reopened setup links, omit ambiguous chain highlights and move keyboard focus to the destination view.

## 2026-12-14 (preview evidence and navigation)

- Show the later check's benchmark separately from the full-history comparison and keep the new details out of the judge export.
- Give each setup and plant chain its own round list, a direct route to a supporting round and a review question.
- Reject invalid synthetic replay links, restore Guide focus on close and support keyboard navigation between views.
- Test independent round lists, Guide focus and replay recovery at five screen widths. Separate the synthetic submission walkthrough from historical Lotus results.

## 2026-12-14 (synthetic preview branch)

- Added a direct Mirror example, frequency comparisons, a selectable scouting note fallback, supporting rounds and a Guide entry for the research view. Judge round links lead to match statistics.
- Checked later games against an earlier setup definition, excluded games with unknown ability coverage from scouting denominators and separated full-history and earlier candidate totals. New diagnostics stay local.
- Added synthetic browser checks and refreshed the README images, demo script, methodology and deployment instructions. Historical results have not been recalculated.

## 2026-12-14 (focus plan approved)

- Rewrote the submission plan around a Cloud9 example understandable without VALORANT knowledge. Added evidence checks, a copyable note, separate comprehension and analyst tests, and release criteria. Deferred the exclusion ledger and routine site verdicts. Documentation only.

## 2026-12-14 (focus plan proposed)
- Added `docs/FOCUS_PLAN.md`, a proposal waiting for the owner's go: keep PreRead on one question, run one analyst session, trim the main flow to Brief, rounds, Audit and Mirror so the judges' build needs no replay, show both verdicts on every Brief habit, count the games left out and why, and lead the pitch with the Mirror. Pistol and economy splits are deferred.
- It records what the two public League of Legends repos `Iznardo/grid-minion` and `Iznardo/gridExtractor` do, what is worth borrowing, and a second opinion from Codex (GPT-6.3 Astra) with our response to each point. No code changed.

## 2026-12-13 (judges' build deployed on Workers KV, R2 dropped)
- Owner instruction: use Workers KV and deploy. Recorded the superseding narrow exception in `AGENTS.md` and `designs.decisions.md` before any upload: one private KV namespace instead of an R2 bucket, aggregates only, free plan only.
- Replaced R2 range reads with KV chunks: `kv-layout.js` and `kv-pack.mjs` cut the pack into 256 KiB chunks under immutable keys with a per-chunk SHA-256 manifest and a single `active` pointer written last. The Worker verifies the manifest, index and every chunk it reads and answers 503 on anything missing or wrong. Replaced `mock-r2.mjs` with `mock-kv.mjs`; added staging, chunk-spanning, integrity and activation tests (28 Worker tests plus 32 Python tests pass).
- `upload.sh` stages, writes, reads every key back and compares bytes, then activates. `deploy.sh` ships the password with the deploy (`--secrets-file`) and keeps the namespace id out of the repo. `teardown.sh` deletes the Worker and the namespace.
- Rehearsed: the synthetic league through the full `rehearse.sh` (with `tsc`), and the real snapshot on local KV (2883 requests).
- Deployed: https://preread-judge-r2.<account-subdomain>.workers.dev, snapshot `297114c3cc229c43` (2883 entries, 39 chunks, 42 writes). Live checks: 401 for page, assets and API without or with a wrong password; with it, every exported request, the judge loaders, Cloud9 GC Lotus attack 42 of 76, a scoreboard, replay 404. Public synthetic demo untouched.
- Docs updated: `docs/DEPLOYMENT.md`, `README.md`, `docs/DEVPOST.md` (Case 1 now applies), `docs/PLAN.md`, `docs/AI_WORKFLOW.md`.

## 2026-12-13 (judges' snapshot: exception recorded, real export rehearsed locally, deploy blocked on R2)
- Recorded the narrow owner exception in `AGENTS.md` and `designs.decisions.md`: the curated aggregate snapshot may go to one private R2 bucket behind the password-gated Worker, with teardown after judging.
- Exported the real snapshot locally (2883 entries, 10.17 MB, 18 teams including Cloud9 and Cloud9 GC, 13 maps, 156 games) and verified it. Cloud9 GC Lotus attack reads 42 of 76 rounds, 18 placements. Built the judge web app (type-checked) and passed the Worker and snapshot tests.
- Rehearsed the real snapshot on Wrangler's local R2 and Worker with a throwaway password: the gate, 2883 requests, replay 404 and the judge loaders passed.
- Not deployed: R2 is not enabled on the owner's Cloudflare account (error 10042). Nothing was uploaded and no bucket or Worker was created. `docs/DEPLOYMENT.md` section 5 has the status; the owner steps are in the Notes.

## 2026-12-13 (Brief, Audit, fair baselines, sequences, Option B, documents reconciled)
- Added the Brief (up to three habits per team, map and side) and the Mirror Audit ("Do you repeat it?" and "Is it followed by one site?" as separate verdicts), with an evidence panel and a short round review (`web/src/brief.ts`, `BriefTab`, `AuditTab`, `FindingEvidence`, `RoundReview`, `BriefMap`).
- `web/src/brief.ts` takes `distinctive`, `repeated` and `sequence.validated` from the backend as sent: true is held, false is not held, null or missing is not checked and never shown as held. The looser Audit repetition rule and the frontend chain thresholds are removed, so the Audit tiles now count the same flags as `docs/gates/lotus_case.md`.
- Backend: fair baselines (`baselines.py`), later-games validation (`validation.py`), sequence analysis (`sequences.py`), a synthetic league generator (`synthetic.py`), Gate 5 (`scripts/gates/gate5_sequences.py`, `docs/gates/gate5_sequences.md`) and the Lotus case (`docs/gates/lotus_case.md`).
- Option B (judges' snapshot): `scripts/export_aggregates.py`, `src/preread/service/snapshot.py` and the Worker in `deploy/option-b/`. The full `deploy/option-b/rehearse.sh` passes without a typecheck bypass, including 569 local synthetic requests. Nothing is hosted and nothing was uploaded.
- Tests independently verified: 99 Python and 75 web, all on synthetic fixtures. `scripts/check_no_data.sh` passes.
- README, `docs/METHODOLOGY.md`, `docs/PLAN.md` (new section 0.3), `docs/DEVPOST.md`, `docs/VIDEO_SCRIPT.md`, `docs/AI_SHOWCASE.md`, `docs/AI_WORKFLOW.md` and `designs.decisions.md` agree with `docs/gates/lotus_case.md`, `docs/gates/gate5_sequences.md` and the shipped screens.
- Corrected the Cloud9 GC Lotus headline from 66 of 76 rounds (87 percent) to 42 of 76 (55.3 percent), 18 placements, with baselines (2.1, 4.7 percent, 0 of 33) and the later check (10 of 20). The old figure is recorded as superseded.
- README and DEVPOST list the Brief, Mirror Audit, fair baselines and later-match check as built, not "in progress". Sequence analysis is built with no validated result: 11 sequences, 0 testable on later games. No sequence claim is made.
- Removed the stale screenshot embeds from the README. Methodology now describes the Brief and Audit verdicts as the backend's flags and has a section on the judges' snapshot.
- Option B (Worker, aggregate snapshot, `VITE_JUDGE=1` build) is described as built, rehearsed on a synthetic league and not deployed. The judges' build has no replay and no synthetic fallback; the public demo has a labelled synthetic replay.
- Rewrote the video script around the Lotus case and the Audit (about 320 words of voiceover, under three minutes) and matched its shots and wording to the actual screens: the evidence panel for baselines and the later games, and the Audit's two questions. The later-games range is no longer spoken because it is not on screen.
- Recorded the real Junie (Sonnet 5.5) work of 13 Dec in `docs/AI_WORKFLOW.md` and `docs/AI_SHOWCASE.md`: web integration, the Option B rehearsal and tests, documents and the final consistency pass. No screenshots were taken and nothing was hosted.

## 2026-12-13 (public demo live, submission pack)
- Public synthetic demo deployed to Cloudflare Pages (`preread`, https://preread-ilg.pages.dev).
- Worker now enforces judge Basic Auth and adds the Hugging Face token for a private Space.
- Added `docs/AI_SHOWCASE.md` and `docs/DEVPOST.md`; deployment status and owner steps in `docs/DEPLOYMENT.md`.
- Standardised on pnpm (CI, README, lockfile); README no longer claims WebStorm; `.gitignore` covers `.DS_Store` and `discord.txt`.

## 2026-12-12 (judges' demo hosting, local code only)
- Replay loader reads gzipped bundles (`export/replays/*.json.gz`); team and series lookups come from derived `team_meta.parquet` and `series_events.parquet` in the cache when present, so the host needs no raw meta CSVs.
- Added optional Basic Auth middleware (`JUDGE_PASS`), optional static web serving (`PREREAD_WEB_DIR`), `scripts/export_host_bundle.py`, a Dockerfile for a Hugging Face Docker Space, and a Cloudflare Worker proxy in `deploy/worker/`. Nothing is uploaded until the owner confirms the AGENTS.md exception.

## 2026-12-12 (JetBrains evidence)
- Committed `.junie/plans/replay-and-game-stats.md` and updated `docs/AI_WORKFLOW.md` to claim only what the committed `.idea` and `.junie` files show.

## 2026-12-12 (Gate 4 closed)
- Gate 4 (VOD) closed as dropped by owner decision. Updated `docs/PLAN.md`, `docs/gates/SUMMARY.md`, `docs/gates/gate4_vod.md`, `docs/METHODOLOGY.md` and `designs.decisions.md`. Focus moves to deployment.

## 2026-12-11 (Replay & Stats: 2D tactical replay and match explorer)
- Added per-game player box-score extraction (`player_games.parquet`) in `src/preread/ingest/series.py` and `scripts/extract.py`, plus `src/preread/service/stats.py` and FastAPI routes `GET /api/games` and `GET /api/games/{game_id}` (with graceful fallback when `player_games.parquet` is absent).
- Added on-demand streaming 2D round replay extractor (`src/preread/ingest/replay.py`), LRU/disk/export cache loader (`src/preread/service/replay.py`), FastAPI route `GET /api/replay/{series_id}/{game_id}/{round_no}`, and static bundle exporter CLI `scripts/export_replays.py` (strictly inside `PREREAD_CACHE`).
- Added frontend replay interpolation engine (`web/src/replay.ts`), labelled synthetic Lotus match and 10-player replay fixtures (`web/src/demoReplay.ts`), `ReplayLayers.tsx`, `ReplayPlayer.tsx`, `GameStatsPanel.tsx`, and the fourth top-level tab "Replay & Stats" (`ReplayTab.tsx`, synced via URL query parameters `tab`, `series`, `game`, `round`, `t`).
- Converted static round chips in `PlacementInspector` (`web/src/App.tsx`) into clickable buttons and replaced the disabled VOD button with a working "Watch in 2D replay" CTA (2-second lead-in before the scouted cast, highlighting the cast on map and scrubber, while keeping Gate 4 VOD sync noted).
- Added synthetic unit tests in `tests/test_stats.py`, `tests/test_replay.py`, `tests/test_series.py`, and `web/src/replay.test.ts`.

## 2026-12-11 (deployment guide)
- Added `docs/DEPLOYMENT.md` covering local clean-machine setup, public synthetic Cloudflare Pages deployment (`VITE_DEMO=1`), password-gated judge hosting options (precomputed static aggregate JSON in private R2 behind a Cloudflare Worker vs dynamic FastAPI + private R2 Parquet vs local Cloudflare Tunnel), commercial multi-team architecture, and data-licence teardown checks.
- Linked `docs/DEPLOYMENT.md` from `README.md`.

## 2026-12-11 (official VALORANT minimaps)
- Replaced the rebuilt player-position map outline with live official VALORANT minimaps loaded at runtime from `valorant-api.com/v1/maps` (`web/src/maps.ts`, cached in session storage, zero Riot images committed to git).
- Exposed raw game `(x, y)` coordinates on `/api/interpret` sites and evidence (`src/preread/interpret.py`) alongside `/api/scout` and `/api/radar`, and projected all markers, aim rays, and site landmarks using each map's official `valorant-api.com` coordinate transform.
- Matched clustered plant sites to official A/B/C site callouts with unique nearest-first pairing and surfaced nearest callout zone labels across Scout, Last 10 to 20 seconds, and Change Radar.
- Added `web/src/maps.test.ts` and updated `tests/test_interpret.py` and `web/src/api.test.ts`; refreshed aggregate screenshots in `docs/screens/`.

## 2026-12-11 (Discord licence answers)
- Recorded the organiser answers from `#hackathon-2026-general` in `docs/LICENCE_NOTES.md`: a password-protected judges' demo is allowed and encouraged, derived aggregates may be served but not committed, official minimaps and Riot API data are allowed, and GRID-only entries need no Riot registration.
- PLAN v0.2: Q3, Q4 and Q7 closed; added section 0.2; updated hosting, the submission checklist and risk 8. The no-upload exception and the Cloud9 team-identity check remain open.
- Decisions appended to `designs.decisions.md`. The hero uses the Viper wall (Toxic Screen), so the missing ultimate events in GRID do not affect it.

## 2026-12-11 (UI revamp)
- Complete UI revamp into a commercial tactical dark theme (obsidian/gunmetal surfaces, Rajdhani + Plus Jakarta Sans, crimson Scout mode and Cloud9 cyan Mirror mode, Riot non-endorsement footer).
- Enriched all views with live `valorant-api.com/v1/agents` agent portraits, role pills, ability icons, and sanitized hoverable ability descriptions (with offline role-color fallback and zero committed Riot art).
- Upgraded the tactical map (`MapView`): SVG perimeter-only blueprint outline, `S1/S2/S3` site landmarks across all tabs, directional aim rays and pitch readouts from backend 3D `aim` vectors, `Focus spot` zoom controls, z-order pin elevation, and a floating hover HUD synced with the list.
- Added guided visual comprehension without prose walls: dismissible visual quick-cue ribbon, interactive `Guide` modal with diagrams and badge reference, hover/focus tooltips on every data-limit badge and metric, Wilson confidence-interval whiskers on comparison bars, top scouting read summary cards, agent and status filter chips, URL filter persistence, auto-selection on Change Radar, and game-grouped rounds to watch.
- Added unit tests for agent catalog normalization/fallback (`web/src/agents.test.ts`) and aim projection/helpers (`web/src/aim.test.ts`), and refreshed aggregate screenshots in `docs/screens/`.

## 2026-12-11
- Added the web build and synthetic demo fallback tests to GitHub Actions.
- Recorded the Python dependency lockfile and JetBrains project configuration.

## 2026-12-10 (submission materials)
- Added `docs/METHODOLOGY.md`, `docs/AI_WORKFLOW.md` (JetBrains rows left as TODO for the owner, nothing claimed), `docs/VIDEO_SCRIPT.md`, and a rewritten README (clean-machine steps, demo mode, screens, licence, legal line).
- No-data demo mode: `npm run demo` (or the API being unreachable) shows labelled synthetic data on every tab and the mirror; `npm test` checks the fallback. The web CI job is in `docs/ci-web-job.yml.example` because the push token cannot update workflows yet (Note filed).
- Design audit: no em or en dashes in the repo (PLAN.md en dashes replaced), no left-accent cards, no `transition`, text contrast 6.3 to 16.7 against surfaces, control borders 4.4:1, visible focus ring on all controls, keyboard access added to the Interpret and Radar map markers.

## 2026-12-10 (mirror on Cloud9)
- Added `/api/mirror` and a "Mirror on Cloud9" mode: the same three views for Cloud9 GC and Cloud9 (VCT 2025), framed as what opponents can read about the team, with a "1 Hz positions (VCT 2025)" badge when most of the team's casts come from the 1 Hz feed (Cloud9 VCT: 76 percent, Cloud9 GC: 0.1 percent).
- The low-rate flag on a placement now follows the share of its casts from the 1 Hz feed (at least half), not "any cast". Cloud9 GC placements were wrongly flagged before.
- README: run-locally section.

## 2026-12-10 (change radar)
- Added `preread.radar`, `/api/windows` and `/api/radar`: new, dropped, more and less often used rehearsed placements between a reference and a current window (events from `val/series.csv`, e.g. Kickoff 2026 against Split 1 2026). Presence and absence with round counts and Wilson intervals for both windows, and a "window too thin" flag under 40 rounds or 3 games. Windows with no rounds return no rows instead of marking everything new.
- UI tab "Change Radar" with window pickers, sectioned list, filled circles for new and rings for dropped.
- Map outline fix: kill and damage positions contain far-off sentinel points (about 0.3 percent) that shrank Haven to a blob. Positions well outside the bulk are now dropped before the grid is built.

## 2026-12-10 (interpret panel)
- Added `preread.interpret` and `/api/interpret?map=&team=`: per map, which (ability, zone, caster side) casts appeared 10 to 20 s before the attack reached a site, shown only where the share differs between attacked-site and other rounds (non-overlapping Wilson intervals). Includes the held-out gain over the map rate and the team rate (grouped 5-fold, bootstrap interval over games) and the team's own rate next to the league's. Lotus: gain 0.130 (0.118 to 0.142) over the map rate; Haven: 0.037 (0.030 to 0.043). A shuffled-label check gives a negative gain, as it should.
- UI tab "Last 10 to 20 seconds": site picker, numbered markers on the map, team vs league bars, "No reliable tell on this map" when the check fails, and a "Past rounds, not a live warning" badge.

## 2026-12-10 (real-data view)
- Verified the UI against the real cache (GC NA 2026 teams on Lotus and Haven, Cloud9 GC included). `/api/scout` answers in 0.1 to 0.5 s and results are now cached per team, map and side.
- Map outline is rebuilt from every cast, kill and damage position on the map (`preread.service.geometry`), with one projection per map so pins from different teams land in the same place. Orientation follows the game's minimap convention.
- Added `/api/leagues`, `/api/mapshape`, league and season filters on `/api/teams`, teams sorted by games, readable ability and agent names, a canonical agent per ability (0.03 percent of casts carried the wrong agent) and a `distinctive` flag (team interval above league rate).
- UI: league and season pickers, outline from real positions, "hide spots most teams use" toggle, copy fixed to "used in X of Y rounds". Screenshot with aggregate data only in `docs/screens/`.

## 2026-12-10
- Added local API (`preread.service`): `/api/maps`, `/api/teams`, `/api/scout` over the extracted cache. `scout` returns rehearsed placements with team rate, league baseline (other teams, same map and side, same spot and aim), Wilson interval and round references. UI now loads real data when the API is running and falls back to the labelled synthetic demo. CI installs the analysis and serve extras.
- Ran the four feasibility gates locally. Added `preread.ingest.series` (round, cast, damage, kill extraction), `scripts/extract.py`, gate scripts in `scripts/gates/`, and aggregate results in `docs/gates/`. Gate 4 (VOD) is open and needs the owner.

## 2026-12-10
- Added `web/` UI shell (Vite, React, TypeScript): filters, map with numbered placements, placement list, evidence panel with counts, league comparison, badges and rounds to watch. Synthetic demo data only. Vitest tests.
- PLAN.md updated with gate results: Detect headline, Landing for 6 abilities, Interpret as evidence panel.

## 2026-12-09
- Added `preread.evidence`: Wilson intervals, reliability levels by games, league comparison, round references and a plain-language description. Synthetic tests.
- Added `preread.model` (Cast, Placement) and `preread.detect.placements`: rehearsed-placement clustering (stationary, tight position and aim, repeated across games) with synthetic tests.
- Added project scaffold: AGENTS.md, designs.decisions.md, LICENSE (MIT), .gitignore, README, docs/PLAN.md.
- Added CI workflow (data guard, ruff, pytest).
- Added `preread.config` (data and cache paths), `preread.ingest.stream` (streaming reader for GRID series files) and synthetic-fixture tests.
- Added `scripts/check_no_data.sh` guard against committing licensed data.
