# Lotus case: Cloud9 GC attacking on Lotus

One team, one map, one side, run through the local scout endpoint (`GET /api/scout`). Aggregate counts and rates only. No game, round, series or team identifiers and no event references are printed or stored here.

## Scope and status

- Team: Cloud9 GC (Game Changers NA), 7 games on Lotus, 76 attacking rounds.
- This team is outside Gate 5's population (at least 8 games per team and map). Gate 5's pooled figures in `gate5_sequences.md` are not results for this team.
- Not a gate. It is one worked example of what the endpoint returns today, written so it can be re-run.
- Run on 13 Dec 2026, on the working tree at commit `bb0ca86` plus uncommitted changes (`scout.py`, `baselines.py`, `sequences.py`, `validation.py`). Cache: the local Parquet tables extracted on 11 Dec 2026 from the starter data. Rerun after any change to the matching rule or the cache.

## How to reproduce

From the repo root, with the cache built (`scripts/extract.py`) and `PREREAD_CACHE` and `STL_DATA_DIR` set as in the README. The script runs the API app in-process (no network port) and prints aggregates only.

```python
"""Aggregate-only run of the local /api/scout endpoint. Prints no team, game or round identifiers."""
import json
from collections import Counter

from fastapi.testclient import TestClient

from preread.evidence import wilson_interval
from preread.service import api

client = TestClient(api.app)  # in-process: same app as uvicorn, no network
teams = client.get("/api/teams", params={"map": "lotus", "league": "Game Changers NA"}).json()
team = next(t for t in teams if t["name"] == "Cloud9 GC")
resp = client.get("/api/scout", params={"team": team["id"], "map": "lotus", "side": "attack"})
assert resp.status_code == 200
ps = resp.json()["placements"]

summary = {
    "games on map": team["games"],
    "attack rounds": ps[0]["teamRounds"],
    "placements": len(ps),
    "distinctive": sum(p["distinctive"] for p in ps),
    "with later-games count": sum(p["heldOut"] is not None for p in ps),
    "repeated in later games": sum(p["repeated"] is True for p in ps),
    "not repeated in later games": sum(p["repeated"] is False for p in ps),
    "carrying a sequence": sum(p["sequence"] is not None for p in ps),
    "by ability": dict(Counter(p["abilityName"] for p in ps)),
}
print(json.dumps(summary, indent=1))

def rate(hits, rounds):
    return None if not rounds else round(hits / rounds, 4)

for p in ps:
    if p["ability"] != "toxic-screen":
        continue
    n = p["rounds"]
    base = {}
    for name in ("league", "eligible", "peer"):
        den = p["baselineRounds"][name]
        r = p[name + "Rate"]
        base[name] = {"hits": None if r is None else round(r * den), "rounds": den, "rate": None if r is None else round(r, 4)}
    h = p["heldOut"]
    out = {
        "placement": f'{p["agentName"]} {p["abilityName"]}',
        "rounds": f'{n} of {p["teamRounds"]}', "games": p["games"], "rate": round(p["teamRate"], 4),
        "range95": [round(v, 4) for v in p["interval"]], "reliability": p["reliability"],
        "before round start": p["buyPhase"], "landing": p["landing"],
        "baselines": base,
        "later games": None if h is None else {
            "hits": h["hits"], "rounds": h["rounds"], "games": h["games"], "rate": rate(h["hits"], h["rounds"]),
            "range95": [round(v, 4) for v in wilson_interval(h["hits"], h["rounds"])]},
        "distinctive": p["distinctive"], "repeated": p["repeated"], "sequence": p["sequence"] is not None,
    }
    print(json.dumps(out, indent=1))
```

Save it outside the repo (or run it from a shell heredoc) and run `PYTHONPATH=src .venv/bin/python <file>`. The endpoint response also carries coordinates and round references; the script does not print them.

## Result: the whole brief

| Measure | Value |
|---|---|
| Attacking rounds / games | 76 / 7 |
| Placements returned | 18 |
| Distinctive (team range above the strictest baseline) | 13 of 18 |
| With a later-games count | 12 of 18 |
| Repeated in later games (lower end of later range above the strictest baseline) | 7 |
| Counted in later games but not repeated | 5 |
| Carrying a sequence | 0 of 18 |
| By ability | Dark Cover 11, Razorvine 3, Haunt 2, Toxic Screen 1, Arc Rose 1 |

Most of the 18 are Omen Dark Cover variants. Several of those are near each other and are separate rows only because the spot and aim differ by more than the match tolerance (150 cm, 4 degrees).

## Result: the headline placement (rank 1)

Viper Toxic Screen, same spot and aim. Aim only: the data gives where it was cast and aimed, not where it landed.

| Measure | Hits | Rounds | Rate | 95% range |
|---|---|---|---|---|
| This team, all 7 games | 42 | 76 | 55.3% | 44.1% to 65.9% |
| Later games only (the last 2 of 7) | 10 | 20 | 50.0% | 29.9% to 70.1% |
| League baseline: all other teams, this map and side | 149 | 6,933 | 2.1% | |
| Agent-eligible baseline: other teams that had the agent (or the ability) in that game | 149 | 3,201 | 4.7% | |
| Same-event peer baseline: agent-eligible, same competitions as this team | 0 | 33 | 0.0% | |

Flags returned by the endpoint: reliability "reliable" (7 games), placed before the round clock starts (median cast time is negative), distinctive yes, repeated in later games yes, sequence none.

How it was found: discovery on the earlier 5 games, count only on the later 2 games (chronological split, about a third of games held back). The later range's lower end (29.9%) is above the strictest baseline (4.7%), which is what "repeated" means here.

## What this supports

- This team put the same Viper smoke wall from the same spot and aim in 42 of 76 attacking rounds on Lotus, in all 7 games, with most casts before the round clock starts.
- Teams that had a Viper did it in 4.7% of rounds, so 55.3% is about 12 times as often. Counted the same way, with the same match rule, for the team and the baselines.
- It showed up again in the later games: 10 of 20 rounds.

## What this does not support

- The same-event peer baseline is thin: 33 rounds. 0 of 33 is consistent with a rate up to about 10%, so it neither adds to nor weakens the agent-eligible comparison. The comparison rests on the agent-eligible baseline (3,201 rounds).
- The later check is 2 games and 20 rounds, from one team. Rounds within a game are not independent. The range is wide (29.9% to 70.1%).
- It says nothing about where the attack goes. No placement carries a sequence, so there is no sequence evidence for this team, and none is claimed. Gate 5 found no sequence that could be tested on later games (0 validated, 0 tested and not confirmed, 11 not testable; `gate5_sequences.md`).
- It is not a prediction, and not a statement that opponents can exploit it. It is repetition, measured against how often others do the same.
- Seven games is below Gate 5's minimum of 8, so Gate 5's null control and persistence rates do not cover this team.
- 18 placements were returned; the headline is the endpoint's rank 1 (largest gap between the team's rate and the strictest baseline), set by code, not picked by hand for this write-up. The other 17 are not claimed here.
- No coach or analyst has reviewed this.

## Earlier figure superseded

`README.md` and `docs/METHODOLOGY.md` (and the screenshot `docs/screens/scout-cloud9gc-lotus.png`) give this habit as 66 of 76 rounds (87%, range 77% to 93%), with 17 placements. The current endpoint returns 42 of 76 (55.3%) and 18 placements. The denominator is the same (76 rounds, 7 games). The cause of the difference was not investigated here; the current figure uses one match rule (150 cm, 4 degrees, slow casts only) for the team and the baselines. The league baseline is unchanged at about 2%. Until those files are updated, cite this file's numbers.

For reference, the team cast Toxic Screen in all 76 attacking rounds (one cast per round), 68 of them nearly stationary. The 42 are the casts at one spot and aim.
