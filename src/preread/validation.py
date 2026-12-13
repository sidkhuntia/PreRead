"""Chronological validation without leakage: discover on earlier games, test on later ones.

A split is made per team and map by game start time. Everything that is "discovered" (placements,
sequences, tests, thresholds) uses only the earlier games. The later games are only counted, never
used to choose anything. When games cannot be ordered strictly in time, or there are too few, no
split exists and the caller reports "not available" instead of a number.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import pandas as pd

from preread.baselines import KEY, CastIndex, round_keys
from preread.detect.placements import DetectParams
from preread.model import Placement

MIN_GAMES_TO_SPLIT = 3  # 2 to discover (the placement rule needs 2 games) and 1 to test


@dataclass(frozen=True)
class Split:
    train: tuple[str, ...]  # game ids, earliest first
    test: tuple[str, ...]   # game ids, all strictly later than every train game


def chrono_split(game_start: pd.Series) -> Split | None:
    """Split games (index game_id, value start ms) into earlier and later.

    About one third of the games, at least one, go to the later set. None when there are fewer than
    three games, a start time is missing, or the boundary games start at the same time (no strict order).
    """
    s = game_start.dropna()
    if len(s) < MIN_GAMES_TO_SPLIT or len(s) != len(game_start):
        return None
    s = s.sort_values(kind="stable")
    n_test = max(1, len(s) // 3)
    train, test = s.iloc[:-n_test], s.iloc[-n_test:]
    if train.iloc[-1] >= test.iloc[0]:
        return None
    return Split(tuple(str(g) for g in train.index), tuple(str(g) for g in test.index))


def aim_angle_deg(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    return math.degrees(math.acos(max(-1.0, min(1.0, dot))))


def counterpart(pl: Placement, candidates: list[Placement], p: DetectParams) -> int | None:
    """Index of the closest candidate that is the same spot as `pl` (same ability, position and aim tolerance)."""
    best: tuple[float, int] | None = None
    for i, c in enumerate(candidates):
        if c.ability != pl.ability:
            continue
        d = math.hypot(c.x - pl.x, c.y - pl.y)
        if d > p.pos_eps or aim_angle_deg((c.aim_x, c.aim_y, c.aim_z), (pl.aim_x, pl.aim_y, pl.aim_z)) > p.aim_eps_deg:
            continue
        if best is None or d < best[0]:
            best = (d, i)
    return best[1] if best else None


def held_out_counts(spot: Placement, later_casts: CastIndex, later_rounds: pd.DataFrame, later_games: int
                    ) -> dict | None:
    """Persistence of a spot that was found on earlier games, counted on later games.

    `spot` carries the centroid fitted on the EARLIER games only. `later_rounds` is every round the team
    played on this side in the later games. Returns {hits, rounds, games} or None when there are no later rounds.
    """
    if later_rounds.empty or later_games <= 0:
        return None
    hit = round_keys(later_casts.match(spot.ability, spot.x, spot.y, (spot.aim_x, spot.aim_y, spot.aim_z)))
    return {"hits": len(hit), "rounds": len(later_rounds), "games": int(later_games)}


# exact tail probabilities (no scipy needed, counts are small)

def hypergeom_sf(h: int, n: int, k: int, big_n: int) -> float:
    """P(X >= h) when n rounds are drawn from big_n rounds of which k are successes (one-sided Fisher)."""
    if h <= 0:
        return 1.0
    hi = min(n, k)
    if h > hi or big_n <= 0:
        return 0.0
    denom = math.comb(big_n, n)
    return min(1.0, sum(math.comb(k, i) * math.comb(big_n - k, n - i) for i in range(h, hi + 1)) / denom)


def binom_sf(h: int, n: int, p0: float) -> float:
    """P(X >= h) for X ~ Binomial(n, p0)."""
    if h <= 0:
        return 1.0
    if h > n:
        return 0.0
    return min(1.0, sum(math.comb(n, i) * p0**i * (1 - p0) ** (n - i) for i in range(h, n + 1)))


def holm_adjust(p_values: list[float]) -> list[float]:
    """Holm-Bonferroni adjusted p-values, in the input order. Controls the chance of any false finding."""
    m = len(p_values)
    order = np.argsort(p_values, kind="stable")
    adj = [0.0] * m
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (m - rank) * p_values[i]))
        adj[i] = running
    return adj


__all__ = [
    "KEY", "Split", "aim_angle_deg", "binom_sf", "chrono_split", "counterpart", "held_out_counts",
    "holm_adjust", "hypergeom_sf",
]
