# Design and product decisions

Append new decisions at the top. Format: date, decision, reason.

## 2026-12-21 | Screens in the repo come from the public synthetic demo

The README screenshots are taken from the deployed public demo, so they carry invented matches and the "Illustrative map, Synthetic matches" label. The judges' build screenshots with real aggregates are used in the video and the Devpost gallery only. Reason: the public repository should be reproducible by anyone without the licensed data, and a repository image should never contradict the text next to it.

## 2026-12-15 | Patterns for judges as a fixed set of views

Judges get Patterns for every selected map and side, for all teams and for each selected team. It is the same ability counts the local page shows, with the other-team comparison, but no event or game choice, no game list and no example rounds. Free multi-select would need round-level data in the snapshot, which the data exception does not cover, and the examples would link to replays the judges' build does not have. The other-team comparison uses the whole league, as the scouting views already do. Only teams in the selection are offered.

## 2026-12-15 | Restore the map-first Brief after the preview merge

The owner chose the map-first Brief (map, a short setup list, two comparison bars, one replay button, evidence on request) over the longer finding cards and scouting note from `preview/focus-plan`. The merge had kept the preview's file, so the redesign had silently disappeared from main and from the public demo. The preview's synthetic data, replay evidence and Audit are unchanged. The Brief drops the scouting note and copy button; whether the Audit keeps them is left open.

## 2026-12-15 | One filter bar and explicit game counts

The exact game count already communicates the sample size. Remove the three-dot indicator because it can look like a confidence score. Put a short task description on each tab for hover and keyboard focus so a coach can find a page without opening Guide.

Keep all Patterns controls together. Combine the selected teams, events and games into one sample, counting each matching side round once. Team or event changes keep only games still in scope. The comparison ignores individual game selections so narrowing to a single game leaves a useful benchmark. Preserve filters on return from replay.

## 2026-12-15 | Placement sample size

Use “7 games” so readers can distinguish games from rounds and casts without learning shorthand. Explain that the dots count distinct games containing the setup and stop at three. The exact count stays visible.

## 2026-12-15 | Desktop navigation and map-wide comparisons

Explore looked clickable but only grouped tabs. Use direct tabs and a linked page guide, including Before site hits. Let the desktop layout use the full viewport and render help above clipping panels. A stable example from the selected setup is easier to revisit than a random round. The owner removed note generation from the review workflow.

Use Patterns for aggregate ability use, leaving the Brief scoped to one team. Keep team and event optional. Count a side round once per ability regardless of cast count or location. Include rounds without the agent so the result reflects team composition as well as use. A team compares with other teams in scope. An event across teams compares with all events on the map side. With no filters, show the league once. No new snapshot or public data access is authorised.

## 2026-12-15 | One setup at a time in the Brief

Players found the stacked reports difficult to scan. Pair the tactical map with a compact list and one selected setup. Use the same 0 to 100 percent scale for both bars and the strictest available comparison used for ranking. Keep counts visible and show the full evidence on request.

The arrow marks aim only. Leave plant destinations out of the map highlight because a repeated cast alone cannot establish a site read. Open a setup round directly and keep sequence examples separate so the first replay answers the question the player selected.

## 2026-12-13 (owner exception superseded: Workers KV instead of R2, recorded before any upload)
- **The narrow exception now covers ONE private Workers KV namespace, not an R2 bucket.** The owner explicitly said "Go ahead with Workers KV and deploy it." R2 cannot be enabled without a payment method; KV is on the free plan. Same scope as before and nothing more: only the curated aggregate snapshot from `scripts/export_aggregates.py` (the index plus the pack, bounded by `selection.toml`, at most 60 MB), split losslessly into fixed-size chunks, in namespace `preread-judge-aggregates`, served only by the password-gated Worker `preread-judge-r2`. No raw GRID data, frames, replays, Parquet, weights, caches, secrets or identifiers outside the approved snapshot format. Teardown deletes the namespace, the Worker and the password when winners are announced or the licence ends. The public synthetic demo is untouched.
- **Chunking design.** KV is a key-value store with no range reads, so the pack is cut into 256 KiB chunks stored under immutable, content-versioned keys (`<snapshot id>/c<n>`), plus an `index` entry and a `manifest` (chunk count, per-chunk SHA-256, pack SHA-256), and a single `active` pointer written LAST, only after every chunk was read back from KV and checked. The Worker reads `active`, then only the chunks an answer needs (one or two, edge-cached, kept per isolate), verifies each chunk hash and fails closed (503) on anything missing or wrong. Reason: KV is eventually consistent for up to a minute, so keys are never overwritten (a half-propagated update can only show the old complete snapshot or a clean 503, never a mix), and the free plan allows 1,000 writes a day, so about 40 chunk writes per upload instead of 2,883 per-entry writes.
- **Free plan only.** No paid change is made. If a free quota would be exceeded the upload stops instead of upgrading.

## 2026-12-13 (owner exception: judges' aggregate snapshot on private R2, superseded by KV above)
- **Narrow owner exception to the no-upload rule, recorded before any upload.** The owner explicitly authorised deploying Option B: the curated aggregate snapshot (one JSON pack plus `index.json`, bounded by `deploy/option-b/selection.toml`, at most 60 MB) goes into one private R2 bucket on the owner's Cloudflare account and is served only by the password-gated Worker `preread-judge-r2`. Not covered: raw GRID files, Parquet, frames, replays, weights, caches. The judge password is generated locally, kept in a mode 600 file outside the repo and cache, and set as a Worker secret; the Worker fails closed (503) without it and gates the web assets and `/api/*` alike. Teardown (`deploy/option-b/teardown.sh --remote`, then removing the local snapshot) happens when winners are announced or the licence ends. Reason: the organisers allow a password-protected judges' demo of derived aggregates; this is the smallest hosted form of it, and the Worker cannot be crashed or reach raw data.

## 2026-12-13 (submission documents reconciled with Gate 5, the Lotus case, the Brief, the Audit and Option B)
- **The Lotus headline is 42 of 76 rounds, and 66 of 76 is superseded.** The current endpoint gives 42 of 76 (55.3 percent, range 44.1 to 65.9 percent), 18 placements, with one match rule for the team and the baselines. Earlier documents quoted 66 of 76 (87 percent) and 17 placements. The cause was not investigated; the docs say so. Reason: the reproducible run in `docs/gates/lotus_case.md` is the only source for the number, and the weaker figure is the one that survives the fairer comparison.
- **No validated sequence claim anywhere.** Gate 5 found 11 sequences after correction across all teams and none had 3 later rounds, so 0 validated, 0 not confirmed, 11 not testable. Cloud9 GC on Lotus has none. The Audit says no chain of casts including the setup was followed by one site often enough, and the video makes no destination claim. Reason: claiming a tell the later games cannot test would be the exact mistake the product is built to avoid.
- **The headline is repetition evidence, not a Gate 5 result.** Cloud9 GC has 7 games on Lotus and Gate 5 needs 8, so the Gate 5 null control and persistence rates are not figures for this team. Reason: a pooled rate must not be quoted as evidence for one team.
- **The web app has no verdict rules of its own.** `web/src/brief.ts` takes `distinctive`, `repeated` and `sequence.validated` from the API as sent: true is held, false is not held, null or missing is not checked and never shown as held. The earlier looser Audit rule (later rate at least half the team's rate over at least 4 later rounds) and the frontend chain threshold (4 rounds, 60 percent) are removed. Reason: two definitions of "repeats" gave two different counts for the same setup, and a coach cannot tell which to trust. The Audit tiles now count the same flags as `lotus_case.md` (13 distinctive, 7 repeated).
- **Judges' build (Option B) is local and undeployed, and it has no replay and no synthetic fallback.** The Worker gates the site and serves a snapshot of aggregates from a private bucket; the web build with `VITE_JUDGE=1` shows an error for anything missing instead of invented data; `/api/replay/*` answers 404. Rehearsed on a synthetic league only. Replaces the private Hugging Face Space as the judges' plan (the Space code stays in the repo, not planned). Reason: the snapshot is smaller and cannot crash while judges use it, and a synthetic replay beside real numbers would blur the line between real and demo. Deploying with real aggregates still needs the owner's narrow exception to the no-upload rule; the owner is to decide (see the Notes item).
- **Public demo and judges' build stay distinct in every document.** Public demo: synthetic numbers and a synthetic replay, labelled. Judges' build: real aggregates only, no replay. Reason: an honest line between synthetic and real is part of the claim.
- **Stale screenshots are not embedded.** The four files in `docs/screens/` predate the Brief and show 66 of 76. README no longer embeds them and DEVPOST says not to attach them. They are retaken from the current build before reuse. Reason: a screenshot with a superseded number contradicts the text next to it.
- **Only real Junie use is recorded.** Five earlier trailer commits and the committed plan, plus the 13 Dec Junie sessions (Sonnet 5.5) on web integration (Brief, Audit, evidence panel, round review), Option B rehearsal and tests, documents, and the final submission consistency pass, all in the integration commit. Reason: AGENTS.md says to claim only what happened.
- **The video is built on the Lotus case and the Audit, about 330 words.** Beats: the habit, the baselines, the later-games check, the Audit's two questions ("Do you repeat it?" and "Is it followed by one site?"), a cut to the synthetic demo for the replay. The spoken words match the screen: the repetition verdict reads "Repeats, and held on later games" and the chain column says no chain of casts including the setup was followed by one site often enough. Reason: one story a non-specialist can follow in under three minutes, with every spoken number on screen and in `lotus_case.md`.

## 2026-12-11 (Replay & Stats: 2D minimap replay and match scoreboards)
- **On-demand zstd streaming plus local LRU/disk cache for 2D round replays.** Rather than pre-extracting multi-GB frame Parquet tables across all 857 series, `src/preread/ingest/replay.py` streams one requested series `.jsonl.zst` and its ability supplement on demand, caches parsed rounds in memory (LRU 16 games) and on disk (`PREREAD_CACHE/replays/`), and checks pre-exported static bundles (`PREREAD_CACHE/export/replays/`, built via `scripts/export_replays.py`) first for hosted demos. Reason: keeps `PREREAD_CACHE` small, gives sub-second local replay across every match, and supports zero-raw-feed hosted judge demos cleanly.
- **Compact `player_games.parquet` for Game Stats with graceful fallback.** Extended `src/preread/ingest/series.py` and `scripts/extract.py` to emit per-game 10-player box scores (K/D/A, damage dealt, headshots, first kills, ability casts, scores, team/player names) into `PREREAD_CACHE/player_games.parquet` so `/api/games` and `/api/games/{game_id}` never depend on raw `meta/*.csv` files at runtime, while falling back cleanly to the four existing Parquet tables if `player_games.parquet` is not yet regenerated. HS% uses `headshots / damage_events` to match authentic VALORANT headshot-hit percentages.
- **Shared `MapView` SVG layers driven by `requestAnimationFrame`.** Rendered interpolated 10-player markers, pulsing ability casts with 3D-to-2D aim rays, kill tracer lines, and spike states directly inside the shared `MapView` SVG component via `ReplayLayers.tsx` and `useReplayClock`, reusing official minimaps, site anchors, and zoom/focus controls with zero duplication.
- **Explicit event-keyframe interpolation honesty badge.** Because GRID updates player positions on round events (~40-60 keyframes/round) rather than a continuous 128-tick server clock, `ReplayPlayer` always labels playback with an `Event-keyframe interpolation` badge alongside existing `1 Hz positions (VCT 2025)` and `Synthetic demo data` badges.
- **Clickable round chips replace disabled VOD placeholder as primary action.** Every round chip under "Rounds to watch" in Rehearsed placements now jumps straight to Replay & Stats at `(series, game, round)` with a 2-second lead-in (preserving negative buy-phase timestamps) and highlights the scouted cast; broadcast VOD timestamp sync remains explicitly noted as gated (Gate 4 open).

## 2026-12-11 (official minimaps via valorant-api.com)
- **Official VALORANT minimaps and callouts replace rebuilt player-position outlines.** Following the 19 Nov organiser confirmation that official minimaps via `valorant-api.com` are allowed, the owner decided to use the live minimaps directly across Scout, Last 10 to 20 seconds, Change Radar, and Mirror without a rebuilt-outline fallback or toggle. Minimap PNGs, coordinate transforms (`xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd`), and callout names are fetched at runtime in the browser (`web/src/maps.ts`, cached in session storage, zero Riot images committed to git). Clustered plant sites are matched to official A/B/C Site callouts with unique nearest-first pairing, and cast markers show their nearest callout zone. Reason: official minimaps give coaches immediate room and choke-point context, and the Riot non-endorsement footer covers runtime asset display.

## 2026-12-11 (Discord licence answers)
- **A judge-only hosted demo is allowed; local-first remains the default.** The organisers confirmed that a password-protected demo is encouraged and covered by the licence, with testing instructions visible only to judges. The optional demo serves small derived aggregates behind a password, never raw CSVs, and is removed after judging. Reason: it simplifies judging and is explicitly allowed. Any deployment needs a narrow owner exception to the `AGENTS.md` no-upload rule first.
- **Aggregates are served, not committed.** Derived bundles stay out of git (gitignore, and rewrite history if they were ever committed); the demo reads them at runtime. Small curated examples only. Reason: the 10 Dec answer, and it matches the existing no-data rule.
- **Official minimaps are allowed but stay optional.** The shipped view keeps self-built outlines; the valorant-api overlay is a runtime option and is never committed. Reason: 19 Nov answer; outlines avoid attribution work and remain the differentiator.
- **The Riot scouting-policy concern is closed.** The clause is read as targeting pre-match overlays and PII, not post-hoc analysis of official tournament data; GRID-only entries need no Riot registration. Keep the non-endorsement footer. Reason: 20 Nov answer.
- **The video may show one real round row and a short broadcast clip.** Keep the clip short, attribute it, and do not rely on it for the core story. Reason: 19 Nov and 7 Dec answers.
- **No in-game replays.** Broadcast VOD plus one sync point stays the only path; the round-and-clock fallback remains. Reason: 7 Dec answer.
- **Cloud9 team identity must be verified before the Mirror.** Do not assume a current C9 VCT or GC team is in the data; frame the Mirror around the team IDs that exist. Reason: conflicting statements in the channel.
- **Ultimate-based features carry a supplement caveat.** GRID omits player-used-ability events for several agents. Where ults are used, read the supplement and label timing as a phase, not a timestamp. The hero uses Toxic Screen, so it is unaffected. Reason: 7 Dec answer.
- **Test the demo at laptop sizes.** Judges may use laptops; test at 1280x800 and 1440x900. Reason: 6 Dec answer.
- **The licence ends at the winners-announced date, "for now".** Reason: 10 Dec answer.

## 2026-12-11 (tactical UI revamp and agent enrichment)
- **Tactical dark war-room theme with mode-switched accent.** Switched from the light starter shell to an obsidian/gunmetal tactical dark palette (`#0D1117`, `#141A23`, `#1B2330`), Rajdhani display + Plus Jakarta Sans body typography, VALORANT tactical crimson (`#FF4655`) in Scout mode and Cloud9 cyan (`#2CC8E8`) in Mirror mode. Selected rows use tonal fills and full borders, never left-accent stripes. Reason: owner requested a commercial esports/gaming look with clear visual hierarchy.
- **Runtime agent and ability enrichment via `valorant-api.com/v1/agents`.** Owner requested enriching the UI with agent portraits, role icons/colors, ability icons, and hoverable descriptions fetched live at runtime (cached in session storage, zero Riot images committed to the repo, with offline role-color fallback). Map outlines remain rebuilt from player positions with a clean SVG perimeter filter, and the Riot Games non-endorsement notice is in the footer.
- **Directional aim rays, site anchors, and map zoom/focus.** Mapped the backend's 3D `aim` vectors into screen-space directional arrows and pitch labels (`High lineup` vs `Level aim`) on both Scout and Change Radar maps, anchored `S1/S2/S3` plant sites across all views, and added `Focus spot` zoom controls plus a floating hover HUD so overlapping clusters stay readable.
- **Guided progressive disclosure instead of prose walls.** Added a compact dismissible 3-cue visual ribbon, an on-demand visual `Guide` modal with diagrams, hover/focus tooltips on every data-limit badge and metric, Wilson confidence-interval range brackets overlaid directly on Team vs League bars, interactive agent/status filter chips, and game-grouped round chips. Reason: judges and analysts should extract insights in seconds without reading walls of text.

## 2026-12-10 (gate results)
- **Detect is the headline; Interpret is an evidence panel.** Interpret passes the plan's test at 10 s before the execute (11 of 12 maps) but the deployable fixed-time variant gives about 0.01 nats over the map rate. Reason: the signal is short-range, so it cannot be sold as an early warning.
- **Landing ships for 6 abilities only** (Snake Bite, Frag-ment, Nanoswarm, Hot Hands, Razorvine, Incendiary), others as aim rays with an unvalidated badge. Reason: Gate 2 per-ability thresholds.
- **Detect includes buy-phase casts.** Reason: 83% of trapwires and 97% of toxic screens are cast before freeze end.
- **Detect needs a league-frequency comparison.** The aim-shuffled control yields half the observed clusters, so popular default spots must be separated from rehearsed ones. Reason: Gate 3 control.
- **Site labels come from plant positions, no map art.** Site centres are clustered from plants per map. Reason: avoids Riot assets, silhouette 0.86-0.96 on all 12 maps.

## 2026-12-10
- **League baseline for "rehearsed".** For each placement we count how often OTHER teams, on the same map and side, cast the same ability from the same spot and aim. Reason: Gate 3 showed about half of clusters may be default spots, so a placement only counts as distinctive when the league rarely does it. Placements are sorted by team rate minus league rate.
- **The UI never invents numbers.** With no API running it shows the synthetic demo behind a visible badge; with the API it shows only real aggregates.
- **Detect is the headline; Interpret is an evidence panel.** Gate 1 passes only close to the execute (10 to 20 s) and is weak at fixed round times. Reason: a headline we cannot defend to the ML judges would cost more than it earns.
- **Landing shown for 6 abilities, aim ray for the rest.** Reason: only these passed the gate; coverage is low, so every other cast is labelled "aim only".
- **UI shell layout:** filters on top, map left, placement list middle, evidence panel right. Selected rows use a tonal fill, not a side stripe. Material 3 style tokens, 8 px grid, 40 px controls, visible focus. Synthetic data badge always visible on demo data.
- **No VOD feature; Gate 4 closed (12 Dec 2026).** Owner decision. Rounds open in the built-in 2D replay. Reason: scope, and the replay already answers "show me the round".

## 2026-12-09
- **Reliability is counted in games, not casts.** 3 or more games is reliable, 2 is an early signal, fewer is hidden by default. Reason: many casts from one game can be one day's habit.
- **Rehearsed means repeated in at least 2 games, with at least 3 casts.** Defaults: speed at most 30 cm/s, position within 150 cm, aim within 4 degrees. Placeholders until Gate 3 sweeps them on real data. Reason: one game of repeats is a habit of that day, not a rehearsed setup.
- **Primary user is Cloud9 staff (GC first).** Chosen by the owner. GC data is current and 5 Hz precise; VCT 2025 data is used for league-wide training and the Cloud9 mirror, flagged as low precision.
- **Solo build, no agent-proposed timelines.** Owner preference. Plan keeps ordering (gates, thin slice, depth, packaging) without dates.
- **Local-first, commercial-minded architecture.** Data and derived tables stay local for the licence. The code is structured (package, API, separate frontend) so a hosted multi-team product is possible later.
- **Map visuals default to outlines rebuilt from player positions.** Avoids Riot art and policy risk. Official minimap overlay stays optional and local.
- **Evidence-first UI.** Every number shows counts, a league comparison and the rounds behind it. Reason: judges include ML engineers and non-specialists; coaches need to trust it.
- **Visual rules.** No left accent stripe cards, no em dashes, Material 3 guidance. Reason: owner preference, avoids generic AI look.

## 2026-12-10
- **Map outline is a coarse occupancy grid of every position seen on the map** (casts, kill and damage positions, 64 cells on the longer side, at least 3 positions per cell, one-cell holes closed). One projection per map, not per team. Reason: pins from different teams must be comparable, and no Riot art is shipped.
- **Map orientation follows the game's minimap convention:** screen right is game +y, screen up is game +x. Checked on real data: on Lotus attackers start low on screen and the three sites separate left to right; on Haven attackers start on the right. Reason: coaches know these views.
- **Team list is every team in a league and season, sorted by games on the selected map; counts are all games on that map.** Reason: the count must match what the scout view uses.
- **Spots most teams use are hidden by default.** A placement is distinctive when the lower end of the team's interval is above the league rate. The toggle shows the rest. Reason: common spots are noise for a scout.
- **The Interpret panel is evidence from past rounds, never an early warning.** Copy says "what appeared in the last 10 to 20 seconds". When the held-out gain is under 0.03 nats per round or its interval touches zero (against the map rate or the team rate), the panel says "No reliable tell on this map" and hides the rows unless the user asks for the raw counts. Reason: the gate showed the signal fades with time before the execute and is weak at fixed round times.
- **Sites are numbered in screen order, not named A/B/C.** The data has no site labels; planted spike positions are clustered. Reason: a wrong A/B label would cost trust.
- **Interpret evidence rows need non-overlapping Wilson intervals** (site rounds against other rounds) and at least 20 rounds with the utility on the map. Reason: keeps one-off casts out of the list.
- **Windows are events (splits) taken from `val/series.csv`.** Reason: coaches think in Kickoff, Split 1, Split 2, and the series file already carries the event.
- **Change Radar is presence and absence, not rate drift.** New means rehearsed in the current window and never matched in the reference window; dropped is the reverse. Used more or less often appears only when the Wilson intervals do not overlap. Reason: an absence is easy to explain and check against rounds; small rate moves are noise on a few games.
- **Thin windows are flagged, not hidden.** Under 40 rounds or under 3 games in either window shows "Window too thin" on the screen and on each row. A window with no rounds shows no rows.
- **Mirror reuses the scout screens with a fixed team list and a banner.** The same code path shows Cloud9 as an opponent would see it. Reason: one implementation, and the mirror cannot drift from what a scout would actually see.
- **The 1 Hz badge is per placement (at least half its casts from the 1 Hz feed) and per team on the mirror banner (at least half of all casts).** Reason: Cloud9 VCT Stage 2 is only partly 1 Hz, so a blanket flag would be wrong in both directions.
- **Judges' demo runs the full FastAPI app on a free Hugging Face Docker Space behind a Cloudflare Worker, with derived data only.** Reason: a static snapshot would be a half app, and the Space is free. The host holds aggregate Parquet, stripped team and series lookups and gzipped replay bundles, never raw feeds or meta CSVs. Pending the owner's confirmation of the upload exception; teardown after 3 Feb 2027.

## 2026-12-13: Deployment, pnpm and evidence

- **Public demo on Cloudflare Pages, synthetic only.** Project `preread`, built with `VITE_DEMO=1`. Reason: zero licence exposure, and the organisers allow public demos.
- **Judges' Space is private; the Worker holds the password and the HF token.** Reason: a public Space repo would publish the derived data. Basic Auth moved from the app to the Worker because both want the `Authorization` header.
- **pnpm only.** `package-lock.json` removed, CI and README use `pnpm-lock.yaml`. Reason: the Dockerfile already used pnpm and two lockfiles drift.
- **No fabricated JetBrains evidence.** A request to add invented PyCharm entries to `.idea` was declined. Reason: organisers said they verify the declared use, and AGENTS.md says to claim only what happened. Real evidence stays: Junie trailers and plan, committed `.idea`. The owner adds real PyCharm evidence (screenshots, run configurations) from actual use.
- **README no longer claims WebStorm.** Reason: `docs/AI_WORKFLOW.md` had no evidence for it.

## 2026-12-14 | Approved submission direction

- Open the judge link in Cloud9 Mirror and explain one wall visually. A non-player needs a concrete example before learning the controls.
- Make frequency, comparison and later evidence the main questions. No site sequence in Gate 5 had enough later evidence to test, so reserve detailed site verdicts for actual candidates.
- Audit placement definitions and missing observations before finalising claims. Full-history selection and missing ability records can affect interpretation.
- Keep the judge journey usable without replay and move the short-window research to the Guide. Judges can inspect the supported evidence without dead ends.
- Offer a deterministic, aggregate-only scouting note. A coach can use the result in an existing report without another service.
- Test non-player comprehension separately from analyst usefulness. These answer different product questions.
- Show verified coverage now and defer the exclusion ledger, export expansion and smaller round splits. Unattributable games and small samples could give misleading precision.
- Evaluate official scouting and private practice separately. Rights and customer needs differ, and isolation must precede any private imports.

## 2026-12-14 | Preview implementation

- Use the existing three-game synthetic story for the preview. Make Viper the repeated play and Fade the weaker one, with counts backed by the example round links. This keeps the public demo distinct from historical results.
- Use an illustrative map and initials in demo mode. The walkthrough remains usable without an external game-art service.
- Count a game as observed when its supplement contains an ability record. This preserves zero-cast rounds while excluding wholly missing games. Partial gaps remain a limitation.
- Separate the full-history map from the fixed earlier setup used to check later games. Keep local details out of the judge export to preserve its approved format.
- Flag groups below 100 rounds and checks below three games for context. These display warnings never determine a verdict.
- Keep this work on the owner-requested preview branch. Publish only its forced synthetic bundle to a Pages preview.

## 2026-12-14 | Preview review priorities

- Keep the statistical rule fixed. Show the comparison used for the later check separately because the full-history rate answers a different question.
- Keep placement and plant evidence separate. A matching cast alone cannot establish a plant outcome. Unavailable rounds must never silently open another example.
- Lead the revised submission draft with the synthetic Viper and Fade comparison. The earlier Lotus result uses a different method and the private build has its own verification path.

## 2026-12-14 | Synthetic evidence acceptance

- Use one round model so the replay, scoreboard and scouting note can be checked against each other. The second chain shares rounds with the first, so its illustrative site split now follows the actual plant sites.
- Omit adjusted significance values from the demo because it does not run the full candidate search. Keep external comparison rates illustrative.
- Open chain evidence at the last cast without guessing its identity from the finding title. Setup links preserve the marker so a coach can reopen the same evidence.
- Keep the first replay within the initial Brief viewport. Freeze feature expansion after the acceptance check to prioritize human evaluation.

## 2026-12-15: merge of preview/focus-plan into main

- Where both branches redesigned the Brief, the preview's finding list (story rows, round sets, scouting note, map explainer) wins, because the owner asked for that branch to go to production. The map-first setup board from `main` (`setup.css`, `SetupDetail`) is no longer used by the Brief. Reason: one Brief, and the preview is the reviewed one. `main`'s Patterns tab, filters, navigation, ability-use comparison, aim arrow and keyboard pin navigation are kept. Recorded as a DECISION note so the owner can reverse it.
- Patterns is hidden in the synthetic demo and the judges' build (`patternsAvailable`), and a link to it falls back to the Brief there.


## 2026-12-15 | Keep both demos navigable with the same controls

Pool approved game and team counts in the judge browser to support arbitrary selections without exporting every combination. Link to a matching scoreboard because the counts identify a game without identifying a particular cast. Keep replay playback exclusive to builds with replay data. Restore accessible tab hints and keep Audit focused on reviewing rounds without a clipboard action.

## 2026-12-20 (Audit uses the Brief layout)

- **The Audit is laid out like the Brief.** Map on the left, ranked setup list on the right, one selected setup below it. Reason: the Brief was redesigned map-first and the Audit was left on the older stack of finding cards, so the two modes looked like different products. Only the layout changed. The Audit keeps its own question as the heading, the cyan Cloud9 accent, the three questions with the later-games verdict, and no scouting note or copy action.
- **The list shows 3 setups by default**, matching the Brief, with a "Show all" toggle. Reason: 13 setups on one page buried the strongest one.

