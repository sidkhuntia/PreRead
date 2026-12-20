# AI showcase

How AI tools were used to build PreRead, what worked, what did not, and where the evidence is. Everything here can be checked in this repository. The fuller account is [AI_WORKFLOW.md](AI_WORKFLOW.md).

## At a glance

| Question | Answer | Evidence |
|---|---|---|
| Which JetBrains tools were used? | Junie (about two days, 11 to 12 Dec, plus 13 Dec integration work with Sonnet 5.5), PyCharm (debugging, owner's account) | `.junie/plans/replay-and-game-stats.md`, five earlier commits and the 13 Dec integration commit with a `Co-authored-by: Junie` trailer, committed `.idea/` |
| Which other AI tools? | Claude Code (core pipeline, API, evidence layer, gates, docs), opencode (licence notes) | `Co-Authored-By` trailers in `git log` |
| What did AI build? | Rehearsed placements, the last-10-to-20-seconds panel, Change Radar, Mirror, the UI revamp, minimaps, 2D replay, the deployment code. Also built on 13 Dec in one shared working tree by several agents: the Brief, the Mirror Audit, fair baselines, the later-games check, sequence analysis, and the judges' snapshot (Option B, local, not deployed). Per-file authorship is not recorded; only the Junie work in the next row is claimed for Junie | `changelog.md`, `git log` |
| What did Junie do on 13 Dec? | Junie (Sonnet 5.5) also prepared the first judges' deploy (exception recorded, real snapshot exported, local rehearsal; blocked on R2, commit `e110573`), and worked on the web integration (Brief, Audit and evidence views reading only the backend's `repeated` and `sequence.validated` flags), the Option B rehearsal and tests (the full `deploy/option-b/rehearse.sh` passed with 569 local synthetic requests and no typecheck bypass), the documents, and a final submission consistency pass: counts, video script against the real screens, the stale looser Audit rule removed. Nothing was hosted and no screenshots were taken. | The 13 Dec integration commit, which carries a Junie trailer; `git log` |
| How was AI output checked? | Five feasibility gates on real data first, shuffled-label and shuffled-site controls, held-out validation grouped by game, 99 Python tests and 75 web tests on synthetic fixtures (independently verified 13 Dec), and the full Option B rehearsal script | `docs/gates/`, `tests/`, `web/src/*.test.ts`, `deploy/option-b/rehearse.sh` |
| Data safety | Licensed data never left the owner's machine and was never sent to a cloud sandbox; `scripts/check_no_data.sh` fails CI if data is tracked | `scripts/check_no_data.sh`, `.github/workflows/ci.yml` |

## The workflow

1. **One rulebook for every agent.** `AGENTS.md` is read first by every agent and subagent: push to `main`, no licensed data in git, decisions written to `designs.decisions.md`, a changelog entry per push, no em dashes, plain language for coaches. The rule that matters most, the data licence, is enforced by a script and not left as advice.
2. **Gates before features.** The first three feasibility gates were scripts run on the real data before the interface was built (Gate 4, VOD, was closed and dropped). Gate results changed the product: the last-10-to-20-seconds panel became an evidence panel with a "no reliable tell" state, and rehearsed placements became the headline. Gate 5 later tightened the claims: the strictest baseline cut distinctive placements from 79 to 62 percent, and no utility sequence could be validated, so none is claimed.
3. **Plan, then build.** Junie wrote a plan for the Replay & Stats tab (`.junie/plans/`) and then implemented it. Claude Code worked from `docs/PLAN.md`.
4. **Parallel work on a shared checkout.** For the Brief, Audit, baselines and sequence work, several agents edited one working tree at once. Rules for them: each agent owns a fixed set of files, no agent stages or commits, no agent starts subagents, and one integration agent reviews the combined diff, runs the tests and the data check, and does the single push. The 13 Dec documentation session followed the same rules.
5. **Distrust the first answer.** Several AI claims were tested and corrected (below).

## How a finding is made defensible

The standard a finding is held to. The build covers counts, three baselines (league, agent-eligible, same-competition) of which the strictest must be beaten, ranges, the later-games check, the held-out destination check and round links. A finding that lacks one is labelled as weaker:

- Counts first: rounds and games, never a bare percentage.
- A comparison with other teams on the same map and side, so a popular spot is not mistaken for a habit.
- A plausible range, not only a point value.
- A later-match check, so a habit that only existed early is not reported as current.
- A separation of repetition (they do this) from destination (this points to a site). Destination is claimed only when it beats the map's usual split on games the model never saw, and the panel says "No reliable tell" when it does not.
- A way to open the rounds behind the number.

Whether each check passes for a given team is decided by the data, not by the prompt. Tests use synthetic fixtures with known answers. Gate 5 includes a null control: with the plant sites shuffled across a team's rounds, 3 of 402 runs produced any sequence finding (1 percent, under the 5 percent target). On the real data no sequence could be validated, and PreRead reports exactly that. The web app adds no rule of its own: it shows the backend's `repeated` and `sequence.validated` flags as sent, and a missing flag reads as not checked. For Cloud9 GC on Lotus, the worked example in `docs/gates/lotus_case.md`, no placement carries a sequence, and the Mirror Audit says no chain of casts including the setup was followed by one site often enough, instead of inventing one.

## Where the AI was wrong, and how it was caught

- The first Junie UI pass looked generic and did not follow our design system. The owner wrote very specific do and do not instructions, and the design rules now live in `AGENTS.md`.
- A map outline collapsed to a blob; the cause was far-off sentinel positions in kill and damage rows, found by plotting.
- A 1 Hz flag fired on Cloud9 GC; "any cast" was replaced by "at least half of the casts".
- UI copy said a placement "led to a hit on this site" when the data only supports "used in X of Y rounds". The copy was corrected. This is the same line as repetition versus destination.
- The last-10-to-20-seconds panel looked good until a shuffled-label control showed which maps had no real signal.
- A request to add invented PyCharm entries to `.idea` was declined, because only real use may be claimed.
- Submission documents quoted 66 of 76 rounds (87 percent) for the Lotus habit. A fresh run of the endpoint gave 42 of 76 (55 percent) with a single match rule for the team and the baselines. The documents were corrected and the old figure is recorded as superseded in `docs/gates/lotus_case.md`. The cause of the difference was not investigated.
- Documents said any replay in the judges' build would be synthetic. The code has no replay there and refuses synthetic data, so the documents were corrected.
- The Audit used its own looser repetition rule and the web app had its own chain thresholds, so the Audit tiles and the endpoint counted differently. The web app now takes `repeated` and `sequence.validated` from the backend only, and the methodology, decisions and video script were corrected to say so.

## JetBrains AI feedback (bonus prize)

The organisers said feedback on the JetBrains AI experience may count for the bonus prize. The facts below come from the repository. Opinions belong to the owner and are written in their words.

- **What Junie produced:** UI revamp, official minimaps and callouts, deployment guide, web CI, Replay & Stats tab. See the five earlier trailer commits in `git log`. On 13 Dec (Sonnet 5.5) it also worked on the web integration, the Option B rehearsal and tests, and the submission documents and consistency pass listed above (the integration commit carries the trailer).
- **Owner's verdict on Junie:** Junie did well. The choice of models helped most. I could pick a faster model when I needed something quickly and a stronger one for harder work, so I controlled the speed of each task. In Claude Code my options are more limited. The Junie CLI is also easy to use, and Junie lets you set how much it asks for approval before it acts (Brave mode: off, auto or on). The session records show which models I used: mostly Gemini 4 Neon for the UI revamp, the map research and the replay plan on 11 Dec, GPT 6.2 Sol for the setup and dev-server fixes, one early session on GPT 6.1 Terra, and Claude Sonnet 5.5 for the 13 Dec integration and documentation work. See [ai-showcase/junie-sessions.md](ai-showcase/junie-sessions.md).
- **What Junie got wrong:** it did not follow our design system. The first UI pass ignored our rules, so I had to write very specific instructions saying what I wanted and what I did not want. Those rules are now in `AGENTS.md`, so every agent reads them first.
- **Owner's verdict on PyCharm:** I ran the Python tests in PyCharm (the project's run configuration is `pytest in tests`) and used its debugger. The debugger, the test runner and how many things can be configured helped most. What annoyed me was having to dig deep into the settings to find some options. I did not use WebStorm, DataGrip or Air for this project. Screenshots, taken on 21 Dec 2026 with the project open: [pytest running in PyCharm](ai-showcase/pycharm-pytest-run.png) and [Junie's panel in PyCharm](ai-showcase/junie-in-pycharm.png). The account email is blurred.

## Evidence policy

Only real project folders are committed. No file in `.idea/`, `.junie/` or `.run/` is hand-written to imply a tool was used. The model and approval setting of every Junie session for this project are in [ai-showcase/junie-sessions.md](ai-showcase/junie-sessions.md). Reviewers who want to verify can compare the dates in `.junie/plans/` with the trailer commits. Opt-out settings ("do not train on or retain my inputs") are recorded in `docs/AI_WORKFLOW.md` by the owner.
