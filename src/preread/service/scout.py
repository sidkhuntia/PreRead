"""Turn the extracted cast and round tables into the placements a coach sees.

Input tables follow scripts/extract.py. Output is plain dicts, matching web/src/data.ts.
Every placement carries the rounds behind it and baselines for how often OTHER teams cast the same
ability from the same spot and aim (league, agent-eligible, same-competition peers), all counted with
the same match rule as the team's own rate (see preread.baselines). Placements found on earlier games
are re-counted on later games to show whether they persist (preread.validation), and bounded
utility sequences followed by an attacked site are mined on earlier games and checked on later ones
(preread.sequences).
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from preread.baselines import KEY, BaselineContext, CastIndex, round_keys, strictest
from preread.detect.placements import DetectParams, find_placements
from preread.evidence import compare, evidence_for_placement, reliability_for, wilson_interval
from preread.model import Cast, Placement
from preread.sequences import (
    Finding,
    SeqParams,
    SiteModel,
    analyse_sequences,
    build_site_model,
    planted_attack_rounds,
)
from preread.service.names import display_name
from preread.validation import Split, chrono_split, counterpart, held_out_counts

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


def _event_map(series_events: pd.DataFrame | None) -> dict[str, str]:
    if series_events is None or series_events.empty:
        return {}
    ev = series_events.dropna(subset=["series_id", "event"])
    return {str(s): str(e) for s, e in zip(ev["series_id"], ev["event"], strict=False) if str(e).strip()}


def _game_starts(rmap: pd.DataFrame, team_id: str) -> pd.Series:
    """Start time (ms) of each game the team played on the map, index game_id as str."""
    if "start_ts" not in rmap.columns:
        return pd.Series(dtype=float)
    mine = rmap[(rmap["attacker"] == team_id) | (rmap["defender"] == team_id)]
    s = mine.groupby("game_id")["start_ts"].min()
    s.index = s.index.astype(str)
    return s


def _rebuild(spot: Placement, matched: pd.DataFrame, side: str) -> Placement:
    casts = tuple(sorted((_to_cast(r, side) for r in matched.itertuples()), key=lambda c: (c.game_id, c.round_no)))
    return Placement(spot.team_id, spot.ability, side, spot.x, spot.y, spot.aim_x, spot.aim_y, spot.aim_z, casts)


def _refs(matched: pd.DataFrame) -> list[dict]:
    first = matched.sort_values("t_ms").drop_duplicates(KEY).sort_values(KEY)
    return [{"series": str(r.series_id), "game": str(r.game_id), "round": int(r.round_no), "clockMs": int(r.t_ms)}
            for r in first.itertuples()]


def _rate(r) -> float | None:
    return None if r is None else r.value


def scout(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str, side: str,
          params: DetectParams | None = None, landing_ok: frozenset[str] = frozenset(),
          series_events: pd.DataFrame | None = None, site_model: SiteModel | None = None,
          seq_params: SeqParams | None = None) -> list[dict]:
    """Rehearsed placements for one team, map and side, with evidence, fair baselines and validation."""
    params = params or DetectParams()
    raw_side = SIDE_NAMES[side]
    on_map = _casts_for_map(casts, rounds, map_name)
    on_side = on_map[on_map["side"] == raw_side]
    mine = on_side[on_side["team_id"] == team_id]
    rmap = rounds[rounds["map"] == map_name]
    col = "attacker" if side == "attack" else "defender"
    mine_rounds = rmap[rmap[col] == team_id][KEY].drop_duplicates()
    team_rounds = len(mine_rounds)
    other_rows = rmap[rmap[col] != team_id][[*KEY, col]].drop_duplicates(KEY).rename(columns={col: "holder"})

    idx_mine = CastIndex(mine, params)
    idx_other = CastIndex(on_side[on_side["team_id"] != team_id], params)
    ctx = BaselineContext(other_rows, on_map[on_map["team_id"] != team_id], _event_map(series_events),
                          set(mine_rounds["series_id"].astype(str)))

    # chronological split: earlier games choose, later games only count
    starts = _game_starts(rmap, team_id)
    split: Split | None = chrono_split(starts) if len(starts) else None
    train_pl: list[Placement] = []
    idx_later: CastIndex | None = None
    later_rounds = pd.DataFrame(columns=KEY)
    later_games = 0
    if split:
        gid = mine["game_id"].astype(str)
        train_pl = find_placements([_to_cast(r, side) for r in mine[gid.isin(split.train)].itertuples()], params)
        idx_later = CastIndex(mine[gid.isin(split.test)], params)
        later_rounds = mine_rounds[mine_rounds["game_id"].astype(str).isin(split.test)]
        later_games = int(later_rounds["game_id"].nunique())

    discovered = find_placements([_to_cast(r, side) for r in mine.itertuples()], params)
    out: list[dict] = []
    pls: list[Placement] = []
    for spot in discovered:
        aim = (spot.aim_x, spot.aim_y, spot.aim_z)
        matched = idx_mine.match(spot.ability, spot.x, spot.y, aim)  # same rule the baselines use
        if len(matched) < params.min_casts or matched["game_id"].nunique() < params.min_games:
            continue
        pl = _rebuild(spot, matched, side)
        hits = round_keys(idx_other.match(spot.ability, spot.x, spot.y, aim))
        bl = ctx.baselines(pl.casts[0].agent, pl.ability, hits)
        league, eligible, peer = _rate(bl.league), _rate(bl.eligible), _rate(bl.peer)
        best = strictest(league, eligible, peer)
        cmp_ = compare(pl.n_rounds, team_rounds, league) if team_rounds else None
        low = sum(c.low_rate for c in pl.casts) * 2 >= len(pl.casts)  # most of its casts come from the 1 Hz feed
        ev = evidence_for_placement(pl, cmp_, low_rate_source=low)
        times = sorted(c.clock_ms for c in pl.casts)

        held = None
        if split and idx_later is not None:
            k = counterpart(spot, train_pl, params)
            if k is not None:
                held = held_out_counts(train_pl[k], idx_later, later_rounds, later_games)
        repeated = None
        if held is not None:
            repeated = bool(wilson_interval(held["hits"], held["rounds"])[0] > (best or 0.0))

        pls.append(pl)
        out.append({
            "ability": pl.ability, "agent": pl.casts[0].agent, "side": side,
            "x": pl.x, "y": pl.y, "aim": [pl.aim_x, pl.aim_y, pl.aim_z],
            "casts": ev.n_casts, "games": ev.n_games, "rounds": ev.n_rounds,
            "reliability": reliability_for(ev.n_games).value,
            "buyPhase": times[len(times) // 2] < 0,
            "landing": "estimated" if pl.ability in landing_ok else "aim only",
            "teamRounds": team_rounds, "teamRate": (pl.n_rounds / team_rounds) if team_rounds else None,
            "leagueRate": league,
            "eligibleRate": eligible,
            "peerRate": peer,
            "baselineRounds": {"league": bl.league.rounds, "eligible": bl.eligible.rounds,
                               "peer": bl.peer.rounds if bl.peer else None},
            "interval": [cmp_.low, cmp_.high] if cmp_ else None,
            "distinctive": bool(cmp_ and best is not None and cmp_.low > best),
            "heldOut": held,
            "repeated": repeated,
            "sequence": None,
            "lowRateSource": ev.low_rate_source,
            "rounds_refs": _refs(matched),
        })
    # most distinctive first: rehearsed and rarely used by comparable teams
    order = sorted(range(len(out)), key=lambda i: (
        -(out[i]["teamRate"] or 0) + (strictest(out[i]["leagueRate"], out[i]["eligibleRate"], out[i]["peerRate"]) or 0),
        -out[i]["games"]))
    out, pls = [out[i] for i in order], [pls[i] for i in order]
    for i, d in enumerate(out, 1):
        d["id"] = i

    if side == "attack" and split and out:
        _attach_sequences(out, pls, train_pl, idx_mine, rmap, team_id, split, params, site_model, seq_params)
    return out


def _sequence_findings(train_pl: list[Placement], idx_mine: CastIndex, rmap: pd.DataFrame, team_id: str,
                       split: Split, site_model: SiteModel | None, seq_params: SeqParams | None,
                       shuffle_seed: int | None = None, stats: dict | None = None) -> list[Finding]:
    sites = site_model or build_site_model(rmap)
    if sites is None or not train_pl:
        return []
    plants = planted_attack_rounds(rmap, team_id, sites)
    if shuffle_seed is not None:  # null control: break the link between utility and site, keep everything else
        plants["site"] = np.random.default_rng(shuffle_seed).permutation(plants["site"].to_numpy())
    return analyse_sequences(train_pl, idx_mine, plants, sites, split, seq_params, stats=stats)


def _attach_sequences(out: list[dict], pls: list[Placement], train_pl: list[Placement], idx_mine: CastIndex,
                      rmap: pd.DataFrame, team_id: str, split: Split, params: DetectParams,
                      site_model: SiteModel | None, seq_params: SeqParams | None) -> None:
    findings = _sequence_findings(train_pl, idx_mine, rmap, team_id, split, site_model, seq_params)
    spot_to_disp = {i: counterpart(s, pls, params) for i, s in enumerate(train_pl)}
    for f in findings:  # already ranked: validated first, then smallest adjusted p
        members = list(dict.fromkeys(out[spot_to_disp[i]]["id"] for i in f.spots if spot_to_disp.get(i) is not None))
        if not members:
            continue
        seq = {
            "label": " then ".join(display_name(train_pl[i].ability) for i in f.spots),
            "hits": f.hits, "rounds": f.rounds, "site": f.site, "teamRate": f.team_rate,
            "validated": f.validated,
            "roundRefs": [{"series": s, "game": g, "round": r, "clockMs": t} for s, g, r, t in f.refs],
            "members": members, "adjustedP": f.adjusted_p,
            "later": {"hits": f.later_hits, "rounds": f.later_rounds, "games": f.later_games},
        }
        for m in members:
            if out[m - 1]["sequence"] is None:
                out[m - 1]["sequence"] = seq


def sequence_study(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str,
                   params: DetectParams | None = None, seq_params: SeqParams | None = None,
                   site_model: SiteModel | None = None, shuffle_seed: int | None = None,
                   stats: dict | None = None) -> list[Finding]:
    """Sequence findings for one team and map, attacking. For gate reports and null controls (`shuffle_seed`)."""
    params = params or DetectParams()
    on_map = _casts_for_map(casts, rounds, map_name)
    mine = on_map[(on_map["side"] == "attacker") & (on_map["team_id"] == team_id)]
    rmap = rounds[rounds["map"] == map_name]
    starts = _game_starts(rmap, team_id)
    split = chrono_split(starts) if len(starts) else None
    if split is None:
        return []
    gid = mine["game_id"].astype(str)
    train_pl = find_placements([_to_cast(r, "attack") for r in mine[gid.isin(split.train)].itertuples()], params)
    return _sequence_findings(train_pl, CastIndex(mine, params), rmap, team_id, split, site_model, seq_params,
                              shuffle_seed, stats)


def coordinates_to_unit(placements: list[dict], bounds: tuple[float, float, float, float]) -> list[dict]:
    """Add 0..100 map coordinates from the playable-area bounds (xmin, xmax, ymin, ymax) in cm."""
    xmin, xmax, ymin, ymax = bounds
    for d in placements:
        d["mx"] = 100 * (d["x"] - xmin) / (xmax - xmin) if xmax > xmin else 50.0
        d["my"] = 100 * (1 - (d["y"] - ymin) / (ymax - ymin)) if ymax > ymin else 50.0
        if not math.isfinite(d["mx"] + d["my"]):
            d["mx"] = d["my"] = 50.0
    return placements
