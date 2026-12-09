# PreRead

*What their utility gives away, before the execute.*

VALORANT / Game Changers tactical scouting tool for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026 (Category 1). Status: planning. See [docs/PLAN.md](docs/PLAN.md).

## Data

The GRID data is licensed for the hackathon only and must never be committed here. Clone the official starter repo next to this one and point `STL_DATA_DIR` at it (default `../stl-hackathon-2026-grid-starter`). Derived data goes to an ignored cache directory.

## Develop

```
pip install -e ".[dev]"
pytest
bash scripts/check_no_data.sh   # run before every push
```

Agent and contributor rules are in [AGENTS.md](AGENTS.md).
