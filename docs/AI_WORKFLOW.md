# AI workflow

See also the one-page summary in [AI_SHOWCASE.md](AI_SHOWCASE.md).

An account of how PreRead was built and which tools were used. It lists only what happened. JetBrains claims below come from the git history, the committed `.idea` and `.junie` files, and the owner's own account.

## 14 December 2026 | Synthetic preview

Codex coordinated three Claude Sonnet 5.5 agents in the preview checkout. They worked on earlier-game checks, the Brief and Audit, and judge navigation. Codex integrated their changes, reconciled synthetic round counts, added snapshot exclusions and exercised the compiled app in Chrome. Tests and rehearsal used synthetic fixtures. No analyst evaluation or new JetBrains product use is claimed.

## 14 December 2026 | Focus plan review

Codex reviewed the proposal against the committed gate reports, Lotus case, scout service, ingestion and Brief ranking code. It flagged the difference between full-history selection and earlier-game checks, and a possible missing-data denominator issue. It revised the plan after owner approval. This was a code and documentation review. It did not access the GRID feed or cache, rerun the study or conduct user sessions.

## What happened, from git history (9 to 13 December 2026)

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

**13 Dec, one integration commit.** Fair baselines, the later-games check, sequence analysis and Gate 5 (`src/preread/baselines.py`, `sequences.py`, `validation.py`, `scripts/gates/gate5_sequences.py`), the Brief and Audit views, a synthetic league generator, the judges' snapshot exporter, and the Option B Worker (`deploy/option-b/`) were written by several agents editing one working tree in parallel under the shared-checkout rules in `AGENTS.md`. Which agent wrote which file is not recorded, and nothing beyond the Junie work below is claimed for Junie. Junie (Sonnet 5.5) did three things on 13 Dec. Web integration: the Brief, Audit and evidence views read only the backend's `repeated` and `sequence.validated` flags, with no thresholds in the web app. Option B rehearsal and tests: the full `deploy/option-b/rehearse.sh` passed with no typecheck bypass, including 569 local synthetic requests, on a synthetic league, nothing hosted. Documents and a final consistency pass: test counts, the video script against the real screens, the stale looser Audit rule removed. The integration commit carries the Junie trailer.

**13 Dec, first deploy attempt (Junie).** A Junie session (Sonnet 5.5, task "Deploy Password-Protected Cloudflare Judge Preview") recorded the narrow owner exception in `AGENTS.md`, exported the real aggregate snapshot outside the repo, generated the judge password in a mode 600 file, rehearsed the real snapshot locally on R2 and committed `e110573` with a Junie trailer. It stopped there because R2 was not enabled on the Cloudflare account, so nothing was uploaded.

**13 Dec, judges' deploy on Workers KV.** After that, one Claude Code session (Sonnet 5.5, no subagents) replaced the R2 storage in `deploy/option-b/` with a private Workers KV layout (chunks, manifest, `active` pointer), rewrote the uploader, teardown and tests, rehearsed the synthetic league and then the real snapshot locally, and, after the owner's explicit instruction and the exception recorded in `AGENTS.md`, uploaded the snapshot (42 KV writes, each read back) and deployed the Worker to `workers.dev`. It ran the smoke test and a case check against the live site. The password was read from a mode 600 file on the owner's machine and never printed. The Sonnet 5.5 model also wrote the commit for this change.

## How Claude was used

- **Division of labour.** A project-level Claude session kept the plan and the owner's decisions and handed coding tasks to Claude Code sessions. The coding sessions read `AGENTS.md` first and followed it: push to `main`, no data in git, no em dashes, decisions in `designs.decisions.md`, a changelog entry per push.
- **Gates before building.** Before the UI went further, the feasibility gates were written as scripts and run on the real data (Gate 4, VOD, was closed and dropped by the owner; Gate 5 on baselines, later-games persistence and sequences came later). Results, including the ones that disappointed (Interpret at fixed round times, Landing for 17 of 23 abilities, no utility sequence testable on later games), are in `docs/gates/` and changed the product: Detect became the headline, Interpret became an evidence panel with a "no reliable tell" state, and no sequence claim is made.
- **Checks on the model's own work.** Claims were tested rather than trusted. Examples that changed the code: a shuffled-label check on Interpret; seeing that the Haven map outline had collapsed to a blob and tracing it to far-off sentinel positions in kill and damage rows; finding that the 1 Hz flag fired on Cloud9 GC and replacing "any cast" with "at least half of the casts"; correcting UI copy that said a placement "led to a hit on this site" when the data only supports "used in X of Y rounds". On 13 Dec the Lotus case was re-run and gave 42 of 76 rounds where the documents said 66 of 76, so every file was changed to the new figure and the old one is recorded as superseded in `docs/gates/lotus_case.md`. Gate 5 added a shuffled-site control for sequences (3 of 402 runs found anything).
- **Tests.** 99 Python tests and 75 web tests passed when independently verified on 13 Dec, all on synthetic fixtures, and the full Option B rehearsal script passed (13 Dec; it now exercises the KV path, with 28 Worker and staging tests). The licence rule is enforced by `scripts/check_no_data.sh`.
- **Privacy.** The data licence forbids uploading it. The data clone and the derived cache stayed on the owner's Mac; the only things that left it are code, aggregate reports and screenshots.
- **Opt-out.** AGENTS.md asks for the "do not train on or retain my inputs" setting in every AI tool. Checked on 21 Dec 2026: in Claude (Anthropic account privacy settings) "Help improve our AI models" is off, and in PyCharm "Send detailed code-related data" (Settings, Data Sharing) is unchecked, so JetBrains is not sent code-related data for model training from that IDE. I had not checked OpenAI Codex or opencode, so this repository does not claim anything for them.

## JetBrains tools

The hackathon is run with JetBrains, and AGENTS.md says to use JetBrains tools where practical and to record real use. The repository commits `.idea` (PyCharm project files, no workspace state) and `.junie/plans/replay-and-game-stats.md`, a plan written by Junie in session `session-261211-161656-rf5g` for the Replay & Stats tab. Five commits from 11 to 12 December carry a `Co-authored-by: Junie` trailer (table above). Per the owner, Junie was used for about two days of the build, and PyCharm was used many times for debugging. On 13 Dec Junie (Sonnet 5.5) was also used for the web integration, the Option B rehearsal and tests, and the documentation and consistency pass described above (the integration commit carries the trailer).

| Tool | Used? | What for | Evidence |
|---|---|---|---|
| PyCharm | Yes, repeatedly (owner's account) | Running the Python tests (`pytest in tests` run configuration) and debugging the pipeline | Committed `.idea` project files. The run configuration is in the local, untracked `workspace.xml`. Screenshots taken on 21 Dec 2026: [the pytest run in PyCharm](ai-showcase/pycharm-pytest-run.png) (115 of 137 tests passed when the screenshot was taken) and [Junie's panel in PyCharm](ai-showcase/junie-in-pycharm.png) on Gemini 4 Neon |
| WebStorm | No (owner's account) | | |
| Junie | Yes, about two days (11 to 12 Dec, mostly Gemini 4 Neon and GPT 6.2 Sol), plus 13 Dec integration work (Sonnet 5.5). 12 sessions, listed in [ai-showcase/junie-sessions.md](ai-showcase/junie-sessions.md) | Built the UI revamp, official minimaps and callouts, deployment guide, web CI, and the Replay & Stats tab, starting from its own written plan. On 13 Dec: web integration of the Brief and Audit on backend flags, the Option B rehearsal and tests, the submission documents and the final consistency pass | Five earlier commits and the 13 Dec integration commit with a Junie trailer; `.junie/plans/replay-and-game-stats.md` |

When you use one, add what you did and how it helped or did not, including what it got wrong. Commit the project folders (`.idea` run configurations, `.junie`) only if they hold no paths or secrets, and never any data.

## What we would tell another team

- Write the licence rule as a failing check, not as advice.
- Run the feasibility gates before the interface, and let a failed gate change the product.
- Ask the agent for the null test and the shuffled control, not only for the result.
- Write down in `AGENTS.md` what the agents may and may not do and use (licence rules, git rules, design rules). Every agent then follows the same rules every time, instead of you repeating them in each prompt.
