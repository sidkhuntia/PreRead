"""Evidence attached to every claim: counts, league comparison, rounds behind it.

Nothing is shown to a coach without these. Reliability is based on games, not casts,
because many casts from one game can come from a single habit of that day.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from enum import Enum

from preread.model import Placement


class Reliability(str, Enum):
    RELIABLE = "reliable"  # seen in 3 or more games
    EARLY = "early signal"  # seen in 2 games
    NOT_ENOUGH = "not enough"  # fewer than 2 games


@dataclass(frozen=True)
class RoundRef:
    series_id: str
    game_id: str
    round_no: int
    clock_ms: int  # when in the round, for the VOD sync


@dataclass(frozen=True)
class Comparison:
    """Team rate against the league rate for the same map and side."""

    successes: int
    trials: int
    league_rate: float | None
    low: float
    high: float

    @property
    def rate(self) -> float:
        return self.successes / self.trials if self.trials else 0.0


@dataclass(frozen=True)
class Evidence:
    n_casts: int
    n_games: int
    n_rounds: int
    reliability: Reliability
    rounds: tuple[RoundRef, ...]
    comparison: Comparison | None = None
    low_rate_source: bool = False  # 1 Hz VCT 2025 positions


def wilson_interval(successes: int, trials: int, z: float = 1.96) -> tuple[float, float]:
    """95% Wilson score interval. Returns (0, 1) when there are no trials."""
    if trials <= 0:
        return 0.0, 1.0
    p = successes / trials
    denom = 1 + z * z / trials
    centre = (p + z * z / (2 * trials)) / denom
    half = z * math.sqrt(p * (1 - p) / trials + z * z / (4 * trials * trials)) / denom
    return max(0.0, centre - half), min(1.0, centre + half)


def reliability_for(n_games: int) -> Reliability:
    if n_games >= 3:
        return Reliability.RELIABLE
    if n_games == 2:
        return Reliability.EARLY
    return Reliability.NOT_ENOUGH


def compare(successes: int, trials: int, league_rate: float | None) -> Comparison:
    low, high = wilson_interval(successes, trials)
    return Comparison(successes, trials, league_rate, low, high)


def evidence_for_placement(
    placement: Placement,
    comparison: Comparison | None = None,
    low_rate_source: bool = False,
) -> Evidence:
    rounds = tuple(
        sorted(
            {RoundRef(c.series_id, c.game_id, c.round_no, c.clock_ms) for c in placement.casts},
            key=lambda r: (r.series_id, r.game_id, r.round_no),
        )
    )
    return Evidence(
        n_casts=placement.n_casts,
        n_games=placement.n_games,
        n_rounds=placement.n_rounds,
        reliability=reliability_for(placement.n_games),
        rounds=rounds,
        comparison=comparison,
        low_rate_source=low_rate_source,
    )


def describe(ev: Evidence) -> str:
    """Counts first, then comparison, in plain words. No em dashes."""
    text = f"{ev.n_casts} casts in {ev.n_rounds} rounds across {ev.n_games} games"
    if ev.comparison and ev.comparison.trials:
        c = ev.comparison
        text += f". {c.successes} of {c.trials} rounds"
        if c.league_rate is not None:
            text += f" (league: {round(c.league_rate * 100)}%)"
        text += f", plausibly {round(c.low * 100)}% to {round(c.high * 100)}%"
    return text
