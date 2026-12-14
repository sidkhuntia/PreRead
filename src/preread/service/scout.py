"""Turn the extracted cast and round tables into the placements a coach sees.

Input tables follow scripts/extract.py. Output is plain dicts, matching web/src/data.ts.
Every placement carries the rounds behind it and baselines for how often OTHER teams cast the same
ability from the same spot and aim (league, agent-eligible, same-competition peers), all counted with
the same match rule as the team's own rate (see preread.baselines). Placements found on earlier games
are re-counted on later games to show whether they persist (preread.validation), and bounded
utility sequences followed by an attacked site are mined on earlier games and checked on later ones
(preread.sequences).

Two kinds of numbers are kept apart. The displayed setup is found on ALL games and counted on all
games: descriptive only. The `earlier` block is the same setup as found on the earlier games alone,
with its own comparison rates under that fixed definition, counted on the later games. Only rounds
that have ability data are counted anywhere (see preread.eligibility).
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd

from preread.baselines import KEY, BaselineContext, CastIndex, round_keys, strictest
from preread.detect.placements import DetectParams, find_placements
from preread.eligibility import observed_rounds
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


def _iso(ms: Any) -> str | None:
    if ms is None or not math.isfinite(float(ms)):
        return None
    return datetime.fromtimestamp(float(ms) / 1000, tz=UTC).isoformat().replace("+00:00", "Z")


@dataclass
class _Frame:
    """Everything counted for one team, map and side. Rounds without ability data are already removed."""

    side: str
    params: DetectParams
    rmap_all: pd.DataFrame       # every round on the map, with or without ability data (site geometry only)
    rmap: pd.DataFrame           # the map's rounds that have ability data
    mine: pd.DataFrame           # the team's casts on this side
    mine_rounds: pd.DataFrame    # KEY of the team's rounds on this side that have ability data
    unobserved_rounds: int       # the team's rounds on this side without ability data, never counted
    idx_mine: CastIndex
    idx_other: CastIndex
    ctx: BaselineContext
    comparison_dates: dict
    split: Split | None
    train_pl: list[Placement]
    idx_train: CastIndex | None
    idx_later: CastIndex | None
    train_rounds: pd.DataFrame
    later_rounds: pd.DataFrame
    later_games: int

    @property
    def team_rounds(self) -> int:
        return len(self.mine_rounds)


def _frame(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str, side: str,
           params: DetectParams, series_events: pd.DataFrame | None) -> _Frame:
    raw_side = SIDE_NAMES[side]
    col = "attacker" if side == "attack" else "defender"
    rmap_all = rounds[rounds["map"] == map_name]
    # One eligibility rule for the team and for everyone else: a round counts only if its game has ability data.
    rmap = observed_rounds(rmap_all, _casts_for_map(casts, rmap_all, map_name))
    on_map = _casts_for_map(casts, rmap, map_name)
    on_side = on_map[on_map["side"] == raw_side]
    mine = on_side[on_side["team_id"] == team_id]
    mine_rounds = rmap[rmap[col] == team_id][KEY].drop_duplicates()
    team_all = rmap_all[rmap_all[col] == team_id][KEY].drop_duplicates()
    other = rmap[rmap[col] != team_id]
    other_rows = other[[*KEY, col]].drop_duplicates(KEY).rename(columns={col: "holder"})

    dates: dict = {"from": None, "to": None, "rounds": len(other_rows)}
    if "start_ts" in other.columns and len(other):
        dates["from"], dates["to"] = _iso(other["start_ts"].min()), _iso(other["start_ts"].max())

    idx_mine = CastIndex(mine, params)
    idx_other = CastIndex(on_side[on_side["team_id"] != team_id], params)
    ctx = BaselineContext(other_rows, on_map[on_map["team_id"] != team_id], _event_map(series_events),
                          set(mine_rounds["series_id"].astype(str)))

    # chronological split: earlier games choose, later games only count
    starts = _game_starts(rmap, team_id)
    split: Split | None = chrono_split(starts) if len(starts) else None
    train_pl: list[Placement] = []
    idx_train = idx_later = None
    train_rounds = later_rounds = pd.DataFrame(columns=KEY)
    later_games = 0
    if split:
        gid = mine["game_id"].astype(str)
        train_pl = find_placements([_to_cast(r, side) for r in mine[gid.isin(split.train)].itertuples()], params)
        idx_train = CastIndex(mine[gid.isin(split.train)], params)
        idx_later = CastIndex(mine[gid.isin(split.test)], params)
        train_rounds = mine_rounds[mine_rounds["game_id"].astype(str).isin(split.train)]
        later_rounds = mine_rounds[mine_rounds["game_id"].astype(str).isin(split.test)]
        later_games = int(later_rounds["game_id"].nunique())
    return _Frame(side, params, rmap_all, rmap, mine, mine_rounds, len(team_all) - len(mine_rounds), idx_mine,
                  idx_other, ctx, dates, split, train_pl, idx_train, idx_later, train_rounds, later_rounds,
                  later_games)


def _discover(f: _Frame) -> list[tuple[Placement, pd.DataFrame]]:
    """Spots found on ALL of the team's games (what is displayed), with their matching casts."""
    p = f.params
    found: list[tuple[Placement, pd.DataFrame]] = []
    for spot in find_placements([_to_cast(r, f.side) for r in f.mine.itertuples()], p):
        matched = f.idx_mine.match(spot.ability, spot.x, spot.y, (spot.aim_x, spot.aim_y, spot.aim_z))  # same rule the baselines use
        if len(matched) < p.min_casts or matched["game_id"].nunique() < p.min_games:
            continue
        found.append((spot, matched))
    return found


def _cohort(best: float | None, league: float | None, eligible: float | None, peer: float | None) -> str | None:
    """Which comparison group holds the highest rate. Ties go to the narrower group (peer, eligible, league)."""
    if best is None:
        return None
    for name, rate in (("peer", peer), ("eligible", eligible), ("league", league)):
        if rate is not None and rate == best:
            return name
    return None


def _later_check(earlier: dict | None) -> dict | None:
    """Aggregate-only summary of the later check: what was beaten, by whom, and the later range.

    This local API summary is excluded from the approved judge snapshot. The later check compares
    the lower end of the 95% interval with the highest available rate under the earlier definition.
    """
    if earlier is None:
        return None
    cohort = earlier["strictestCohort"]
    rounds = earlier["baselineRounds"].get(cohort) if cohort else None
    return {
        "benchmark": earlier["strictestRate"], "cohort": cohort, "benchmarkRounds": rounds,
        "laterInterval": earlier["laterInterval"],
        "earlierSample": {"hits": earlier["rounds"], "rounds": earlier["teamRounds"], "games": earlier["sampleGames"]},
    }


def _earlier_check(f: _Frame, tp: Placement) -> dict:
    """An earlier candidate: criteria fixed on the earlier games, then counted on the later games.

    `tp` was found on earlier games only. The same position, aim and match rule count the team's earlier
    rounds, its later rounds and the other teams' rounds, so the later rate and the comparison rates
    describe one setup. The comparison population is every other team's round in the data, including
    rounds after the split. This is a check against that whole comparison set, NOT a claim about what
    was knowable at the time (see `comparisonDates`).

    `cleared` is True when the lower end of the later-rounds interval is above the highest available
    comparison rate, False when it is not, and None when it cannot be checked (no later rounds, or no
    comparison rate at all). Missing is never read as zero.
    """
    aim = (tp.aim_x, tp.aim_y, tp.aim_z)
    train_hit = f.idx_train.match(tp.ability, tp.x, tp.y, aim) if f.idx_train is not None else pd.DataFrame(columns=KEY)
    tr_rounds = len(round_keys(train_hit))
    bl = f.ctx.baselines(tp.casts[0].agent, tp.ability, round_keys(f.idx_other.match(tp.ability, tp.x, tp.y, aim)))
    league, eligible, peer = _rate(bl.league), _rate(bl.eligible), _rate(bl.peer)
    best = strictest(league, eligible, peer)
    cohort = _cohort(best, league, eligible, peer)
    later = held_out_counts(tp, f.idx_later, f.later_rounds, f.later_games) if f.idx_later is not None else None
    later_rate = low = high = None
    cleared: bool | None = None
    if later is not None:
        low, high = wilson_interval(later["hits"], later["rounds"])
        later_rate = later["hits"] / later["rounds"]
        if best is not None:
            cleared = bool(low > best)
    n_train = len(f.train_rounds)
    return {
        "ability": tp.ability, "agent": tp.casts[0].agent, "x": tp.x, "y": tp.y, "aim": list(aim),
        "casts": len(train_hit), "games": int(train_hit["game_id"].nunique()) if len(train_hit) else 0,
        "strictestRate": best, "strictestCohort": cohort, "sampleGames": int(f.train_rounds["game_id"].nunique()),
        "rounds": tr_rounds, "teamRounds": n_train, "teamRate": (tr_rounds / n_train) if n_train else None,
        "leagueRate": league, "eligibleRate": eligible, "peerRate": peer,
        "baselineRounds": {"league": bl.league.rounds, "eligible": bl.eligible.rounds,
                           "peer": bl.peer.rounds if bl.peer else None},
        "later": later, "laterRate": later_rate,
        "laterInterval": [low, high] if later is not None else None,
        "cleared": cleared,
    }


def scout(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str, side: str,
          params: DetectParams | None = None, landing_ok: frozenset[str] = frozenset(),
          series_events: pd.DataFrame | None = None, site_model: SiteModel | None = None,
          seq_params: SeqParams | None = None) -> list[dict]:
    """Rehearsed placements for one team, map and side, with evidence, fair baselines and validation.

    Full history (`casts`, `rounds`, `teamRate`, `leagueRate`, ...) is descriptive: the setup is found on
    all games and counted on all games. `earlier` is the same setup as found on the earlier games alone,
    with its comparison rates under that fixed definition, counted on the later games. `heldOut` and
    `repeated` are its short forms. `unobservedRounds` is how many of the team's rounds were left out
    because their game has no ability data.
    """
    params = params or DetectParams()
    f = _frame(casts, rounds, team_id, map_name, side, params, series_events)
    team_rounds = f.team_rounds

    out: list[dict] = []
    pls: list[Placement] = []
    for spot, matched in _discover(f):
        aim = (spot.aim_x, spot.aim_y, spot.aim_z)
        pl = _rebuild(spot, matched, side)
        hits = round_keys(f.idx_other.match(spot.ability, spot.x, spot.y, aim))
        bl = f.ctx.baselines(pl.casts[0].agent, pl.ability, hits)
        league, eligible, peer = _rate(bl.league), _rate(bl.eligible), _rate(bl.peer)
        best = strictest(league, eligible, peer)
        cmp_ = compare(pl.n_rounds, team_rounds, league) if team_rounds else None
        low = sum(c.low_rate for c in pl.casts) * 2 >= len(pl.casts)  # most of its casts come from the 1 Hz feed
        ev = evidence_for_placement(pl, cmp_, low_rate_source=low)
        times = sorted(c.clock_ms for c in pl.casts)

        earlier = None
        if f.split:
            k = counterpart(spot, f.train_pl, params)
            if k is not None:
                earlier = _earlier_check(f, f.train_pl[k])

        pls.append(pl)
        out.append({
            "ability": pl.ability, "agent": pl.casts[0].agent, "side": side,
            "x": pl.x, "y": pl.y, "aim": [pl.aim_x, pl.aim_y, pl.aim_z],
            "casts": ev.n_casts, "games": ev.n_games, "rounds": ev.n_rounds,
            "reliability": reliability_for(ev.n_games).value,
            "buyPhase": times[len(times) // 2] < 0,
            "landing": "estimated" if pl.ability in landing_ok else "aim only",
            "teamRounds": team_rounds, "teamRate": (pl.n_rounds / team_rounds) if team_rounds else None,
            "unobservedRounds": f.unobserved_rounds,
            "leagueRate": league,
            "eligibleRate": eligible,
            "peerRate": peer,
            "baselineRounds": {"league": bl.league.rounds, "eligible": bl.eligible.rounds,
                               "peer": bl.peer.rounds if bl.peer else None},
            "comparisonDates": f.comparison_dates,
            "interval": [cmp_.low, cmp_.high] if cmp_ else None,
            "distinctive": bool(cmp_ and best is not None and cmp_.low > best),
            "heldOut": earlier["later"] if earlier else None,
            "repeated": earlier["cleared"] if earlier else None,
            "earlier": earlier,
            "laterCheck": _later_check(earlier),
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

    if side == "attack" and f.split and out:
        _attach_sequences(out, pls, f.train_pl, f.idx_mine, f.rmap, team_id, f.split, params,
                          site_model or build_site_model(f.rmap_all), seq_params)
    return out


def earlier_evaluation(casts: pd.DataFrame, rounds: pd.DataFrame, team_id: str, map_name: str, side: str,
                       params: DetectParams | None = None, series_events: pd.DataFrame | None = None) -> dict | None:
    """Totals over EVERY candidate found on the earlier games, including ones that no longer show on all games.

    A candidate whose cluster moves or merges once the later games are added to the discovery disappears
    from the displayed list but stays here, so the totals describe what was chosen earlier and not only
    what survived. None when the games cannot be split strictly in time. Each row is the `earlier` dict
    of a placement plus `displayed`. `cleared + notCleared + couldNotCheck == candidates`.
    """
    params = params or DetectParams()
    f = _frame(casts, rounds, team_id, map_name, side, params, series_events)
    if f.split is None:
        return None
    shown = [spot for spot, _ in _discover(f)]
    rows = []
    for tp in f.train_pl:
        row = _earlier_check(f, tp)
        row["displayed"] = counterpart(tp, shown, params) is not None
        rows.append(row)
    starts = _game_starts(f.rmap, team_id)
    first_later = min((starts[g] for g in f.split.test if g in starts.index), default=None)
    return {
        "earlierGames": len(f.split.train), "laterGames": len(f.split.test),
        "firstLaterStart": _iso(first_later), "comparisonDates": f.comparison_dates,
        "candidates": len(rows),
        "stillDisplayed": sum(r["displayed"] for r in rows),
        "disappeared": sum(not r["displayed"] for r in rows),
        "cleared": sum(r["cleared"] is True for r in rows),
        "notCleared": sum(r["cleared"] is False for r in rows),
        "couldNotCheck": sum(r["cleared"] is None for r in rows),
        "rows": rows,
    }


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
            "earlier": {"hits": f.earlier_hits, "rounds": f.earlier_rounds, "teamRate": f.earlier_team_rate},
            "later": {"hits": f.later_hits, "rounds": f.later_rounds, "games": f.later_games},
            # what the later games were tested against: the earlier, smoothed rate of this site without the chain
            "benchmark": {"rate": f.benchmark, "hits": f.rest_hits, "rounds": f.rest_rounds, "smoothed": True},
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
    rmap_all = rounds[rounds["map"] == map_name]
    rmap = observed_rounds(rmap_all, _casts_for_map(casts, rmap_all, map_name))  # same eligibility as `scout`
    on_map = _casts_for_map(casts, rmap, map_name)
    mine = on_map[(on_map["side"] == "attacker") & (on_map["team_id"] == team_id)]
    starts = _game_starts(rmap, team_id)
    split = chrono_split(starts) if len(starts) else None
    if split is None:
        return []
    gid = mine["game_id"].astype(str)
    train_pl = find_placements([_to_cast(r, "attack") for r in mine[gid.isin(split.train)].itertuples()], params)
    sites = site_model or build_site_model(rmap_all)
    return _sequence_findings(train_pl, CastIndex(mine, params), rmap, team_id, split, sites, seq_params,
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
