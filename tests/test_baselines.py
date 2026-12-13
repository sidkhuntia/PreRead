"""Fair baselines: one match rule for the team and everyone else, agent eligibility, same competition."""
import pandas as pd

from preread.service.scout import scout

SPOT = {"x": 1000.0, "y": 2000.0, "vx_view": 1.0, "vy_view": 0.0, "vz_view": 0.0}
ELSEWHERE = {"x": 5000.0, "y": 5000.0, "vx_view": 0.0, "vy_view": 1.0, "vz_view": 0.0}
TS = 1_767_225_600_000


def _cast(series, game, rnd, team, agent, ability, where):
    return {"series_id": series, "game_id": game, "round_no": rnd, "team_id": team, "player_id": f"p{team}",
            "agent": agent, "ability": ability, "side": "attacker", "t_ms": 3000, "speed": 0.0, "quality": "ok",
            "in_grid": True, **where}


def _round(series, game, rnd, att, de, ts=TS):
    return {"series_id": series, "game_id": game, "round_no": rnd, "map": "lotus", "attacker": att,
            "defender": de, "start_ts": ts}


def tables():
    """A attacks 9 rounds from SPOT. C (viper, event E1) uses SPOT in 3 of 6 rounds, D (viper, E2) never,
    J (jett, E1) cannot cast the ability at all."""
    casts, rounds = [], []
    for g in range(3):
        for r in range(1, 4):
            rounds.append(_round("sA", f"a{g}", r, "A", "B"))
            casts.append(_cast("sA", f"a{g}", r, "A", "viper", "toxic-screen", SPOT))
    for g in range(2):
        for r in range(1, 4):
            rounds.append(_round("sC", f"c{g}", r, "C", "B"))
            casts.append(_cast("sC", f"c{g}", r, "C", "viper", "toxic-screen", SPOT if (g + r) % 2 == 0 else ELSEWHERE))
    for g in range(2):
        for r in range(1, 4):
            rounds.append(_round("sD", f"d{g}", r, "D", "B"))
            casts.append(_cast("sD", f"d{g}", r, "D", "viper", "toxic-screen", ELSEWHERE))
    for g in range(2):
        for r in range(1, 4):
            rounds.append(_round("sJ", f"j{g}", r, "J", "B"))
            casts.append(_cast("sJ", f"j{g}", r, "J", "jett", "updraft", ELSEWHERE))
    events = pd.DataFrame({"series_id": ["sA", "sC", "sD", "sJ"], "event": ["E1", "E1", "E2", "E1"]})
    return pd.DataFrame(casts), pd.DataFrame(rounds), events


def _first():
    casts, rounds, events = tables()
    out = scout(casts, rounds, "A", "lotus", "attack", series_events=events)
    assert len(out) == 1
    return out[0]


def test_league_eligible_and_peer_rates_use_the_right_denominators():
    p = _first()
    # C hits 3 of its 6 rounds. All other rounds: C 6 + D 6 + J 6 = 18.
    assert p["leagueRate"] == 3 / 18
    # eligible: jett cannot cast it, so 12 rounds (C and D, both viper)
    assert p["eligibleRate"] == 3 / 12
    # peer: E1 only (A played E1): C's 6 rounds, D is E2 and J is another agent
    assert p["peerRate"] == 3 / 6
    assert p["baselineRounds"] == {"league": 18, "eligible": 12, "peer": 6}
    # the strict rule: distinctive needs the team's interval above the highest baseline
    assert p["teamRate"] == 1.0 and p["distinctive"] is True


def test_peer_rate_is_unavailable_without_event_names():
    casts, rounds, _ = tables()
    no_events = scout(casts, rounds, "A", "lotus", "attack")[0]
    assert no_events["peerRate"] is None and no_events["baselineRounds"]["peer"] is None
    assert no_events["leagueRate"] is not None and no_events["eligibleRate"] is not None
    partial = pd.DataFrame({"series_id": ["sC"], "event": ["E1"]})  # the team's own series has no event
    p = scout(casts, rounds, "A", "lotus", "attack", series_events=partial)[0]
    assert p["peerRate"] is None


def test_baselines_are_none_not_zero_when_nobody_else_played():
    casts, rounds, _ = tables()
    casts, rounds = casts[casts["team_id"] == "A"], rounds[rounds["attacker"] == "A"]
    p = scout(casts, rounds, "A", "lotus", "attack")[0]
    assert p["leagueRate"] is None and p["eligibleRate"] is None
    assert p["distinctive"] is False  # nothing to beat is not evidence of distinctiveness


def test_a_chained_cluster_is_counted_with_the_same_tolerance_as_the_baseline():
    """Casts 120 cm apart chain into one cluster 360 cm wide. Only casts within 150 cm of the centre count,
    for the team and for the others alike, so the team's rate is not inflated by the chain."""
    casts, rounds = [], []
    for g, dx in enumerate([0, 120, 120, 240, 240, 360]):
        rounds.append(_round("sA", f"a{g}", 1, "A", "B"))
        casts.append(_cast("sA", f"a{g}", 1, "A", "viper", "toxic-screen", {**SPOT, "x": 1000.0 + dx}))
    p = scout(pd.DataFrame(casts), pd.DataFrame(rounds), "A", "lotus", "attack")[0]
    assert p["rounds"] == 4 and p["casts"] == 4 and len(p["rounds_refs"]) == 4


def test_rounds_refs_has_one_entry_per_round():
    p = _first()
    assert len(p["rounds_refs"]) == p["rounds"] == 9
    assert set(p["rounds_refs"][0]) == {"series", "game", "round", "clockMs"}
