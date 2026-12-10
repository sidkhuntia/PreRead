# Licence and data answers from the Cloud9 Discord

The submission relies on answers given in Discord, not only on `LICENSE.md`. This file records the statements and dates so they can be cited during judging or a later licence review.

Source: Cloud9 x JetBrains "Sky's The Limit" Discord, `#hackathon-2026-general`, 18 Nov to 10 Dec 2026. The speaker is C9 Julien C. (Cloud9 support) unless stated. Quotes are copied as written, including typos.

**How to read this.** These are organiser clarifications. The binding text is `LICENSE.md` in the starter repo. This project applies a stricter rule than the clarifications: raw GRID files and bulk derived exports stay out of git and off any host. If a hosted demo is built, it serves only small derived aggregates behind a password and is removed after judging.

## 1. Hosting and the judges' demo

- 19 Nov: "you may host a password-protected web demo. this is encouraged because it will simplify judging for us."
- 9 Dec: "Your use is covered under the LICENSE.md and therefore you don't need written permission from us to deploy- you have it already in form of the LICENSE.md. Testing instructions should only be visible to the judges."
- 9 Dec, to "May a public demo with no password show outputs computed from the data, such as pick and ban probabilities and accuracy statistics, without showing the data itself?": "Yes."
- 10 Dec, on the best setup: "The best way to go about this is to host a public demo site for us with the CSV preloaded on the server. If you don't have the means to host it (like for cost reasons or whatever), then having the user provide the CSV is acceptable and eligible." This sits alongside the same day's instruction not to rehost the starter files as provided. PreRead resolves the tension by serving only derived aggregates.

**What PreRead relies on:** a password-protected judges' build is allowed and encouraged. The password and testing instructions go in the Devpost testing instructions, not the public README. A public demo may show outputs computed from the data.

## 2. Derived data, git and hosting

- 4 Dec: "please feel free to show data points in any form. as long as you're not committing the GRID files exactly as we gave them to you but in your own repo, you'll be fine. So nothing to worry about. Show whatever you want to show"
- 10 Dec: "Yes, you can include a small derived file in the public repo / web build."
- 10 Dec: ".gitignore the export from your public repo and rewrite the git history so those aggregates aren't included in any commit in your git history. Include aggregation/build scripts in your repo for judging. You may (and should) continue to host and serve the aggregate bundles/deploy them for your public demo if they are needed for your demo to work."
- 10 Dec: "there are no numerical limits but don't rehost the starter files as we provided them to you and you'll be good."
- 10 Dec: "Yes. Yes, Yes, Yes. Public access is allowed for all of those." (in answer to public demo, public GitHub repo and public YouTube video)

**Tension and safe reading.** The 4 and 10 Dec answers allow small derived files in the repo. The 10 Dec answer also says to gitignore bulk aggregates and rewrite history. The consistent reading is: commit code, tests and tiny curated examples; serve everything else. PreRead currently commits no derived data, which is stricter and still compliant.

**Unanswered.** On 10 Dec an entrant asked whether the three meta CSVs (`series.csv`, `games.csv`, `rosters.csv`) may be hosted on a public demo while stripping player names. There is no answer in the log. Do not serve raw meta CSVs verbatim.

## 3. Riot assets and API

- 19 Nov, to "May the tool and video display official VALORANT minimaps (via valorant-api.com)": "yes."
- 19 Nov, to showing a round-level table in the video: "it is ok to do either one."
- 19 Nov: "you can show riot API data next to GRID data. section 3e is only written to prevent targeted harassment of individuals using PII and real identities"
- 20 Nov: "get approved for a personal API key then and you'll be good to go for those use cases." and "GRID-only entries do not need to register with Riot."
- 20 Nov: the scouting clause "does not apply in this case. it reads to me like the policy is written to prevent apps and overlays you install on your computer to find out who you're playing against before the game shows it to you."
- 4 Dec: public aggregates on a video and site are "covered"; agent, map and ability names and self-drawn outlines are allowed ("yes"). Read the Riot developer policies and include the applicable notice.

**What PreRead relies on:** no Riot key is needed for a GRID-only entry. The non-endorsement footer stays. Agent visuals and official minimaps are fetched live at runtime from `valorant-api.com` and never committed to the repository.

## 4. Video and public artefacts

- 19 Nov: a round-level table in the video is "ok to do either one."
- 30 Nov: "yes you may share your demo app and demo video publicly"
- 7 Dec, on official pro match clips and own recorded gameplay: "both are okay under our rules. be responsible when using copyrighted material."
- 10 Dec: public access is allowed for a public demo, a public repo and a public video.

**What PreRead relies on:** one short real round row in the video is safe. A broadcast clip is allowed but not needed; keep it short and attributed.

## 5. Data limits

- 7 Dec: "Beyond what we've shared in the starter repo, we can't make high-frequency data or replays available to you. Sorry!" and "If it helps, you may assume that if your project gets adopted by C9, that that data would be available to the app."
- 7 Dec: "GRID does not emit player-used-ability events for some agents. There is a workaround, that you found. Yes. For Phoenix and the other missing ultimates, you can narrow it to a phase of the round, between two full-state snapshots (e.g. after the buy phase but before the plant), but not to an exact timestamp. There's no per-event signal for these ultimates."
- 8 Dec: "I checked everything available from the GRID API aside from binary replay files and I saw the same missing ult events for the games"
- 9 Dec, on aim direction plus timing plus aggregates for non-damaging utility: "That would be acceptable granularity because the pros can infer what's they're doing based on timing, aim direction, and aggregate data."

**What PreRead relies on:** Gate 4 is broadcast VOD only; no replay review. Any ultimate-based feature uses the supplement and phase labels. The hero uses the Viper wall (Toxic Screen), so it is unaffected by the ultimate gap.

## 6. Licence period and open items

- 10 Dec: "You can use the Winners announced date for now, and if that changes, I will say so."
- An entrant asks whether Cloud9 recently pulled out of VALORANT, and another states that Cloud9 has no current VCT or Game Changers team in the data. Julien says to demonstrate on "either C9 2026 VCT or C9 GC team". Verify against `meta/teams.csv` before the Mirror.
- The raw meta CSV question above is still open.

## 7. JetBrains evidence (submission, not licence)

- 20 Nov: "it's not a requirement. but it's one way to fulfill the requirement: using at least one JetBrains tool (a JetBrains IDE such as IntelliJ IDEA, PyCharm, WebStorm, Rider or DataGrip, JetBrains Air, AI Coding Agent Junie)"
- 21 Nov: "We encourage committing your .idea, .junie or .air folder as supporting evidence. but also .run and AGENTS.md. you'd also state/declare how and where you used a JetBrains product for development and we would verify that."
