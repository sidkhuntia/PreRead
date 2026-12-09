"""Find rehearsed placements: near-stationary casts from tight positions with tight aim,
repeated across rounds and games. Pure counting, no model.
"""
from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass

from preread.model import Cast, Placement


@dataclass(frozen=True)
class DetectParams:
    max_speed: float = 30.0  # cm/s, "nearly stationary"
    pos_eps: float = 150.0  # cm
    aim_eps_deg: float = 4.0
    min_casts: int = 3
    min_games: int = 2


def _angle_deg(a: Cast, b: Cast) -> float:
    dot = a.aim_x * b.aim_x + a.aim_y * b.aim_y + a.aim_z * b.aim_z
    return math.degrees(math.acos(max(-1.0, min(1.0, dot))))


def _near(a: Cast, b: Cast, p: DetectParams) -> bool:
    return math.hypot(a.x - b.x, a.y - b.y) <= p.pos_eps and _angle_deg(a, b) <= p.aim_eps_deg


def _components(casts: list[Cast], p: DetectParams) -> list[list[Cast]]:
    """Connected components of the 'near' relation (DBSCAN with min_samples=1)."""
    parent = list(range(len(casts)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i in range(len(casts)):
        for j in range(i + 1, len(casts)):
            if _near(casts[i], casts[j], p):
                parent[find(i)] = find(j)
    groups: dict[int, list[Cast]] = defaultdict(list)
    for i, c in enumerate(casts):
        groups[find(i)].append(c)
    return list(groups.values())


def find_placements(casts: list[Cast], params: DetectParams | None = None) -> list[Placement]:
    """Cluster usable casts per (team, ability, side) and keep clusters that repeat."""
    params = params or DetectParams()
    usable = [c for c in casts if c.quality == "ok" and c.speed <= params.max_speed]
    buckets: dict[tuple[str, str, str], list[Cast]] = defaultdict(list)
    for c in usable:
        buckets[(c.team_id, c.ability, c.side)].append(c)

    out: list[Placement] = []
    for (team, ability, side), group in buckets.items():
        for comp in _components(group, params):
            if len(comp) < params.min_casts:
                continue
            if len({c.game_id for c in comp}) < params.min_games:
                continue
            n = len(comp)
            ax, ay, az = (sum(getattr(c, k) for c in comp) / n for k in ("aim_x", "aim_y", "aim_z"))
            norm = math.sqrt(ax * ax + ay * ay + az * az) or 1.0
            out.append(
                Placement(
                    team_id=team, ability=ability, side=side,
                    x=sum(c.x for c in comp) / n, y=sum(c.y for c in comp) / n,
                    aim_x=ax / norm, aim_y=ay / norm, aim_z=az / norm,
                    casts=tuple(sorted(comp, key=lambda c: (c.game_id, c.round_no))),
                )
            )
    return sorted(out, key=lambda pl: (-pl.n_games, -pl.n_casts))
