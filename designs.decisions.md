# Design and product decisions

Append new decisions at the top. Format: date, decision, reason.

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
- **Watch rounds is disabled until a VOD sync point exists.** Reason: Gate 4 is open; do not imply a feature that does not work.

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

