"""Evidence correctness (FOCUS_PLAN 4B): the earlier definition, ability-data eligibility, extraction flags.

Synthetic tables only. Nothing here reads GRID data or a cache.
"""
import math

import orjson
import pandas as pd
import zstandard

from preread.eligibility import observed_mask, observed_rounds
from preread.ingest.report import build_report
from preread.ingest.series import extract_series
from preread.service.scout import earlier_evaluation, scout

HOUR = 3_600_000
T0 = 1_767_225_600_000
SPOT = {"agent": "viper", "ability": "toxic-screen", "x": 1000.0, "y": 2000.0,
        "vx_view": 1.0, "vy_view": 0.0, "vz_view": 0.0}
ELSEWHERE = {**SPOT, "x": 5000.0, "y": 5000.0, "vx_view": 0.0, "vy_view": 1.0}


def cast(game, rnd, team, spot, series="s", t_ms=3000):
    return {"series_id": series, "game_id": game, "round_no": rnd, "team_id": team, "player_id": f"p{team}",
            "side": "attacker", "t_ms": t_ms, "speed": 0.0, "quality": "ok", "in_grid": True, **spot}


def rnd(game, n, att, de="Z", series="s", start=T0, **extra):
    return {"series_id": series, "game_id": game, "round_no": n, "map": "lotus", "attacker": att, "defender": de,
            "start_ts": start, **extra}


def league(n_games=4, rounds=4, spot=ELSEWHERE):
    """Another team, never casting from SPOT, so every comparison rate exists and is 0."""
    c, r = [], []
    for g in range(n_games):
        for n in range(1, rounds + 1):
            r.append(rnd(f"o{g}", n, "O", series="so", start=T0 + g * HOUR))
            c.append(cast(f"o{g}", n, "O", spot, series="so"))
    return c, r


def team_a(spot_for_game, n_games=9, rounds=3, series_start=T0):
    """Team A attacks `n_games` games in time order, `rounds` rounds each. spot_for_game(g) is its cast or None."""
    c, r = [], []
    for g in range(n_games):
        for n in range(1, rounds + 1):
            r.append(rnd(f"a{g}", n, "A", series=f"sa{g}", start=series_start + g * HOUR))
            sp = spot_for_game(g)
            if sp is not None:
                c.append(cast(f"a{g}", n, "A", sp, series=f"sa{g}"))
    return c, r


def tables(a_cast_rounds, other=True):
    c, r = a_cast_rounds
    if other:
        oc, orr = league()
        c, r = c + oc, r + orr
    return pd.DataFrame(c), pd.DataFrame(r)


def keep_earlier(out):
    """The part of a placement that depends only on the earlier games and the comparison population."""
    e = dict(out["earlier"])
    for k in ("later", "laterRate", "laterInterval", "cleared"):
        e.pop(k)
    return e


# ---- changing later games leaves the earlier candidates and their criteria alone -----------------------------------

def test_changing_later_games_leaves_the_earlier_candidates_and_criteria_unchanged():
    # 9 games, 3 later. Same setup earlier; later games either repeat it or drop it.
    repeat = scout(*tables(team_a(lambda g: SPOT)), "A", "lotus", "attack")
    dropped = scout(*tables(team_a(lambda g: SPOT if g < 6 else ELSEWHERE)), "A", "lotus", "attack")
    a = next(p for p in repeat if p["ability"] == "toxic-screen")
    b = next(p for p in dropped if p["ability"] == "toxic-screen")
    assert keep_earlier(a) == keep_earlier(b)
    assert a["earlier"]["rounds"] == 18 and a["earlier"]["games"] == 6 and a["earlier"]["teamRounds"] == 18
    assert a["earlier"]["teamRate"] == 1.0 and a["earlier"]["leagueRate"] == 0.0
    # the later numbers are what changed
    assert a["heldOut"] == {"hits": 9, "rounds": 9, "games": 3} and a["repeated"] is True
    assert b["heldOut"] == {"hits": 0, "rounds": 9, "games": 3} and b["repeated"] is False
    ev_a = earlier_evaluation(*tables(team_a(lambda g: SPOT)), "A", "lotus", "attack")
    ev_b = earlier_evaluation(*tables(team_a(lambda g: SPOT if g < 6 else ELSEWHERE)), "A", "lotus", "attack")
    strip = lambda ev: [{k: v for k, v in r.items() if k not in ("later", "laterRate", "laterInterval", "cleared", "displayed")}
                        for r in ev["rows"]]
    assert strip(ev_a) == strip(ev_b) and ev_a["candidates"] == ev_b["candidates"] == 1


def test_the_later_check_counts_the_earlier_spot_not_the_full_history_spot():
    """Later games shift the aim by 10 degrees. The earlier spot, aim included, is what gets counted."""
    shifted = {**SPOT, "vx_view": math.cos(math.radians(10)), "vy_view": math.sin(math.radians(10))}
    out = scout(*tables(team_a(lambda g: SPOT if g < 6 else shifted)), "A", "lotus", "attack")
    early = [p for p in out if p["earlier"]]
    assert early and all(p["heldOut"] == {"hits": 0, "rounds": 9, "games": 3} for p in early)
    assert all(p["repeated"] is False for p in early)
    assert all(p["earlier"]["aim"] == [1.0, 0.0, 0.0] for p in early)  # the fixed earlier aim, not a refitted one


def test_a_disappearing_habit_stays_in_the_evaluation_totals():
    """Later casts chain onto the earlier cluster, moving its centre 200+ cm. The earlier candidate no
    longer shows on all games, but it is still evaluated, and it is not silently dropped from the totals."""
    def team():
        c, r = [], []
        for g in range(9):
            for n in range(1, 5):
                r.append(rnd(f"a{g}", n, "A", series=f"sa{g}", start=T0 + g * HOUR))
                if g < 6 and n > 1:
                    continue  # earlier games: one cast per game, from 1000
                x = 1000.0 if g < 6 else 1140.0 + 140.0 * (n - 1)  # later: 1140, 1280, 1420, 1560 (a chain)
                c.append(cast(f"a{g}", n, "A", {**SPOT, "x": x}, series=f"sa{g}"))
        return c, r
    ev = earlier_evaluation(*tables(team()), "A", "lotus", "attack")
    assert ev["candidates"] == 1 and ev["disappeared"] == 1 and ev["stillDisplayed"] == 0
    row = ev["rows"][0]
    assert row["displayed"] is False and row["x"] == 1000.0 and row["rounds"] == 6 and row["teamRounds"] == 24
    assert row["later"]["rounds"] == 12 and row["later"]["hits"] == 3  # only the round 1 casts (1140) stay within 150 cm
    assert ev["cleared"] + ev["notCleared"] + ev["couldNotCheck"] == ev["candidates"]


def test_evaluation_totals_add_up_and_state_the_comparison_dates():
    ev = earlier_evaluation(*tables(team_a(lambda g: SPOT)), "A", "lotus", "attack")
    assert (ev["candidates"], ev["stillDisplayed"], ev["cleared"]) == (1, 1, 1)
    assert (ev["earlierGames"], ev["laterGames"]) == (6, 3)
    assert ev["firstLaterStart"] == "2026-01-01T06:00:00Z"
    cd = ev["comparisonDates"]
    assert cd["from"] == "2026-01-01T00:00:00Z" and cd["to"] == "2026-01-01T03:00:00Z" and cd["rounds"] == 16


# ---- unavailable comparisons, ties, no split -----------------------------------------------------------------------

def test_unavailable_comparison_is_could_not_check_never_cleared():
    out = scout(*tables(team_a(lambda g: SPOT), other=False), "A", "lotus", "attack")
    p = next(p for p in out if p["ability"] == "toxic-screen")
    assert p["leagueRate"] is None and p["earlier"]["leagueRate"] is None
    assert p["heldOut"] == {"hits": 9, "rounds": 9, "games": 3}  # the later count exists
    assert p["repeated"] is None and p["earlier"]["cleared"] is None  # but there is nothing to compare it with
    ev = earlier_evaluation(*tables(team_a(lambda g: SPOT), other=False), "A", "lotus", "attack")
    assert (ev["cleared"], ev["notCleared"], ev["couldNotCheck"]) == (0, 0, 1)


def test_tied_game_start_times_at_the_boundary_give_no_earlier_check():
    c, r = team_a(lambda g: SPOT)
    r = [{**x, "start_ts": T0 + (6 if x["game_id"] in ("a5", "a6") else int(x["game_id"][1:])) * HOUR} for x in r]
    cc, rr = tables((c, r))
    out = scout(cc, rr, "A", "lotus", "attack")
    assert out and all(p["earlier"] is None and p["heldOut"] is None and p["repeated"] is None for p in out)
    assert earlier_evaluation(cc, rr, "A", "lotus", "attack") is None


def test_ties_inside_the_earlier_games_do_not_block_the_split():
    c, r = team_a(lambda g: SPOT)
    r = [{**x, "start_ts": T0 if x["game_id"] in ("a0", "a1") else x["start_ts"]} for x in r]
    cc, rr = tables((c, r))
    assert earlier_evaluation(cc, rr, "A", "lotus", "attack")["laterGames"] == 3


# ---- ability data eligibility --------------------------------------------------------------------------------------

def _with_flag(rounds: pd.DataFrame, missing_games: set[str]) -> pd.DataFrame:
    rounds = rounds.copy()
    rounds["ability_data"] = ~rounds["game_id"].isin(missing_games)
    return rounds


def test_rounds_without_ability_data_are_not_counted_as_zero_casts():
    casts, rounds = tables(team_a(lambda g: SPOT if g not in (7, 8) else None))
    # games a7 and a8 (later) have no casts. Flagged as having no ability data, they must leave the denominator.
    flagged = scout(casts, _with_flag(rounds, {"a7", "a8"}), "A", "lotus", "attack")[0]
    assert flagged["teamRounds"] == 21 and flagged["unobservedRounds"] == 6
    # 7 observed games: the last two (a5, a6) are the later games
    assert flagged["teamRate"] == 1.0 and flagged["heldOut"] == {"hits": 6, "rounds": 6, "games": 2}
    assert flagged["repeated"] is not None
    # Genuine zero casts: the supplement covers those games, so they count and the rate falls.
    genuine = scout(casts, _with_flag(rounds, set()), "A", "lotus", "attack")[0]
    assert genuine["teamRounds"] == 27 and genuine["unobservedRounds"] == 0
    assert genuine["teamRate"] == 21 / 27 and genuine["heldOut"] == {"hits": 3, "rounds": 9, "games": 3}


def test_comparison_teams_get_the_same_eligibility_rule():
    casts, rounds = tables(team_a(lambda g: SPOT))
    all_seen = scout(casts, _with_flag(rounds, set()), "A", "lotus", "attack")[0]
    half = scout(casts, _with_flag(rounds, {"o2", "o3"}), "A", "lotus", "attack")[0]
    assert all_seen["baselineRounds"]["league"] == 16 and half["baselineRounds"]["league"] == 8
    assert half["comparisonDates"]["rounds"] == 8
    # nobody's rounds are available to compare with: unavailable, not zero
    none = scout(casts, _with_flag(rounds, {"o0", "o1", "o2", "o3"}), "A", "lotus", "attack")[0]
    assert none["leagueRate"] is None and none["baselineRounds"]["league"] == 0 and none["distinctive"] is False


def test_a_game_without_ability_data_cannot_be_the_later_game():
    """If the last game has no ability data it is not a later game at all, rather than a game of zero casts."""
    casts, rounds = tables(team_a(lambda g: SPOT if g < 8 else None))
    out = scout(casts, _with_flag(rounds, {"a8"}), "A", "lotus", "attack")[0]
    assert out["earlier"]["teamRounds"] + out["heldOut"]["rounds"] == 24  # 8 observed games, none for a8
    assert out["repeated"] is True


def test_older_tables_without_the_flag_infer_it_from_the_casts():
    casts, rounds = tables(team_a(lambda g: SPOT if g != 4 else None))
    assert "ability_data" not in rounds.columns
    got = observed_mask(rounds, casts)
    assert not got[rounds["game_id"] == "a4"].any() and got[rounds["game_id"] != "a4"].all()
    assert len(observed_rounds(rounds, casts)) == len(rounds) - 3
    empty = observed_mask(rounds, casts.iloc[0:0])
    assert not empty.any()


def test_flag_wins_over_inference_and_missing_values_fall_back():
    casts, rounds = tables(team_a(lambda g: SPOT))
    rounds = rounds.copy()
    rounds["ability_data"] = pd.array([False if g == "a0" else None for g in rounds["game_id"]], dtype="object")
    got = observed_mask(rounds, casts)
    assert not got[rounds["game_id"] == "a0"].any()          # the flag says no
    assert got[rounds["game_id"] != "a0"].all()               # no flag: inferred from the casts


def test_sequences_use_only_observed_rounds():
    from test_sequences import alternating, build  # synthetic builders, already in the repo
    casts, rounds = build(alternating)
    base = scout(casts, rounds, "A", "lotus", "attack")
    seq = next(p["sequence"] for p in base if p["sequence"])
    assert seq["earlier"] == {"hits": 16, "rounds": 16, "teamRate": 0.5}
    # a game with no ability data: its planted rounds must not enter the team's rate or the sequence
    flagged = rounds.assign(ability_data=rounds["game_id"] != "g0")
    again = scout(casts, flagged, "A", "lotus", "attack")
    seq2 = next(p["sequence"] for p in again if p["sequence"])
    # g0 is gone from the sequence's rounds; the 11 observed games split 8 earlier and 3 later
    assert seq2["rounds"] == seq["rounds"] - 2 and seq2["earlier"]["rounds"] == 16
    assert not any(r["game"] == "g0" for r in seq2["roundRefs"]) and any(r["game"] == "g0" for r in seq["roundRefs"])


def test_sequence_earlier_counts_do_not_move_when_later_games_change():
    from test_sequences import alternating, build

    def flips(g, r):
        return (2, True) if (r % 2 == 0 and g < 8) else ((1, True) if r % 2 == 0 else (1, False))
    a = next(p["sequence"] for p in scout(*build(alternating), "A", "lotus", "attack") if p["sequence"])
    b = next(p["sequence"] for p in scout(*build(flips), "A", "lotus", "attack") if p["sequence"])
    assert a["earlier"] == b["earlier"] and a["adjustedP"] == b["adjustedP"]
    assert a["validated"] is True and b["validated"] is False


# ---- extraction: missing supplements, rolled-back games, whole-series failures -------------------------------------

def _zst(path, records):
    path.parent.mkdir(parents=True, exist_ok=True)
    with zstandard.open(path, "wb") as fh:
        for rec in records:
            fh.write(orjson.dumps(rec) + b"\n")


def _teams():
    return [
        {"id": "T1", "name": "Alpha", "side": "attacker", "score": 0, "players": [{"id": "P1", "name": "A", "character": {"id": "viper"}}]},
        {"id": "T2", "name": "Bravo", "side": "defender", "score": 0, "players": [{"id": "P2", "name": "B", "character": {"id": "omen"}}]},
    ]


def _round_events(gid, start):
    return [
        {"occurredAt": f"2026-04-12T{start}:00.000Z", "events": [{
            "type": "game-started-round",
            "actor": {"id": gid, "state": {"map": {"name": "lotus"}, "startedAt": f"2026-04-12T{start}:00.000Z",
                                           "teams": _teams()},
                      "stateDelta": {"segments": [{"sequenceNumber": 1}]}},
            "seriesStateDelta": {"games": [{"id": gid}]}}]},
        {"occurredAt": f"2026-04-12T{start}:10.000Z", "events": [
            {"type": "round-ended-freezetime", "seriesStateDelta": {"games": [{"id": gid}]}},
            {"type": "team-won-round", "actor": {"id": "T1"}, "seriesStateDelta": {"games": [{"id": gid}]}}]},
    ]


def _frame(off):
    return {"offset_ms": off, "position": {"x": 1.0, "y": 2.0, "z": 3.0}, "view": {"x": 1.0, "y": 0.0, "z": 0.0},
            "velocity": {}}


def _supp(gid, at):
    return {"game_id": gid, "player_id": "P1", "ability": "toxic-screen", "slot": "C", "in_grid": True,
            "occurred_at": f"2026-04-12T{at}.000Z", "quality": "ok",
            "frame_before": _frame(-100), "frame_after": _frame(100),
            "interpolated": {"position": {"x": 1.0, "y": 2.0, "z": 3.0}, "view": {"x": 1.0, "y": 0.0, "z": 0.0},
                             "velocity": {}}}


def _feed(path):
    ev = []
    for gid, start in (("G1", "20:00"), ("G2", "21:00"), ("G_BAD", "19:00")):
        ev += _round_events(gid, start)
    ev.insert(2, {"occurredAt": "2026-04-12T19:00:20.000Z", "events": [
        {"type": "series-!started-game", "actor": {"id": "G_BAD"}, "seriesStateDelta": {"games": [{"id": "G_BAD"}]}}]})
    ev.sort(key=lambda e: e["occurredAt"])
    _zst(path, ev)


def test_extraction_flags_rounds_by_supplement_coverage_and_drops_rolled_back_games(monkeypatch, tmp_path):
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    _feed(tmp_path / "val" / "events_9100_grid.jsonl.zst")
    # the supplement covers G1 (one cast) and the rolled-back game, but says nothing about G2
    _zst(tmp_path / "val-ability-supplements" / "9100.jsonl.zst",
         [_supp("G1", "20:00:20"), _supp("G_BAD", "19:00:12")])
    out = extract_series("9100")
    flags = {r["game_id"]: r["ability_data"] for r in out["rounds"]}
    assert flags == {"G1": True, "G2": False}  # G_BAD is gone, G2 has unknown casts (not zero casts)
    assert {c["game_id"] for c in out["casts"]} == {"G1"} and len(out["casts"]) == 1


def test_extraction_without_a_supplement_marks_every_round_as_unobserved(monkeypatch, tmp_path):
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    _feed(tmp_path / "val" / "events_9101_grid.jsonl.zst")
    out = extract_series("9101")
    assert out["casts"] == [] and {r["ability_data"] for r in out["rounds"]} == {False}


def test_a_covered_game_with_no_usable_cast_is_still_observed(monkeypatch, tmp_path):
    """The supplement lists a cast whose frames were too far away to use. The game is covered: casts were looked for."""
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    _feed(tmp_path / "val" / "events_9102_grid.jsonl.zst")
    unusable = {**_supp("G1", "20:00:20"), "quality": "missing_both", "interpolated": None}
    _zst(tmp_path / "val-ability-supplements" / "9102.jsonl.zst", [unusable])
    out = extract_series("9102")
    assert out["casts"] == [] and {r["game_id"]: r["ability_data"] for r in out["rounds"]} == {"G1": True, "G2": False}


def test_extraction_report_separates_failed_series_from_missing_ability_data():
    ok = {"rounds": [{"ability_data": True}, {"ability_data": True}]}
    none = {"rounds": [{"ability_data": False}]}
    some = {"rounds": [{"ability_data": True}, {"ability_data": False}]}
    rep = build_report([("1", ok, None), ("2", none, None), ("3", some, None), ("4", None, "ValueError('bad')")])
    assert rep["series"] == 4
    assert rep["seriesFailed"] == [{"series_id": "4", "error": "ValueError('bad')"}]
    assert rep["seriesWithoutAbilityData"] == ["2"] and rep["seriesPartlyWithoutAbilityData"] == ["3"]
    assert (rep["rounds"], rep["roundsWithoutAbilityData"]) == (5, 2)
