# AI workflow

An account of how PreRead was built and which tools were used. It lists only what happened. Lines marked **TODO (owner)** are for the owner to fill in; JetBrains claims below come from the git history, the committed `.idea` and `.junie` files, and the owner's own account.

## What happened, from git history (9 to 12 December 2026)

| Date | Commit | Work | Tool |
|---|---|---|---|
| 9 Dec | `4bd9cd9` Scaffold | AGENTS.md, plan, streaming reader, data guard | Claude (planning session in a cloud container, documentation only; no feed data was fetched there) |
| 9 Dec | `c9de1de`, `b701319` | Detect core, evidence layer (Wilson intervals, reliability, round links) | Claude Code |
| 9 Dec | `b7f626c`, `a712232` | UI shell and plan update | Claude Code |
| 10 Dec | `f2b94db` | Extractor and feasibility gates 1 to 3 run on the owner's Mac | Claude Code on the owner's machine (data never left it) |
| 10 Dec | `8df9b95`, `c57836d` | Local API, real-data UI, map outline from positions | Claude Code |
| 10 Dec | `dd060ce`, `f4c0f0f`, `6a51ea4` | Interpret panel, Change Radar, Mirror on Cloud9 | Claude Code |
| 10 Dec | `3b40b56`, `cfe3e1c` | No-data demo mode, METHODOLOGY.md | Claude Code |
| 11 Dec | `55aab4f` | Web CI and project setup | Junie (`Co-authored-by: Junie` trailer) |
| 11 Dec | `36e2407` | UI revamp: tactical dark theme, aim rays, agent enrichment | Junie (trailer) |
| 11 Dec | `b0e596e` | Discord licence answers, plan v0.2 | opencode (trailer) |
| 11 Dec | `00487a4` | Live official minimaps and callouts | Junie (trailer) |
| 11 Dec | `6d3ed50` | Deployment guide | Junie (trailer) |
| 12 Dec | `2f3b138` | Replay & Stats tab, 2D replay, scoreboards (plan in `.junie/plans/`) | Junie (trailer) |

Commits carry a `Co-Authored-By` line for the model that wrote them.

## How Claude was used

- **Division of labour.** A project-level Claude session kept the plan and the owner's decisions and handed coding tasks to Claude Code sessions. The coding sessions read `AGENTS.md` first and followed it: push to `main`, no data in git, no em dashes, decisions in `designs.decisions.md`, a changelog entry per push.
- **Gates before building.** Before the UI went further, the four feasibility gates were written as scripts and run on the real data. Results, including the ones that disappointed (Interpret at fixed round times, Landing for 17 of 23 abilities), are in `docs/gates/` and changed the product: Detect became the headline and Interpret became an evidence panel with a "no reliable tell" state.
- **Checks on the model's own work.** Claims were tested rather than trusted. Examples that changed the code: a shuffled-label check on Interpret; seeing that the Haven map outline had collapsed to a blob and tracing it to far-off sentinel positions in kill and damage rows; finding that the 1 Hz flag fired on Cloud9 GC and replacing "any cast" with "at least half of the casts"; correcting UI copy that said a placement "led to a hit on this site" when the data only supports "used in X of Y rounds".
- **Tests.** 40 Python tests and 4 web tests, all on synthetic fixtures. The licence rule is enforced by `scripts/check_no_data.sh`.
- **Privacy.** The data licence forbids uploading it. The data clone and the derived cache stayed on the owner's Mac; the only things that left it are code, aggregate reports and screenshots.
- **Opt-out.** AGENTS.md asks for the "do not train on or retain my inputs" setting in every AI tool. **TODO (owner):** confirm it is on for each tool you used and say so here.

## JetBrains tools

The hackathon is run with JetBrains, and AGENTS.md says to use JetBrains tools where practical and to record real use. The repository commits `.idea` (PyCharm project files, no workspace state) and `.junie/plans/replay-and-game-stats.md`, a plan written by Junie in session `session-261211-161656-rf5g` for the Replay & Stats tab. Five commits from 11 to 12 December carry a `Co-authored-by: Junie` trailer (table above). Per the owner, Junie was used for about two days of the build, and PyCharm was used many times for debugging.

| Tool | Used? | What for | Evidence |
|---|---|---|---|
| PyCharm | Yes, repeatedly (owner's account) | Debugging | Committed `.idea` project files. **TODO (owner):** what you debugged, plus screenshots of the debugger or test runs |
| DataGrip | **TODO (owner)** | e.g. exploring the Parquet cache with SQL | **TODO** |
| WebStorm | **TODO (owner)** | e.g. working on `web/` | **TODO** |
| Air | **TODO (owner)** | e.g. running an agent task | **TODO:** committed `.air` folder if used |
| Junie | Yes, about two days (11 to 12 Dec) | Built the UI revamp, official minimaps and callouts, deployment guide, web CI, and the Replay & Stats tab, starting from its own written plan | Five commits with a Junie trailer; `.junie/plans/replay-and-game-stats.md` |

When you use one, add what you did and how it helped or did not, including what it got wrong. Commit the project folders (`.idea` run configurations, `.junie`, `.air`) only if they hold no paths or secrets, and never any data.

## What we would tell another team

- Write the licence rule as a failing check, not as advice.
- Run the feasibility gates before the interface, and let a failed gate change the product.
- Ask the agent for the null test and the shuffled control, not only for the result.
