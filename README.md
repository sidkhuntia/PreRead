# PreRead

*What their utility gives away, before the execute.*

VALORANT / Game Changers scouting tool for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026 (Category 1). It shows which of an opponent's utility placements are rehearsed (and rarely used by other teams), what appeared in past rounds before a site was attacked, what changed between two splits, and what an opponent can read about Cloud9. Every number shows counts, a league comparison and the rounds behind it.

Method and limits: [docs/METHODOLOGY.md](docs/METHODOLOGY.md). Plan: [docs/PLAN.md](docs/PLAN.md). Deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Gate results: [docs/gates/SUMMARY.md](docs/gates/SUMMARY.md). Decisions: [designs.decisions.md](designs.decisions.md). AI and tooling: [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md) and [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md).

## Screens

Aggregate counts only.

| View | Screenshot |
|---|---|
| Rehearsed placements, Cloud9 GC, Lotus attack | ![Scout](docs/screens/scout-cloud9gc-lotus.png) |
| What appeared in the last 10 to 20 seconds | ![Window](docs/screens/window-cloud9gc-lotus.png) |
| Change Radar, Ghost Gaming, Haven attack | ![Radar](docs/screens/radar-ghost-haven.png) |
| Mirror on Cloud9 (VCT 2025, 1 Hz positions) | ![Mirror](docs/screens/mirror-cloud9-vct-lotus.png) |

## Live demo

Public demo with labelled synthetic data only: https://preread-ilg.pages.dev (the judges' build with real aggregates is described in the Devpost testing instructions).

## Try it without the data

No data, no API, no Python needed. This shows labelled synthetic numbers, only to demonstrate the layout.

```
cd web
pnpm install
pnpm demo        # http://localhost:5173, every screen shows a "Synthetic demo data" badge
```

`pnpm test` includes a check that every view falls back to synthetic data when the API is unreachable. A web CI job for it is in `docs/ci-web-job.yml.example`.

## Run with the real data (clean machine)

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
| `pytest` | Python tests (synthetic fixtures only) |
| `ruff check .` | Lint |
| `cd web && pnpm test` | Web tests, including the no-data demo check |
| `cd web && pnpm build` | Type-check and bundle |
| `bash scripts/check_no_data.sh` | Fails if data or derived data is tracked or staged. Run before every push |
| `python scripts/gates/gate1_interpret.py` and the other gate scripts | Re-run the feasibility gates (needs the cache) |

Environment variables: `STL_DATA_DIR` (data clone), `PREREAD_CACHE` (derived tables), `VITE_DEMO=1` (what `pnpm demo` sets).

## Data licence

The GRID data is licensed for the hackathon only. It is never committed, uploaded or mirrored: the clone and the cache stay on your machine, and `scripts/check_no_data.sh` (also run in CI) fails if a data or derived file is tracked. Tests use synthetic fixtures. Only code, aggregate reports and screenshots with aggregate counts are committed. No Riot art is shipped; map outlines are rebuilt from player positions.

## JetBrains tooling

See [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) for what was used and how. JetBrains tools used: PyCharm (debugging) and the Junie AI agent (UI revamp, minimaps, deployment guide, Replay & Stats tab). Evidence: committed `.idea/`, `.junie/plans/` and five commits with a Junie trailer.

## Legal

PreRead is an independent hackathon project. It is not endorsed by, affiliated with or sponsored by Riot Games, Cloud9, GRID or JetBrains. VALORANT and Riot Games are trademarks of Riot Games, Inc.

Agent and contributor rules are in [AGENTS.md](AGENTS.md). Licence: MIT.
