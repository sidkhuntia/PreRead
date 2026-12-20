# Devpost submission pack

The text submitted to the Cloud9 x JetBrains "Sky's The Limit" Devpost form, Category 1 (VALORANT). The judge URL and password are not in this repository: they are only in the Devpost "testing instructions" field, which only judges see.

## Requirements and status

| Requirement | Status | Where |
|---|---|---|
| Working project judges can access | Done. Public synthetic demo, plus a password-gated judges' build (Cloudflare Worker, private Workers KV namespace, aggregates only, no replay) | https://preread-ilg.pages.dev, `docs/DEPLOYMENT.md` section 3.3, `deploy/option-b/` |
| Public code repository with source | Done | https://github.com/sidkhuntia/preread |
| Open-source licence at repo root | Done (MIT) | `LICENSE` |
| Methodology write-up | Done | `docs/METHODOLOGY.md` |
| Public YouTube video, 3 minutes or less | Done, 2:54 | https://youtu.be/NAYzRRuxVSY, script in `docs/VIDEO_SCRIPT.md` |
| At least one JetBrains tool, declared with evidence | Junie and PyCharm | `docs/AI_SHOWCASE.md`, `docs/AI_WORKFLOW.md`, `.idea/`, `.junie/` |
| Data licence respected | CI check passes | `scripts/check_no_data.sh` |
| Riot non-endorsement notice | In the app footer, README and story | `README.md` |

## Elevator pitch

Find the VALORANT plays worth reviewing before the match

## Project story

## Inspiration
Scouts watch hours of VOD to find an opponent's habits, then hope those habits matter. A spot that every team uses looks like a habit until you compare it with the league. We wanted what a coach can defend in a meeting: a count they can check, a fair comparison with other teams, and the exact rounds behind it. Then we turned the question on Cloud9: if Cloud9 were scouting Cloud9, what would stand out?

## What it does
**PreRead** helps coaches decide which plays to review first. Pick a team, a map and a side, and the Brief shows up to three repeated setups on a map, each with its counts, a plausible range, how often other teams do the same thing, and the rounds to watch.

Real examples from the judges' build (aggregates of the GRID starter data):
- **Wadadaa on Lotus, attack:** Fade's Haunt appears in 38 of 130 rounds (29.2%). Other teams with Fade do it in 2.1% of 4,923 rounds.
- **Audit Cloud9 GC (the mirror):** the Viper's Toxic Screen from one spot and aim in 42 of 76 attack rounds across 7 games (55.3%, range 44.1 to 65.9%). Other teams with a Viper do it in 4.7% of rounds, about 12 times less often. It cleared the comparison again in a later check of 2 games (10 of 20 rounds), which we label as limited evidence.
- **Before site hits:** which utility shows up 10 to 20 seconds before an attack reaches a site, checked on games the model never saw. Omen's Dark Cover appears before Site C 6.8 times as often as before other sites. Where the signal does not hold, PreRead says "No reliable tell" instead of guessing.

The rest of the app:
- **All placements:** every rehearsed setup, filterable by agent.
- **Patterns:** which abilities show up most for any map, side, teams, events and games.
- **Split changes:** what a team started or stopped doing, with a "Window too thin" warning when the sample is small.
- **Match stats:** scoreboards for the games behind a finding.
- **Any team, map, side or league:** Game Changers NA and VCT Americas teams in the snapshot.

Every number shows its counts, a league comparison and a link to the rounds behind it. We separate "they do this" from "this points to a site", and we only claim the second when it holds on later games.

## How we built it
Python 3.12 (FastAPI, pandas, Parquet) computes placements, Wilson ranges and three baselines: all other teams, teams that could make the same play, and same-competition peers. A setup must beat the strictest one. React, TypeScript and Vite draw the map-first interface. The public demo runs on Cloudflare Pages with invented matches. The judges' build is a password-gated Cloudflare Worker serving aggregates from a private Workers KV namespace.

Five feasibility gates ran on the real data before the interface grew. They changed the product: one panel became "evidence from past rounds" instead of an early warning, and no utility sequence passed the later-games test, so none is claimed. 137 Python tests and 228 web tests use synthetic fixtures only, and a script fails CI if any data file is tracked.

**JetBrains workflow.** Junie wrote a plan for the Replay & Stats tab (`.junie/plans/`) and implemented it. Junie also produced the UI revamp, official minimaps, deployment guide and web CI, and on 13 December worked on the web integration and the Option B rehearsal. Seven commits carry a `Co-authored-by: Junie` trailer. PyCharm was used for debugging. Details and commit links are in [AI_SHOWCASE.md](https://github.com/sidkhuntia/preread/blob/main/docs/AI_SHOWCASE.md).

## Challenges
- **A wrong headline number.** Our own documents said the Cloud9 GC habit appeared in 66 of 76 rounds. A fresh run gave 42 of 76 under one consistent match rule. We changed every file and recorded the old figure as superseded.
- **Popular is not the same as rehearsed.** Early versions flagged spots every team uses. Fair baselines cut "distinctive" placements from 79 to 62 percent.
- **Repetition versus destination.** A setup seen often does not prove where the attack goes. Copy that said a setup "led to a hit" was rewritten to "used in X of Y rounds".
- **Data limits.** We see where utility was cast and aimed, not where it landed. VCT 2025 positions are 1 Hz. Sites are numbered, not named. Most teams have few games per map, so reliability is counted in games.
- **Licence.** GRID data cannot leave the owner's machine, so only a small aggregate snapshot is hosted, behind a password, and it is deleted when winners are announced.

## What we learned
Coaches need a comparison and a way to check the number more than they need a bigger number. Building the null controls (shuffled labels, shuffled sites) first stopped us from shipping findings that only looked good.

## What's next
Run the written usability protocol with real analysts, add more maps and splits, and move from a snapshot to a hosted multi-team version.

**No analyst has evaluated PreRead yet.** It reports evidence from past rounds, not live advice.

*PreRead isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. VALORANT is a trademark of Riot Games, Inc.*

## Built with

Python, FastAPI, pandas, Apache Parquet, React, TypeScript, Vite, Cloudflare Pages, Cloudflare Workers, Cloudflare Workers KV, GRID API, valorant-api.com, pytest, vitest, pnpm, uv, ruff, JetBrains Junie, PyCharm, Claude Code

## How the project meets the JetBrains requirement

```
Junie, JetBrains' AI coding agent, built several parts of PreRead, and PyCharm was used for running tests and debugging.

Junie: on 10 to 12 December, working mostly with Gemini 4 Neon and GPT 6.2 Sol, it wrote the web CI and project setup, the UI revamp (tactical dark theme, aim rays, agent enrichment), the live official minimaps and callouts, the deployment guide, and the Replay & Stats tab. For that tab it first wrote a plan, committed at .junie/plans/replay-and-game-stats.md (273 lines), then implemented it. On 13 December Junie (Claude Sonnet 5.5) also worked on the web integration of the Brief and Audit, the Option B judges' build rehearsal and tests, and a final consistency pass on the documents. Seven commits carry a "Co-authored-by: Junie" trailer: 55aab4f, 36e2407, 00487a4, 6d3ed50, 2f3b138, 208fef1 and e110573. The 12 Junie sessions for this project, with their models, are listed in docs/ai-showcase/junie-sessions.md.

PyCharm: I ran the Python test suite from PyCharm (a pytest run configuration) and used its debugger on the Python pipeline. The project's .idea folder is committed.

We only claim what happened. A request to add invented PyCharm files was declined. Details, evidence and where the AI was wrong are in docs/AI_SHOWCASE.md and docs/AI_WORKFLOW.md in the repository.
```

## Methodology write-up

```
Problem: before a match, an analyst cannot watch every round. Which of an opponent's plays are worth reviewing, and which only look like habits because every team does them?

Approach: PreRead finds placements a team repeats (same spot, same aim) and compares them with fair baselines: all other teams on the same map and side, other teams that had the same agent, and same-competition peers. A setup is called distinctive only if it beats the strictest baseline. Each number shows the rounds and games behind it and a Wilson plausible range, because rounds inside one game are not independent. A later-games check counts the setup in games that were held back from the definition. Repetition ("they do this") is kept separate from destination ("this points to a site"); destination is claimed only when it beats the map's usual split on games the model never saw, tested against a shuffled-label control, and the panel says "No reliable tell" otherwise.

Product: Scout opponent gives a map-first Brief (up to three setups, counts, comparison, rounds to watch), All placements, Patterns for any map, side, teams, events and games, Before site hits, Split changes and Match stats. Audit Cloud9 turns the same evidence on Cloud9: what could an opponent read about us.

Workflow: five feasibility gates on the real data first. Results changed the product (no sequence claim, destination as evidence only). 137 Python and 228 web tests on synthetic fixtures. A script fails CI if licensed data is tracked.

Limits: cast position, not landing; 1 Hz positions for VCT 2025; sites numbered not named; few games per team and map. No analyst has evaluated PreRead. Full write-up: docs/METHODOLOGY.md.
```

## Testing instructions (judges only)

Judge credentials and the private judge URL belong only in the Devpost "testing instructions" field. They never go in this repository, the README, the video or any screenshot. The field says:

- The build serves precomputed aggregates for Game Changers NA 2026 and VCT Americas teams, 13 maps. It has no replay frames and no synthetic fallback: a view outside the snapshot shows an error instead of numbers.
- Suggested path: Scout opponent, Wadadaa, Lotus, Attack; open "Show the evidence"; change the opponent, map, side and league; visit each tab; then Audit Cloud9 on Lotus, Attack.
- The public synthetic demo, https://preread-ilg.pages.dev, needs no login.
- The hosted data is small derived aggregates. It is deleted when winners are announced.

## Limits (said in the story and the video)

- We see where a utility was cast and aimed, not where it landed (estimated for 6 abilities only).
- VCT 2025 positions are 1 Hz, so aim is blurred; those findings are leads.
- Sites are numbered, not named, because the data has no site labels.
- Most teams have few games per map, so reliability is counted in games.
- Destination evidence comes from past rounds and is weak at fixed round times. It is not a live warning. For Cloud9 GC on Lotus there is no sequence evidence at all.
- The Lotus finding rests on 7 games and a later check of 2 games and 20 rounds. The same-event peer comparison has only 33 rounds, so the agent-eligible baseline is the one that counts.
- VOD sync was tried and dropped (Gate 4).
- **No analyst has evaluated PreRead.** A usability protocol is written in the README and has not been run.

## Final checks

- [x] Repository public, licence visible, no data, no password and no real judge URL in history.
- [x] Video public, 2:54, link added to the form and README.
- [x] Judge build answers 401 without the password and 200 with it (checked 21 Dec).
- [x] `bash scripts/check_no_data.sh` passes.
- [ ] AI opt-out confirmed in each AI tool (see `docs/AI_WORKFLOW.md`).
- [ ] Owner's JetBrains verdicts filled in `docs/AI_SHOWCASE.md` (bonus prize).
- [ ] Recheck the judge URL and password just before submitting.
