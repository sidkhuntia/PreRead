"""Fair baselines for a placement: the same match rule for the team and for everyone else.

A placement is a spot (ability, position, aim). The team's rate and every baseline are counted with
ONE function, `CastIndex.match`: a slow, usable cast of the ability within the position and aim
tolerance of the spot, counted once per round. Nothing about the team's own cluster shape enters the
comparison, so the team and its opponents are measured the same way.

Three baselines, from broad to strict:
- league: every other team's rounds on the map and side.
- eligible: only rounds where the other team had the placement's agent in that game.
- peer: eligible rounds in the same competitions (events) the team played in, so a spot that was
  popular in another season does not count against the team. Unavailable (None) when the event of
  any of the team's series is unknown.

A baseline with no rounds is None, never 0. The UI says "not available" for None.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

import numpy as np
import pandas as pd

from preread.detect.placements import DetectParams

KEY = ["series_id", "game_id", "round_no"]


class CastIndex:
    """Usable casts (quality ok, nearly stationary) grouped by ability for fast spot matching."""

    def __init__(self, casts: pd.DataFrame, params: DetectParams):
        self.params = params
        usable = casts[(casts["quality"] == "ok") & (casts["speed"] <= params.max_speed)] if len(casts) else casts
        self._by_ability = {a: g for a, g in usable.groupby("ability")} if len(usable) else {}

    def match(self, ability: str, x: float, y: float, aim: tuple[float, float, float]) -> pd.DataFrame:
        """Casts of the ability within `pos_eps` cm and `aim_eps_deg` degrees of the spot."""
        sub = self._by_ability.get(ability)
        if sub is None or sub.empty:
            return pd.DataFrame(columns=list(sub.columns) if sub is not None else [])
        p = self.params
        near = np.hypot(sub["x"].to_numpy() - x, sub["y"].to_numpy() - y) <= p.pos_eps
        dot = sub["vx_view"].to_numpy() * aim[0] + sub["vy_view"].to_numpy() * aim[1] + sub["vz_view"].to_numpy() * aim[2]
        ang = np.degrees(np.arccos(np.clip(dot, -1.0, 1.0)))
        return sub[near & (ang <= p.aim_eps_deg)]


def round_keys(df: pd.DataFrame) -> pd.DataFrame:
    return df[KEY].drop_duplicates() if len(df) else pd.DataFrame(columns=KEY)


@dataclass(frozen=True)
class Rate:
    """hits of rounds, or unavailable (rounds == 0)."""

    hits: int
    rounds: int

    @property
    def value(self) -> float | None:
        return self.hits / self.rounds if self.rounds > 0 else None


@dataclass(frozen=True)
class Baselines:
    league: Rate
    eligible: Rate
    peer: Rate | None  # None: competition periods cannot be established


class BaselineContext:
    """Denominators for the other teams on one map and side, built once and reused per placement.

    `other_rounds` has one row per round the other teams played on this side, with the holder team
    in `holder`. `presence` maps agent -> set of "game|team" strings: teams that played the agent in
    that game on either side. `event_of` maps series_id -> event name; `team_events` is the set of
    events the focus team played in, or None when any of its series has no event.
    """

    def __init__(self, other_rounds: pd.DataFrame, others_all_sides: pd.DataFrame,
                 event_of: Mapping[str, str] | None, team_series: set[str]):
        r = other_rounds.drop_duplicates(KEY).copy()
        r["gt"] = r["game_id"].astype(str) + "|" + r["holder"].astype(str)
        self.rounds = r
        self.league_den = len(r)
        self._agent_games: dict[str, set[str]] = {}
        self._ability_games: dict[str, set[str]] = {}
        if len(others_all_sides):
            gt = others_all_sides["game_id"].astype(str) + "|" + others_all_sides["team_id"].astype(str)
            for a, idx in others_all_sides.groupby("agent").groups.items():
                self._agent_games[str(a)] = set(gt.loc[idx])
            for a, idx in others_all_sides.groupby("ability").groups.items():
                self._ability_games[str(a)] = set(gt.loc[idx])
        self.event_of = dict(event_of) if event_of else {}
        self.team_events: set[str] | None = None
        if self.event_of and team_series and all(s in self.event_of for s in team_series):
            self.team_events = {self.event_of[s] for s in team_series}
        self._den: dict[tuple[str, str], tuple[int, int | None]] = {}

    def denominators(self, agent: str, ability: str) -> tuple[int, int | None]:
        """(eligible rounds, peer rounds or None) for an agent. The ability's own casters count as eligible."""
        k = (agent, ability)
        if k in self._den:
            return self._den[k]
        teams = self._agent_games.get(agent, set()) | self._ability_games.get(ability, set())
        el = self.rounds[self.rounds["gt"].isin(teams)]
        peer = None
        if self.team_events is not None:
            ev = el["series_id"].astype(str).map(self.event_of)
            peer = int(ev.isin(self.team_events).sum())
        self._den[k] = (len(el), peer)
        return self._den[k]

    def baselines(self, agent: str, ability: str, hits: pd.DataFrame) -> Baselines:
        """`hits` is the other teams' matching rounds (KEY columns, one row per round)."""
        el_den, peer_den = self.denominators(agent, ability)
        n = len(hits)
        peer = None
        if peer_den is not None:
            ev = hits["series_id"].astype(str).map(self.event_of)
            peer = Rate(int(ev.isin(self.team_events).sum()), peer_den)
        return Baselines(Rate(n, self.league_den), Rate(n, el_den), peer)


def strictest(*rates: float | None) -> float | None:
    """The highest available baseline: a placement must beat all of them to be called distinctive."""
    vals = [r for r in rates if r is not None]
    return max(vals) if vals else None
