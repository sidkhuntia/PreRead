"""Change Radar: which rehearsed placements are new or dropped between two windows of games.

Presence and absence only. We detect a team's rehearsed placements in each window (same detector as
the scout view), then count, for every placement found in either window, how many of the team's
rounds in BOTH windows contain a matching cast (same ability, within the position and aim tolerance,
nearly stationary). A placement is new when it is rehearsed in the current window and never appears
in the reference window, and dropped for the reverse. Counts and Wilson intervals are shown for both
windows, and windows with few rounds are flagged as too thin.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from preread.detect.placements import DetectParams, find_placements
from preread.evidence import wilson_interval
from preread.service.scout import SIDE_NAMES, _to_cast

MIN_WINDOW_ROUNDS = 40
MIN_WINDOW_GAMES = 3


def _rounds_of(rounds: pd.DataFrame, series: set[str], team: str, map_name: str, col: str) -> pd.DataFrame:
    r = rounds[(rounds["map"] == map_name) & rounds["series_id"].isin(series) & (rounds[col] == team)]
    return r[["series_id", "game_id", "round_no"]].drop_duplicates()


def _team_casts(casts: pd.DataFrame, rr: pd.DataFrame, team: str, raw_side: str) -> pd.DataFrame:
    c = casts.merge(rr, on=["series_id", "game_id", "round_no"], how="inner")
    return c[(c["team_id"] == team) & (c["side"] == raw_side)]


def _matches(c: pd.DataFrame, ability: str, x: float, y: float, aim: tuple[float, float, float],
             p: DetectParams) -> pd.DataFrame:
    sub = c[(c["ability"] == ability) & (c["quality"] == "ok") & (c["speed"] <= p.max_speed)]
    if sub.empty:
        return sub
    near = np.hypot(sub["x"].to_numpy() - x, sub["y"].to_numpy() - y) <= p.pos_eps
    dot = sub["vx_view"].to_numpy() * aim[0] + sub["vy_view"].to_numpy() * aim[1] + sub["vz_view"].to_numpy() * aim[2]
    ang = np.degrees(np.arccos(np.clip(dot, -1.0, 1.0)))
    return sub[near & (ang <= p.aim_eps_deg)]


def _window_count(c: pd.DataFrame, n_rounds: int, pl, p: DetectParams) -> dict:
    hit = _matches(c, pl.ability, pl.x, pl.y, (pl.aim_x, pl.aim_y, pl.aim_z), p)
    rounds_hit = hit[["series_id", "game_id", "round_no"]].drop_duplicates().shape[0]
    games = hit["game_id"].nunique()
    lo, hi = wilson_interval(rounds_hit, n_rounds) if n_rounds else (0.0, 0.0)
    return {"rounds": int(rounds_hit), "games": int(games), "casts": len(hit), "teamRounds": int(n_rounds),
            "rate": (rounds_hit / n_rounds) if n_rounds else None, "interval": [lo, hi] if n_rounds else None}


def _window_info(rr: pd.DataFrame) -> dict:
    n_games = rr["game_id"].nunique()
    thin = len(rr) < MIN_WINDOW_ROUNDS or n_games < MIN_WINDOW_GAMES
    return {"rounds": len(rr), "games": int(n_games), "thin": bool(thin)}


def radar(casts: pd.DataFrame, rounds: pd.DataFrame, team: str, map_name: str, side: str,
          ref_series: set[str], cur_series: set[str], params: DetectParams | None = None) -> dict:
    params = params or DetectParams()
    col = "attacker" if side == "attack" else "defender"
    raw_side = SIDE_NAMES[side]
    rr_ref = _rounds_of(rounds, ref_series, team, map_name, col)
    rr_cur = _rounds_of(rounds, cur_series, team, map_name, col)
    if rr_ref.empty or rr_cur.empty:
        ref_info, cur_info = _window_info(rr_ref), _window_info(rr_cur)
        return {"reference": ref_info, "current": cur_info, "tooThin": True, "items": [],
                "reason": "The team has no rounds on this map and side in one of the windows."}
    c_ref = _team_casts(casts, rr_ref, team, raw_side)
    c_cur = _team_casts(casts, rr_cur, team, raw_side)

    def detect(c: pd.DataFrame) -> list:
        return find_placements([_to_cast(r, side) for r in c.itertuples()], params)

    found: list[tuple[str, object]] = [("ref", pl) for pl in detect(c_ref)] + [("cur", pl) for pl in detect(c_cur)]
    items: list[dict] = []
    seen: list = []
    for origin, pl in found:
        # one item per distinct placement even when found in both windows
        if any(o.ability == pl.ability and np.hypot(o.x - pl.x, o.y - pl.y) <= params.pos_eps
               and o.aim_x * pl.aim_x + o.aim_y * pl.aim_y + o.aim_z * pl.aim_z >= np.cos(np.radians(params.aim_eps_deg))
               for o in seen):
            continue
        seen.append(pl)
        ref = _window_count(c_ref, len(rr_ref), pl, params)
        cur = _window_count(c_cur, len(rr_cur), pl, params)
        rehearsed_ref = ref["games"] >= params.min_games and ref["casts"] >= params.min_casts
        rehearsed_cur = cur["games"] >= params.min_games and cur["casts"] >= params.min_casts
        if rehearsed_cur and ref["rounds"] == 0:
            status = "new"
        elif rehearsed_ref and cur["rounds"] == 0:
            status = "dropped"
        elif ref["interval"] and cur["interval"] and cur["interval"][0] > ref["interval"][1]:
            status = "more"
        elif ref["interval"] and cur["interval"] and cur["interval"][1] < ref["interval"][0]:
            status = "less"
        else:
            status = "kept"
        items.append({
            "ability": pl.ability, "agent": pl.casts[0].agent, "side": side, "x": pl.x, "y": pl.y,
            "aim": [pl.aim_x, pl.aim_y, pl.aim_z], "status": status, "ref": ref, "cur": cur,
            "thin": bool(len(rr_ref) < MIN_WINDOW_ROUNDS or len(rr_cur) < MIN_WINDOW_ROUNDS),
        })
    order = {"new": 0, "dropped": 1, "more": 2, "less": 3, "kept": 4}
    items.sort(key=lambda d: (order[d["status"]], -max(d["cur"]["rounds"], d["ref"]["rounds"])))
    ref_info, cur_info = _window_info(rr_ref), _window_info(rr_cur)
    both = pd.concat([c_ref, c_cur])
    low = bool(len(both) and both["lowrate"].mean() >= 0.5) if "lowrate" in both else False
    return {"reference": ref_info, "current": cur_info, "tooThin": ref_info["thin"] or cur_info["thin"],
            "lowRate": low, "items": items}
