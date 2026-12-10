"""Turn the extracted cast and round tables into the placements a coach sees.

Input tables follow scripts/extract.py. Output is plain dicts, matching web/src/data.ts.
Every placement carries the rounds behind it, and a league baseline: how often OTHER teams
cast the same ability from the same spot and aim. That separates a rehearsed placement from a
spot everyone uses.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from preread.detect.placements import DetectParams, find_placements
from preread.evidence import compare, evidence_for_placement, reliability_for
from preread.model import Cast

SIDE_NAMES = {"attack": "attacker", "defense": "defender"}


def _casts_for_map(casts: pd.DataFrame, rounds: pd.DataFrame, map_name: str) -> pd.DataFrame:
    keys = rounds.loc[rounds["map"] == map_name, ["series_id", "game_id"]].drop_duplicates()
    return casts.merge(keys, on=["series_id", "game_id"], how="inner")


def _to_cast(r: Any, side: str) -> Cast:
    return Cast(
        series_id=str(r.series_id), game_id=str(r.game_id), round_no=int(r.round_no), team_id=str(r.team_id),
        player_id=str(r.player_id), agent=str(r.agent), ability=str(r.ability), side=side,
        clock_ms=int(r.t_ms), x=float(r.x), y=float(r.y), aim_x=float(r.vx_view), aim_y=float(r.vy_view),
        aim_z=float(r.vz_view), speed=float(r.speed), quality=str(r.quality), in_grid=bool(r.in_grid), low_rate=bool(getattr(r, "lowrate", False)),
    )


def league_rate(others: pd.DataFrame, rounds_other: int, ability: str, x: float, y: float,
                aim: tuple[float, float, float], p: DetectParams) -> float | None:
    """Share of other teams' rounds (same map and side) with a slow cast of this ability here."""
    if rounds_other <= 0:
        return None
    sub = others[(others["ability"] == ability) & (others["quality"] == "ok") & (others["speed"] <= p.max_speed)]
    if sub.empty:
        return 0.0
    near = np.hypot(sub["x"].to_numpy() - x, sub["y"].to_numpy() - y) <= p.pos_eps
    dot = sub["vx_view"].to_numpy() * aim[0] + sub["vy_view"].to_numpy() * aim[1] + sub["vz_view"].to_numpy() * aim[2]
    ang = np.degrees(np.arccos(np.clip(dot, -1.0, 1.0)))
    hit = sub[near & (ang <= p.aim_eps_deg)]
    rounds_hit = hit[["series_id", "game_id", "round_no"]].drop_duplicates().shape[0]
    return rounds_hit / rounds_other


def scout(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str, side: str,
          params: DetectParams | None = None, landing_ok: frozenset[str] = frozenset()) -> list[dict]:
    """Rehearsed placements for one team, map and side, with evidence."""
    params = params or DetectParams()
    raw_side = SIDE_NAMES[side]
    on_map = _casts_for_map(casts, rounds, map_name)
    on_side = on_map[on_map["side"] == raw_side]
    mine = on_side[on_side["team_id"] == team_id]
    others = on_side[on_side["team_id"] != team_id]
    rmap = rounds[rounds["map"] == map_name]
    col = "attacker" if side == "attack" else "defender"
    team_rounds = rmap[rmap[col] == team_id][["series_id", "game_id", "round_no"]].drop_duplicates().shape[0]
    other_rounds = rmap[rmap[col] != team_id][["series_id", "game_id", "round_no"]].drop_duplicates().shape[0]

    out: list[dict] = []
    for pl in find_placements([_to_cast(r, side) for r in mine.itertuples()], params):
        league = league_rate(others, other_rounds, pl.ability, pl.x, pl.y, (pl.aim_x, pl.aim_y, pl.aim_z), params)
        cmp_ = compare(pl.n_rounds, team_rounds, league) if team_rounds else None
        low = sum(c.low_rate for c in pl.casts) * 2 >= len(pl.casts)  # most of its casts come from the 1 Hz feed
        ev = evidence_for_placement(pl, cmp_, low_rate_source=low)
        times = sorted(c.clock_ms for c in pl.casts)
        out.append({
            "ability": pl.ability, "agent": pl.casts[0].agent, "side": side,
            "x": pl.x, "y": pl.y, "aim": [pl.aim_x, pl.aim_y, pl.aim_z],
            "casts": ev.n_casts, "games": ev.n_games, "rounds": ev.n_rounds,
            "reliability": reliability_for(ev.n_games).value,
            "buyPhase": times[len(times) // 2] < 0,
            "landing": "estimated" if pl.ability in landing_ok else "aim only",
            "teamRounds": team_rounds, "teamRate": (pl.n_rounds / team_rounds) if team_rounds else None,
            "leagueRate": league,
            "interval": [cmp_.low, cmp_.high] if cmp_ else None,
            "distinctive": bool(cmp_ and league is not None and cmp_.low > league),
            "lowRateSource": ev.low_rate_source,
            "rounds_refs": [{"series": r.series_id, "game": r.game_id, "round": r.round_no, "clockMs": r.clock_ms}
                            for r in ev.rounds],
        })
    # most distinctive first: rehearsed and rarely used by the league
    out.sort(key=lambda d: (-(d["teamRate"] or 0) + (d["leagueRate"] or 0), -d["games"]))
    for i, d in enumerate(out, 1):
        d["id"] = i
    return out


def coordinates_to_unit(placements: list[dict], bounds: tuple[float, float, float, float]) -> list[dict]:
    """Add 0..100 map coordinates from the playable-area bounds (xmin, xmax, ymin, ymax) in cm."""
    xmin, xmax, ymin, ymax = bounds
    for d in placements:
        d["mx"] = 100 * (d["x"] - xmin) / (xmax - xmin) if xmax > xmin else 50.0
        d["my"] = 100 * (1 - (d["y"] - ymin) / (ymax - ymin)) if ymax > ymin else 50.0
        if not math.isfinite(d["mx"] + d["my"]):
            d["mx"] = d["my"] = 50.0
    return placements
