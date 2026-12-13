# AI showcase

How AI tools were used to build PreRead, what worked, what did not, and where the evidence is. Everything here can be checked in this repository. The fuller account is [AI_WORKFLOW.md](AI_WORKFLOW.md).

## At a glance

| Question | Answer | Evidence |
|---|---|---|
| Which JetBrains tools were used? | Junie (about two days, 11 to 12 Dec), PyCharm (debugging, owner's account) | `.junie/plans/replay-and-game-stats.md`, five commits with a `Co-authored-by: Junie` trailer, committed `.idea/` |
| Which other AI tools? | Claude Code (core pipeline, API, evidence layer, gates), opencode (licence notes) | `Co-Authored-By` trailers in `git log` |
| What did AI build? | Detect, Interpret, Change Radar, Mirror, the UI revamp, minimaps, 2D replay | `changelog.md`, `git log` |
| How was AI output checked? | Feasibility gates run on real data first, shuffled-label controls, held-out validation, 48 Python tests and 24 web tests on synthetic fixtures | `docs/gates/`, `tests/`, `web/src/*.test.ts` |
| Data safety | Licensed data never left the owner's machine and was never sent to a cloud sandbox; `scripts/check_no_data.sh` fails CI if data is tracked | `scripts/check_no_data.sh`, `.github/workflows/ci.yml` |

## The workflow

1. **One rulebook for every agent.** `AGENTS.md` is read first by every agent and subagent: push to `main`, no licensed data in git, decisions written to `designs.decisions.md`, a changelog entry per push, plain language for coaches. Rules that matter most are enforced by a script, not left as advice.
2. **Gates before features.** The four feasibility gates were scripts run on the real data before the interface was built. Gate results changed the product: Interpret was demoted to an evidence panel with a "no reliable tell" state, and Detect became the headline.
3. **Plan, then build.** Junie wrote a plan for the Replay & Stats tab (`.junie/plans/`) and then implemented it. Claude Code worked from `docs/PLAN.md`.
4. **Distrust the first answer.** Several AI claims were tested and corrected (see below).

## Where the AI was wrong, and how it was caught

- A map outline collapsed to a blob; the cause was far-off sentinel positions in kill and damage rows, found by plotting.
- A 1 Hz flag fired on Cloud9 GC; "any cast" was replaced by "at least half of the casts".
- UI copy said a placement "led to a hit on this site" when the data only supports "used in X of Y rounds". The copy was corrected.
- Interpret looked good until a shuffled-label control showed which maps had no real signal.

## JetBrains AI feedback (bonus prize)

The organisers said feedback on the JetBrains AI experience may count for the bonus prize. The facts below come from the repository. Opinions belong to the owner and are filled in by them.

- **What Junie produced:** UI revamp, official minimaps and callouts, deployment guide, web CI, Replay & Stats tab. See the five trailer commits in `git log --grep="Junie"`.
- **Owner's verdict on Junie:** TODO (owner). Suggested points: what it did well, what it got wrong and you fixed, how long a task took versus Claude Code, model used.
- **Owner's verdict on PyCharm:** TODO (owner). What you debugged (for example the sentinel positions, the 1 Hz flag) and whether the debugger or test runner helped.

## Evidence policy

Only real project folders are committed. No file in `.idea/`, `.junie/` or `.run/` is hand-written to imply a tool was used. Reviewers who want to verify can compare the dates in `.junie/plans/` with the trailer commits.
