"""Ability usage patterns for one map and side, scoped by team and event, against a baseline.

Team, event and game choices are multi-select: values are OR-ed within a filter and AND-ed across
filters, and each round is counted once however many choices match it. The baseline for a team
selection is every round of the other teams in the event scope; it ignores the game choice, so it
stays comparable when the selection is narrowed to single games.

A row is one (agent, ability). `hits` is the number of distinct side rounds in the selected scope
with at least one cast of it; `rounds` is all side rounds in that scope. `otherHits` / `otherRounds`
are the same counts for the baseline: other teams in the selected event scope when a team is
selected, otherwise every team and event on the same map side (the league).

`prepare` does the joins once per (map, side); `build` only filters and counts, so repeated queries
with different team and event choices stay cheap.
"""
from __future__ import annotations

from collections.abc import Iterable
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


def _choices(value: str | Iterable[str] | None) -> frozenset[str]:
    if value is None:
        return frozenset()
    items = [value] if isinstance(value, str) else list(value)
    return frozenset(str(v) for v in items if str(v).strip())


def games(rounds: pd.DataFrame, series_events: pd.DataFrame | None, team_meta: pd.DataFrame | None,
          map_name: str) -> list[dict]:
    """Games played on the map, most recent first: {id, name, teams (ids), event ('' if unknown)}.

    The name is the readable matchup plus the series date and the game's place in its series, so two
    games between the same teams stay distinguishable. Independent of side, team and event choices.
    """
    if rounds.empty:
        return []
    names: dict[str, str] = {}
    if team_meta is not None and len(team_meta):
        names = {str(t): str(n) for t, n in zip(team_meta["team_id"], team_meta["name"], strict=False)}
    events = _event_lookup(series_events)
    starts: dict[str, str] = {}
    if series_events is not None and not series_events.empty and "start" in series_events:
        sv = series_events.dropna(subset=["series_id", "start"])
        starts = {str(s): str(d)[:10] for s, d in zip(sv["series_id"], sv["start"], strict=False)
                  if str(d).strip()}

    ordered = rounds.sort_values("start_ts", kind="stable") if "start_ts" in rounds else rounds
    order = ordered[["series_id", "game_id"]].astype(str).drop_duplicates()
    ordinal = (order.groupby("series_id", sort=False).cumcount() + 1).set_axis(order.index)
    ordinals = {(s, g): int(n) for (s, g), n in zip(order.itertuples(index=False), ordinal, strict=False)}
    games_per_series = order.groupby("series_id")["game_id"].nunique().to_dict()

    rm = rounds.loc[rounds["map"] == map_name]
    out: list[dict] = []
    for (series, game), sub in rm.groupby(["series_id", "game_id"], sort=False):
        series, game = str(series), str(game)
        ids = pd.concat([sub["attacker"], sub["defender"]]).dropna().astype(str).unique()
        ids = sorted(ids, key=lambda t: (names.get(t, t).lower(), t))
        label = " vs ".join(names.get(t, t) for t in ids) or game
        date = starts.get(series, "")
        parts = [label, *([date] if date else [])]
        if games_per_series.get(series, 1) > 1:
            parts.append(f"game {ordinals[(series, game)]}")
        out.append({"id": game, "name": ", ".join(parts), "teams": list(ids),
                    "event": events.get(series, ""), "_sort": (date, series, ordinals[(series, game)])})
    out.sort(key=lambda d: d["_sort"], reverse=True)  # undated games sort last
    for d in out:
        del d["_sort"]
    return out


def build(prep: Prepared, team: str | Iterable[str] | None = None, event: str | Iterable[str] | None = None,
          game: str | Iterable[str] | None = None) -> list[dict]:
    teams_sel, events_sel, games_sel = _choices(team), _choices(event), _choices(game)
    r, c = prep.rounds, prep.casts

    def scope(df: pd.DataFrame, *, selected: bool) -> pd.Series:
        m = pd.Series(True, index=df.index)
        if events_sel:
            m &= df["event"].isin(events_sel)
        if teams_sel:
            held = df["holder"].isin(teams_sel)
            m &= held if selected else ~held
        if selected and games_sel:  # the baseline ignores the game choice
            m &= df["game_id"].astype(str).isin(games_sel)
        return m

    if not teams_sel:  # league baseline ignores the event, game and team choices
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
