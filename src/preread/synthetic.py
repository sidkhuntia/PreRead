"""Synthetic league for tests and local rehearsals of the judges' deployment. Contains no GRID data.

`write_cache(dir)` writes the same Parquet tables scripts/extract.py produces (casts, rounds,
player_games, team_meta, series_events) for a made-up league: Cloud9 teams in a Game Changers and a
VCT league, rivals, an unrelated league and an unselected map. Team and player names say
"(synthetic)" so nothing here can be mistaken for real data.

    uv run python -m preread.synthetic --out /path/to/cache
"""
from __future__ import annotations

import argparse
import math
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

GC = "Game Changers NA"
VCT = "VCT Americas"
EU = "Challengers EU"
GC_EVENTS = [(f"{GC} - Split {i} 2026", f"2026-0{2 * i}-01") for i in (1, 2, 3)]
VCT_EVENTS = [(f"{VCT} - Stage 1 2025", "2025-03-01"), (f"{VCT} - Stage 2 2025", "2025-07-01")]
EU_EVENTS = [(f"{EU} - Split 1 2026", "2026-03-01")]

# id, display name, events
TEAMS = [
    ("gc-c9", "Cloud9 GC (synthetic)", [e for e, _ in GC_EVENTS]),
    ("gc-alpha", "Alpha (synthetic)", [e for e, _ in GC_EVENTS]),
    ("gc-bravo", "Bravo (synthetic)", [e for e, _ in GC_EVENTS]),
    ("gc-charlie", "Charlie (synthetic)", [e for e, _ in GC_EVENTS]),
    ("gc-delta", "Delta (synthetic)", [e for e, _ in GC_EVENTS]),
    ("gc-zulu", "Zulu (synthetic)", [e for e, _ in GC_EVENTS]),
    ("vct-c9", "Cloud9 VCT (synthetic)", [e for e, _ in VCT_EVENTS]),
    ("vct-echo", "Echo (synthetic)", [e for e, _ in VCT_EVENTS]),
    ("vct-fox", "Foxtrot (synthetic)", [e for e, _ in VCT_EVENTS]),
    ("vct-golf", "Golf (synthetic)", [e for e, _ in VCT_EVENTS]),
    ("eu-hotel", "Hotel (synthetic)", [e for e, _ in EU_EVENTS]),
    ("eu-india", "India (synthetic)", [e for e, _ in EU_EVENTS]),
]

# (league events, pairs, maps per pair index, lowrate)
_GC_PAIRS = [("gc-c9", "gc-alpha"), ("gc-c9", "gc-bravo"), ("gc-charlie", "gc-delta"),
             ("gc-alpha", "gc-bravo"), ("gc-zulu", "gc-delta"), ("gc-c9", "gc-charlie")]
_VCT_PAIRS = [("vct-c9", "vct-echo"), ("vct-c9", "vct-fox"), ("vct-echo", "vct-fox"), ("vct-golf", "vct-echo")]
_SCHEDULE = [(GC_EVENTS, _GC_PAIRS, False), (VCT_EVENTS, _VCT_PAIRS, True), (EU_EVENTS, [("eu-hotel", "eu-india")], False)]
ABILITIES = [("viper", "toxic-screen"), ("killjoy", "trapwire"), ("sage", "barrier-orb"), ("omen", "dark-cover"),
             ("sova", "recon-bolt"), ("cypher", "cyber-cage")]
COMMON = ("sova", "recon-bolt", 0.0, 0.0)  # a spot every team uses, so the league rate is not zero


def _ms(day: str, plus_minutes: int = 0) -> int:
    dt = datetime.fromisoformat(day).replace(tzinfo=UTC)
    return int(dt.timestamp() * 1000) + plus_minutes * 60_000


def _spots(team_idx: int, window: int) -> list[tuple[str, str, float, float, float]]:
    """Rehearsed spots of a team in window 1, 2 or 3: A in 1, A and B in 2, B in 3 (new then dropped)."""
    agent, ability = ABILITIES[team_idx % len(ABILITIES)]
    agent_b, ability_b = ABILITIES[(team_idx + 1) % len(ABILITIES)]
    theta = math.radians(15 * team_idx)
    a = (agent, ability, 1000.0 + 600 * team_idx, 2000.0, theta)
    b = (agent_b, ability_b, -1500.0 - 400 * team_idx, 3500.0, theta + math.radians(90))
    return {1: [a], 2: [a, b], 3: [b]}[min(window, 3)]


def build_tables() -> dict[str, pd.DataFrame]:
    rounds, casts, players, series = [], [], [], []
    team_index = {t[0]: i for i, t in enumerate(TEAMS)}
    names = {t[0]: t[1] for t in TEAMS}
    n_series = 0
    for events, pairs, lowrate in _SCHEDULE:
        for window, (event, day) in enumerate(events, 1):
            for pair_no, (ta, tb) in enumerate(pairs):
                n_series += 1
                sid = f"synth-s{n_series:03d}"
                series.append({"series_id": sid, "event": event, "start": f"{day}T18:00:00Z"})
                maps = ["lotus", "haven"] + (["ascent"] if (ta, tb) == ("gc-c9", "gc-alpha") else [])
                for g, map_name in enumerate(maps):
                    gid = f"{sid}-g{g + 1}"
                    base = _ms(day, 60 * (pair_no * 4 + g))
                    wins = {ta: 0, tb: 0}
                    for rn in range(1, 9):
                        att, dfn = (ta, tb) if rn <= 4 else (tb, ta)
                        winner = att if (rn + pair_no + g) % 2 == 0 else dfn
                        wins[winner] += 1
                        start = base + rn * 120_000
                        rounds.append({
                            "series_id": sid, "game_id": gid, "round_no": rn, "map": map_name,
                            "start_ts": start, "freeze_end_ts": start + 10_000, "end_ts": start + 80_000,
                            "winner": winner, "attacker": att, "defender": dfn,
                            "plant_ts": None, "plant_x": None, "plant_y": None, "plant_player": None,
                            "defuse_ts": None,
                        })
                        for team, side in ((att, "attacker"), (dfn, "defender")):
                            idx = team_index[team]
                            spots = [(*s,) for s in _spots(idx, window)] + [(*COMMON[:2], 5000.0 + 10 * idx, 5000.0, COMMON[2])]
                            for agent, ability, x, y, theta in spots:
                                casts.append({
                                    "series_id": sid, "game_id": gid, "round_no": rn, "team_id": team,
                                    "player_id": f"{team}-p1", "agent": agent, "ability": ability, "side": side,
                                    "t_ms": 3000, "ts": start + 13_000, "x": x, "y": y,
                                    "vx_view": math.cos(theta), "vy_view": math.sin(theta), "vz_view": 0.0,
                                    "speed": 0.0, "quality": "ok", "in_grid": True, "lowrate": lowrate,
                                })
                    for team, other in ((ta, tb), (tb, ta)):
                        for p in (1, 2):
                            players.append({
                                "series_id": sid, "game_id": gid, "map": map_name, "event": event,
                                "started_at": f"{day}T18:00:00Z", "team_id": team, "team_name": names[team],
                                "team_score": wins[team], "opponent_score": wins[other], "won": wins[team] > wins[other],
                                "player_id": f"{team}-p{p}", "player_name": f"Player {team}-{p} (synthetic)",
                                "agent": ABILITIES[(team_index[team] + p) % len(ABILITIES)][0],
                                "kills": 10 + p, "deaths": 8, "assists": 3, "damage_dealt": 1500 + 100 * p,
                                "headshots": 4, "first_kills": p, "casts": 20, "rounds_played": 8,
                            })
    meta = pd.DataFrame([{"team_id": t, "name": n, "events": ev} for t, n, ev in TEAMS])
    return {
        "casts": pd.DataFrame(casts), "rounds": pd.DataFrame(rounds), "player_games": pd.DataFrame(players),
        "team_meta": meta, "series_events": pd.DataFrame(series),
    }


def write_cache(out: Path) -> Path:
    """Write the synthetic tables as Parquet into `out` (a stand-in for PREREAD_CACHE)."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for name, df in build_tables().items():
        df.to_parquet(out / f"{name}.parquet", index=False)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description="Write a synthetic PREREAD_CACHE (no real data).")
    ap.add_argument("--out", required=True, type=Path)
    args = ap.parse_args()
    print(f"wrote synthetic cache to {write_cache(args.out)}")


if __name__ == "__main__":
    main()
