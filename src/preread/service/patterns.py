"""Ability usage patterns for one map and side, scoped by team and event, against a baseline.

A row is one (agent, ability). `hits` is the number of distinct side rounds in the selected scope
with at least one cast of it; `rounds` is all side rounds in that scope. `otherHits` / `otherRounds`
are the same counts for the baseline: other teams in the selected event scope when a team is
selected, otherwise every team and event on the same map side (the league).

`prepare` does the joins once per (map, side); `build` only filters and counts, so repeated queries
with different team and event choices stay cheap.
"""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from preread.baselines import KEY
from preread.service.names import display_name

SIDE_NAMES = {"attack": "attacker", "defense": "defender"}
MAX_REFS = 3


@dataclass(frozen=True)
class Prepared:
    rounds: pd.DataFrame  # KEY, holder, event: every round of the map where `holder` was on the side
    casts: pd.DataFrame   # agent, ability, KEY, holder, event, t_ms: one row per (ability, round) cast


def _event_lookup(series_events: pd.DataFrame | None) -> dict[str, str]:
    if series_events is None or series_events.empty:
        return {}
    ev = series_events.dropna(subset=["series_id", "event"])
    return {str(s): str(e) for s, e in zip(ev["series_id"], ev["event"], strict=False) if str(e).strip()}


def prepare(casts: pd.DataFrame, rounds: pd.DataFrame, series_events: pd.DataFrame | None,
            map_name: str, side: str) -> Prepared:
    col = "attacker" if side == "attack" else "defender"
    rm = rounds.loc[rounds["map"] == map_name, [*KEY, col]].dropna(subset=[col]).drop_duplicates(KEY)
    rm = rm.rename(columns={col: "holder"})
    rm["holder"] = rm["holder"].astype(str)
    rm["series_id"] = rm["series_id"].astype(str)
    rm["event"] = rm["series_id"].map(_event_lookup(series_events))

    c = casts.loc[casts["side"] == SIDE_NAMES[side], [*KEY, "team_id", "agent", "ability", "t_ms"]].copy()
    c["series_id"] = c["series_id"].astype(str)
    c["team_id"] = c["team_id"].astype(str)
    c = c.merge(rm, on=KEY, how="inner")
    c = c[c["team_id"] == c["holder"]]  # the cast belongs to the team holding the side that round
    first = (c.groupby(["agent", "ability", *KEY, "holder", "event"], dropna=False, sort=False)["t_ms"]
             .min().reset_index())
    return Prepared(rm.reset_index(drop=True), first)


def options(rounds: pd.DataFrame, series_events: pd.DataFrame | None, team_meta: pd.DataFrame | None,
            map_name: str) -> tuple[list[dict], list[str]]:
    """Teams and events seen on the map, independent of side, team and event choices."""
    rm = rounds.loc[rounds["map"] == map_name]
    ids = pd.concat([rm["attacker"], rm["defender"]]).dropna().astype(str).unique()
    names: dict[str, str] = {}
    if team_meta is not None and len(team_meta):
        names = {str(t): str(n) for t, n in zip(team_meta["team_id"], team_meta["name"], strict=False)}
    teams = sorted(({"id": str(t), "name": names.get(str(t), str(t))} for t in ids),
                   key=lambda d: (d["name"].lower(), d["id"]))
    lookup = _event_lookup(series_events)
    events = sorted({lookup[s] for s in rm["series_id"].astype(str).unique() if s in lookup})
    return teams, events


def build(prep: Prepared, team: str | None, event: str | None) -> list[dict]:
    r, c = prep.rounds, prep.casts

    def scope(df: pd.DataFrame, *, selected: bool) -> pd.Series:
        m = pd.Series(True, index=df.index)
        if event is not None:
            m &= df["event"] == event
        if team is not None:
            m &= (df["holder"] == team) if selected else (df["holder"] != team)
        return m

    if team is None:  # league baseline ignores the event and team choices
        base_r, base_c = r, c
    else:
        base_r, base_c = r[scope(r, selected=False)], c[scope(c, selected=False)]
    sel_r, sel_c = r[scope(r, selected=True)], c[scope(c, selected=True)]
    if sel_c.empty:
        return []

    keys = ["agent", "ability"]
    hits = sel_c.groupby(keys).size()
    teams_n = sel_c.groupby(keys)["holder"].nunique()
    other = base_c.groupby(keys).size()
    refs = sel_c.sort_values([*KEY, "t_ms"]).groupby(keys, sort=False).head(MAX_REFS)
    ref_map: dict[tuple[str, str], list[dict]] = {}
    for row in refs.itertuples():
        ref_map.setdefault((row.agent, row.ability), []).append(
            {"series": str(row.series_id), "game": str(row.game_id), "round": int(row.round_no),
             "clockMs": int(row.t_ms)})

    rounds_n, other_rounds = len(sel_r), len(base_r)
    out = [{
        "agent": display_name(a), "ability": display_name(b), "hits": int(n), "rounds": rounds_n,
        "otherHits": int(other.get((a, b), 0)), "otherRounds": other_rounds,
        "teamCount": int(teams_n[(a, b)]), "refs": ref_map[(a, b)],
    } for (a, b), n in hits.items()]
    return sorted(out, key=lambda d: (-d["hits"], d["agent"], d["ability"]))
