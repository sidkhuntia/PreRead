# Devpost submission pack

Copy-ready text and a checklist for the Cloud9 x JetBrains "Sky's The Limit" Devpost form (Category 1, VALORANT). Do not put the judge password anywhere in this repository. It goes only in the Devpost "testing instructions" field, which only judges see.

Story line for every field: **Know their habits. Find your own tells.**

This pack claims two kinds of things. First, what `README.md` and `docs/METHODOLOGY.md` document as built: the Brief, the Mirror Audit, fair baselines, the later-games check, Change Radar, the last-10-to-20-seconds panel and Replay & Stats. Second, one worked result, Cloud9 GC on Lotus attacking, with its numbers and limits in `docs/gates/lotus_case.md` (reproducible with the script in that file). No validated sequence is claimed: Cloud9 GC has none, and Gate 5 found 11 sequences across all teams, none testable on later games. Never submit a number that is not in `docs/gates/lotus_case.md`, another gate file or on a screen.

## Requirements and status

| Requirement | Status | Where |
|---|---|---|
| Working project judges can access | Public synthetic demo live. The judges' build (Option B: Worker password gate, private Workers KV namespace holding a snapshot of aggregates for selected games, no replay and no synthetic fallback) is **deployed** (13 Dec 2026) under a narrow owner exception to the no-upload rule. See the testing instructions below: Case 1 applies | https://preread-ilg.pages.dev, `docs/DEPLOYMENT.md` section 3.3, `deploy/option-b/` |
| Public code repository with source | Done | https://github.com/sidkhuntia/preread |
| Open-source licence at repo root | Done (MIT) | `LICENSE` |
| Methodology write-up | Written, covers baselines, later-games check, sequences, Audit and Option B | `docs/METHODOLOGY.md` |
| Public YouTube video, 3 minutes or less | Owner to record | `docs/VIDEO_SCRIPT.md` |
| At least one JetBrains tool, declared with evidence | Junie and PyCharm, declared | `docs/AI_SHOWCASE.md`, `docs/AI_WORKFLOW.md`, `.idea/`, `.junie/` |
| Data licence respected | CI check passes | `scripts/check_no_data.sh` |
| Riot non-endorsement notice | In the app footer and README | `README.md` |

## Short description (about 60 words)

PreRead is a scouting tool for VALORANT Game Changers staff. It shows which of a team's utility habits are real: repeated, unusual next to other teams, and still there in later games. It keeps repetition separate from evidence about where an attack goes, and it says so when the evidence is thin. Mirror turns the same view on Cloud9, so staff can find their own tells.

## Inspiration and what it does

Scouts watch hours of video to find an opponent's habits, then hope the habits matter. We wanted two things a scout can defend in a meeting: a count they can check, and a clear line between "they do this" and "this tells you where the round is going".

PreRead reads the match data and shows a team's utility habits for a map and side. The investigation we show is Cloud9 Game Changers on Lotus, attacking, over 7 games and 76 rounds. Their Viper put the same smoke wall, from the same spot and aim, in 42 of those rounds (55 percent, range 44 to 66 percent), mostly before the round clock starts. Other teams do it far less. Counted with the same rule, the spot appears in 2.1 percent of rounds across all other teams on the map and side, and in 4.7 percent (149 of 3,201 rounds) among teams that had a Viper. Teams from the same competitions did it in 0 of 33 rounds, which is too small a sample to lean on.

We then look for the habit in later games. PreRead finds habits in the earlier 5 games and counts only the last 2. In those it appears in 10 of 20 rounds (range 30 to 70 percent), above the 4.7 percent comparison. So the habit is repeated, unusual and still there later. That is repetition evidence, not a prediction: we see where the smoke was cast and aimed, not where it landed, and we make no claim about which site Cloud9 attacks. No placement for this team carries a sequence, and Gate 5, which tests utility sequences, found none it could test on later games (it needs teams with at least 8 games on a map; Cloud9 GC has 7). The full figures and limits are in `docs/gates/lotus_case.md`.

Separately, a map-level, retrospective model asks whether utility seen 10 to 20 seconds before an attack predicts the site on games the model never saw. It is not a Cloud9 result, it is not used for the finding above, and PreRead says "No reliable tell" where it does not hold (it fails on Bind in our documented run). It describes past rounds and is not a live warning.

The Brief is the default screen: up to three habits for a team, map and side, each with counts, a range, the comparison with other teams and a short list of rounds to watch. Mirror turns it on Cloud9. Its Audit view answers two separate questions for each setup, "Do you repeat it?" and "Is it followed by one site?", each from the analysis's own flag for that check, so repetition is never mistaken for a tell. The concrete decision it supports: if the team's best habit is also easy to read, staff choose whether to move it or keep it and prepare a second plan. Change Radar shows what a team started or stopped doing between two splits and warns when a window is too thin. Replay & Stats opens a round in a 2D replay from a round list on a local build with the data; the public replay is synthetic and the judges' build has none.

## How it was built

Python 3.12 (FastAPI, pandas and Parquet tables, Wilson ranges for rates), React, TypeScript and Vite. Five feasibility gates were run on the real data (the fifth covers baselines, later-games checks and sequences); one gate result changed the product, so the last-10-to-20-seconds panel is evidence from past rounds and not an early warning. The destination panel is checked on games it never saw (grouped by game) and against a shuffled-label control. Tests use synthetic fixtures only (99 Python and 75 web tests). The data licence is enforced by a script that fails CI if data or derived files are tracked.

## Built with

Python, FastAPI, pandas, Parquet, React, TypeScript, Vite, Cloudflare Pages and Workers, valorant-api.com (live minimaps and agent art, never committed), GRID starter data.

## JetBrains tooling (declare exactly this, then add your own verdict)

Used: Junie (UI revamp, minimaps, deployment guide, web CI, Replay & Stats tab, about two days, plus, on 13 Dec with Sonnet 5.5, the web integration of the Brief and Audit, the Option B rehearsal and tests, the documents and a final consistency pass) and PyCharm (debugging). Evidence: committed `.idea/`, `.junie/plans/replay-and-game-stats.md`, five earlier commits and the 13 Dec integration commit with a Junie trailer (check `git log`). Also used Claude Code and opencode. Details: `docs/AI_SHOWCASE.md`. Do not add WebStorm, DataGrip or Air unless the owner has real evidence for them.

## Challenges and limits (say these, judges like honesty)

- We see where a utility was cast and aimed, not where it landed (estimated for 6 abilities only).
- VCT 2025 positions are 1 Hz, so aim is blurred; those findings are leads.
- Sites are numbered, not named, because the data has no site labels.
- Most teams have few games per map, so reliability is counted in games.
- Destination evidence comes from past rounds and is weak at fixed round times; it is not a live warning. For Cloud9 GC on Lotus there is no sequence evidence at all.
- The Lotus finding rests on 7 games and a later check of 2 games and 20 rounds. The same-event peer comparison has only 33 rounds, so we rely on the agent-eligible baseline.
- Rounds within one game are not independent, which is why PreRead counts reliability in games.
- VOD sync was tried and dropped (Gate 4).
- Real replay frames are not shown publicly. The public video and the public demo use a synthetic replay. The judges' build has no replay at all and never substitutes a synthetic one.
- **No analyst has evaluated PreRead.** A usability protocol is written in the README and has not been run. Do not describe PreRead as validated by coaches or analysts.

## Testing instructions (judges only)

Judge credentials and any private judge URL belong only in the Devpost "testing instructions" field, which only judges see. They never go in this repository, the README, the video or any screenshot. Pick one case and enter it in that field. Do not mix them.

**Case 1: the judges' build is deployed (Option B), current state.** In the Devpost field: the judge URL (`https://preread-judge-r2.<account-subdomain>.workers.dev`, shown in the owner's Notes, not here), then the sign-in details (user `judge`, password from `~/.config/preread/judge-password` on the owner's machine). Also say:

- This build serves precomputed aggregates for selected teams and maps only. It has no replay frames and no synthetic fallback: a round link that cannot open says so, and a view outside the snapshot shows an error instead of numbers.
- Suggested path: the Brief for Cloud9 GC on Lotus attacking, then "All placements", then "Last 10 to 20 seconds before site hits", then Mirror on Cloud9 (the Audit).
- The hosted data is small derived aggregates. It will be deleted when winners are announced.

**Case 2: the judges' build is not deployed (use only if it is torn down or unavailable).**

1. Open https://preread-ilg.pages.dev. Every screen shows a "Synthetic demo data" badge. It shows the layout and a synthetic replay, not real results.
2. To see real results, clone the repo and the official starter data and follow "Real data (clean machine)" in the README. Everything is local; nothing is uploaded.
3. The Cloud9 GC on Lotus numbers are in `docs/gates/lotus_case.md`, as aggregate counts only. Do not attach the files in `docs/screens/`: they were taken before the Brief work and show a superseded figure for this habit (66 of 76 rounds).

## Final pre-submit checks

- [ ] Every claim in this file matches `docs/gates/lotus_case.md`, the README feature table and `docs/METHODOLOGY.md`. Rerun the script in `lotus_case.md` first.
- [ ] README and `docs/METHODOLOGY.md` use the current figures (42 of 76) and list the Brief, Audit, peer comparison and later-match check as built. Search the repository for "66 of 76": it should appear only where the old figure is explained as superseded.
- [ ] Screenshots: the files in `docs/screens/` are stale and not embedded. Retake them from the current build (aggregate counts only) before using any on the form.
- [ ] YouTube video is public and 3 minutes or less; link added; every number said matches a number on screen.
- [ ] Testing instructions: exactly one case kept. If Case 1, tested from a private browser window at 1280 x 800 and 390 x 844.
- [ ] README has no password; `git log -p | grep -i judge_pass` finds nothing but variable names.
- [ ] Judges' build state matches Case 1 or Case 2 above. It is deployed today (Case 1); recheck the URL still answers 401 without the password and 200 with it just before submitting.
- [ ] `bash scripts/check_no_data.sh` passes.
- [ ] AI opt-out confirmed in each AI tool (see `docs/AI_WORKFLOW.md`).
- [ ] Bonus: link `docs/AI_SHOWCASE.md` on the form and add the owner's JetBrains AI feedback.
