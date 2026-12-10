"""Core records shared by the pipeline. Positions are in centimetres (game units)."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Cast:
    """One ability cast with the caster state at the cast moment (from the supplement)."""

    series_id: str
    game_id: str
    round_no: int
    team_id: str
    player_id: str
    agent: str
    ability: str
    side: str  # "attack" or "defense"
    clock_ms: int  # ms since round start (after freeze time)
    x: float
    y: float
    aim_x: float  # unit aim vector
    aim_y: float
    aim_z: float
    speed: float  # horizontal speed, cm/s
    quality: str = "ok"
    in_grid: bool = True
    low_rate: bool = False  # position came from a 1 Hz feed


@dataclass(frozen=True)
class Placement:
    """A repeated (rehearsed) placement: a cluster of casts from the same spot with the same aim."""

    team_id: str
    ability: str
    side: str
    x: float
    y: float
    aim_x: float
    aim_y: float
    aim_z: float
    casts: tuple[Cast, ...]

    @property
    def n_casts(self) -> int:
        return len(self.casts)

    @property
    def n_games(self) -> int:
        return len({c.game_id for c in self.casts})

    @property
    def n_rounds(self) -> int:
        return len({(c.game_id, c.round_no) for c in self.casts})
