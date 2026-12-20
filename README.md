# PreRead

**If Cloud9 were scouting Cloud9, what would stand out?**

PreRead helps VALORANT coaches decide which plays to review first. It compares a team's recurring setups with other teams that could make the same play, then checks if the habit continued in later games.

**Video (2:54):** https://youtu.be/NAYzRRuxVSY · **Public demo, invented matches:** https://preread-ilg.pages.dev · **Method:** [docs/METHODOLOGY.md](docs/METHODOLOGY.md) · **AI and JetBrains evidence:** [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md)

Start in the public demo. **Scout opponent** opens the Brief for a team, map and side: up to three repeated setups on a map, each with its counts, a plausible range, how often other teams do the same thing and the rounds to watch. **Audit Cloud9** turns the same evidence on Cloud9: what could an opponent read about us. `/?mode=mirror` opens the Audit directly. The invented example has 18 Viper wall setups in 36 rounds. The historical case below uses real data and predates the preview's evidence audit.

Open **Guide** for direct links to each available view. Choose **Scout opponent** then **Patterns** to start with a map and side. Optionally select multiple teams, tournament events and games in the filter bar. The table pools matching rounds. Patterns counts recorded ability use at any position once per round. The Brief and All placements look for repeated positions and aim. Use `VITE_REAL_ONLY=1` when building or running the local frontend to disable synthetic fallback while keeping replays enabled.

The default screen is the Brief: up to three habits for a team, map and side, each with its counts, a range, the comparison with other teams and a short list of rounds to watch. In Mirror mode the same data becomes the Audit: for each setup, two separate verdicts, "do you repeat it" and "does it show the site".

Method and limits: [docs/METHODOLOGY.md](docs/METHODOLOGY.md). Plan: [docs/PLAN.md](docs/PLAN.md). Deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Gate results: [docs/gates/SUMMARY.md](docs/gates/SUMMARY.md). Decisions: [designs.decisions.md](designs.decisions.md). Submission text: [docs/DEVPOST.md](docs/DEVPOST.md). Video script: [docs/VIDEO_SCRIPT.md](docs/VIDEO_SCRIPT.md). AI and tooling: [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md) and [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md).

## One investigation: Cloud9 Game Changers on Lotus

The demo follows one team, one map, one side, the way an analyst would. The figures below come from a local run on 13 Dec 2026, written up with its reproduction script in [docs/gates/lotus_case.md](docs/gates/lotus_case.md). Cite that file, not this summary.

1. **Read the brief.** What does the team repeat? The Viper puts the same smoke wall from the same spot and aim in 42 of 76 attack rounds across 7 games (55.3 percent, range 44.1 to 65.9 percent), mostly placed before the round clock starts.
2. **Compare with peers.** Is that a habit, or the spot everyone uses? All other teams on this map and side do it in 2.1 percent of rounds, and teams that had a Viper in 4.7 percent (149 of 3,201 rounds). Teams from the same competitions did it in 0 of 33 rounds, too few to lean on. Popular spots are hidden by default.
3. **Check it in later matches.** Habits are found in the earlier 5 games and counted in the last 2. Here it appears in 10 of 20 rounds (range 29.9 to 70.1 percent), above the 4.7 percent comparison. Two games and 20 rounds is a small check, and it is one team.
4. **Separate repetition from destination.** Repetition evidence says "they do this". Destination evidence says "after this setup the attack goes to this site more often than in the team's other rounds", and counts as confirmed only when it holds on later games. For Cloud9 GC on Lotus no placement carries a sequence (0 of 18), so no destination claim is made for this team.
5. **Turn it on yourselves.** Mirror shows the same evidence the way an opponent would read it about Cloud9, with the repetition and destination verdicts side by side.
6. **Open the rounds.** Every number links to the rounds behind it, which open in a 2D replay on a local build with the data. The public demo shows a synthetic replay and the judges' build shows none (see Try it).

## What is built

| Capability | What it answers | Status |
|---|---|---|
| Rehearsed placements | What does this team repeat, from where, in how many rounds and games | Built |
| Fair baselines | How often do others do the same: league, agent-eligible and same-competition rates. A placement must beat the strictest | Built |
| Later-match check | Habits found in earlier games, counted in later games | Built |
| Brief | Up to three habits per team, map and side, with counts, ranges and rounds to watch | Built |
| Audit (Mirror on Cloud9) | Compare repetition and later evidence, with site detail only where supported | Built |
| Last 10 to 20 seconds | What appeared before an attack reached a site, checked on held-out games, with a "No reliable tell" state | Built |
| Change Radar | What a team started or stopped doing between two splits, with a "Window too thin" warning | Built |
| Replay & Stats | 2D replay of a round and match scoreboards, opened from any round list | Built |
| Sequence analysis | Order of utility before the planted site, tested on earlier games, checked on later games | Built, no validated result (below) |
| Judges' build (Option B) | Password-gated snapshot of aggregates for selected games | **Deployed** (password-gated Worker, private Workers KV, aggregates only, no replay). URL and password are in the Devpost judge-only field |

Sequence analysis: on all 134 team and map pairs with at least 8 games, 11 sequences passed the multiple-test correction and none had enough later rounds to test (0 confirmed, 0 not confirmed, 11 not testable). Nothing here claims a validated sequence. Details: [docs/gates/gate5_sequences.md](docs/gates/gate5_sequences.md).

The same gate found that the fairer baselines cut "distinctive" placements from 79 to 62 percent, and that 38 percent of placements with a later-games count were seen again, 17 percent clearing every baseline.

## What it cannot tell you

Cast position, not where the utility lands (landing is estimated for 6 abilities only). 1 Hz positions for VCT 2025. Sites are numbered, not named, in the data. Most teams have few games per map: Cloud9 GC has 7 on Lotus, below the 8-game minimum of the Gate 5 checks, so those rates are not results for it, and the later-games check for its habit is 2 games. The last 10 to 20 seconds panel is evidence from past rounds, not a live warning. There is no VOD sync. PreRead gives evidence, not advice on what to do about it.

## Screens

Synthetic preview, with invented matches throughout. The judges' build shows the same screens with real aggregates.

**Brief.** The setups a team repeats, with counts and the comparison with other teams.
![Opponent brief](docs/screens/brief.png)

**Rounds to watch.** Every number opens the rounds behind it.
![Rounds for review](docs/screens/rounds.png)

**Evidence.** Casts, rounds, games, a plausible range and the baselines.
![Evidence behind a finding](docs/screens/evidence.png)

**Audit Cloud9.** The same evidence pointed at Cloud9.
![Cloud9 audit](docs/screens/mirror.png)

**Before site hits.** What showed up before attacks, checked on games the model never saw.
![Before site hits](docs/screens/before-site-hits.png)

**Patterns.** Which abilities show up most, for any map, side, teams, events and games.
![Patterns](docs/screens/patterns.png)

## Try it

### Public demo, synthetic data

https://preread-ilg.pages.dev shows labelled synthetic numbers and a synthetic replay, only to demonstrate the layout. Every screen carries a "Synthetic demo data" badge. It contains no GRID data.

### Judges' build

Option B in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) is **deployed** for judging (13 Dec 2026). A Cloudflare Worker (`deploy/option-b/`) gates the whole site behind a password and answers `/api/*` from a private Workers KV namespace holding a precomputed snapshot of aggregates for selected teams and maps (`scripts/export_aggregates.py`, selection in `deploy/option-b/selection.toml`). The web app is built with `VITE_JUDGE=1`. It has **no replay frames and no synthetic fallback**: a request outside the snapshot shows an error, never invented numbers or a synthetic replay. The full path (export, verify, chunked local KV, local Worker, smoke test) is rehearsed on a synthetic league with `deploy/option-b/rehearse.sh`. The hosted snapshot was authorised by a narrow owner exception to the no-upload rule in `AGENTS.md` and is deleted when winners are announced. Credentials appear only in the Devpost judge-only testing field, never in this repository.

### No data needed, locally

```
cd web
pnpm install
pnpm demo        # http://localhost:5173, every screen shows a "Synthetic demo data" badge
```

`pnpm test` includes a check that every view falls back to synthetic data when the API is unreachable. That fallback exists in the public demo only: the judges' build refuses synthetic data.

### Real data (clean machine)

Requirements: Python 3.12 or newer, Node 20 or newer, about 300 MB of free disk for the cache.

```
git clone <this repo> preread && cd preread
git clone <official starter repo> ../stl-hackathon-2026-grid-starter   # licensed data, stays outside this repo

python -m venv .venv && . .venv/bin/activate
pip install -e ".[dev,serve,analysis]"

export STL_DATA_DIR=../stl-hackathon-2026-grid-starter   # default if unset
export PREREAD_CACHE=~/.cache/preread                    # default if unset

python scripts/extract.py        # once, writes Parquet tables to the cache
uvicorn preread.service.api:app --port 8000

# second terminal
cd web && pnpm install && pnpm dev                      # http://localhost:5173
```

| Command | What it does |
|---|---|
| `pytest` | Python tests, 137 at submission (synthetic fixtures only) |
| `ruff check .` | Lint |
| `cd web && pnpm test` | Web tests, 228 at submission, including the no-data demo check |
| `cd web && pnpm build` | Type-check and bundle |
| `bash scripts/check_no_data.sh` | Fails if data or derived data is tracked or staged. Run before every push |
| `python scripts/gates/gate1_interpret.py` and the other gate scripts | Re-run the feasibility gates (needs the cache) |
| `bash deploy/option-b/rehearse.sh` | Rehearse the judges' build end to end on a synthetic league (nothing is uploaded) |

Environment variables: `STL_DATA_DIR` (data clone), `PREREAD_CACHE` (derived tables), `VITE_DEMO=1` (what `pnpm demo` sets), `VITE_JUDGE=1` (judges' build, set by `pnpm build:judge`).

## Usability checks

No analyst or non-player session has been recorded. Follow the [two separate tasks](docs/FOCUS_PLAN.md#4-work-in-order) using only the public synthetic demo and already public aggregates. Record help needed, mistaken conclusions and the resulting scouting note. Never share judge credentials with participants.

## Data licence

The GRID data is licensed for the hackathon only. It is never committed, uploaded or mirrored: the clone and the cache stay on your machine, and `scripts/check_no_data.sh` (also run in CI) fails if a data or derived file is tracked. Tests use synthetic fixtures. Only code, aggregate reports and screenshots with aggregate counts are committed. The public demo uses a synthetic replay. The public video shows aggregate counts from the judges' build and no replay frames. The judges' build, once deployed, serves aggregates only and no replay. No Riot art is committed; official minimaps and agent art load live from `valorant-api.com` in the browser.

## JetBrains tooling

JetBrains tools used: PyCharm (debugging) and the Junie AI agent (UI revamp, minimaps, deployment guide, web CI, Replay & Stats tab). Evidence: committed `.idea/`, `.junie/plans/replay-and-game-stats.md` and seven commits with a Junie trailer. Details in [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) and [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md).

## Legal

PreRead is an independent hackathon project. It is not endorsed by, affiliated with or sponsored by Riot Games, Cloud9, GRID or JetBrains. VALORANT and Riot Games are trademarks of Riot Games, Inc.

Agent and contributor rules are in [AGENTS.md](AGENTS.md). Licence: MIT.
