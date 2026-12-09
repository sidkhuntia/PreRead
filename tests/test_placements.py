import random

from preread.detect.placements import DetectParams, find_placements
from preread.model import Cast


def cast(game, rnd, x=1000.0, y=2000.0, aim=(1.0, 0.0, 0.0), speed=0.0, ability="trapwire",
         quality="ok", team="t1", side="defense"):
    return Cast("s", game, rnd, team, "p", "cypher", ability, side, 1000, x, y, *aim, speed, quality)


def test_repeated_lineup_across_games_is_found():
    rng = random.Random(1)
    casts = [cast(f"g{i % 3}", i, x=1000 + rng.uniform(-50, 50), y=2000 + rng.uniform(-50, 50)) for i in range(9)]
    out = find_placements(casts)
    assert len(out) == 1
    assert out[0].n_casts == 9 and out[0].n_games == 3 and out[0].n_rounds == 9


def test_single_game_is_not_rehearsed():
    assert find_placements([cast("g1", i) for i in range(6)]) == []


def test_moving_and_low_quality_casts_are_ignored():
    casts = [cast("g1", 1, speed=200), cast("g2", 2, speed=200), cast("g3", 3, quality="gap_exceeded"),
             cast("g4", 4, quality="missing_both")]
    assert find_placements(casts, DetectParams(min_casts=1, min_games=1)) == []


def test_different_aim_makes_separate_placements():
    a = [cast(f"g{i}", i) for i in range(3)]
    b = [cast(f"g{i}", i + 10, aim=(0.0, 1.0, 0.0)) for i in range(3)]
    assert len(find_placements(a + b)) == 2


def test_teams_are_kept_apart():
    casts = [cast(f"g{i}", i, team="t1") for i in range(3)] + [cast(f"g{i}", i, team="t2") for i in range(2)]
    out = find_placements(casts)
    assert [p.team_id for p in out] == ["t1"]
