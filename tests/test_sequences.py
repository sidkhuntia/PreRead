"""Chronological validation, held-out persistence and utility sequences, on synthetic tables only."""
import math

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from preread.service import api
from preread.service.scout import scout, sequence_study
from preread.validation import binom_sf, chrono_split, holm_adjust, hypergeom_sf

HOUR = 3_600_000
T0 = 1_767_225_600_000
SITE = {1: (9000.0, 0.0), 2: (0.0, 0.0)}  # screen order sorts these two sites by -x
P1 = {"agent": "viper", "ability": "toxic-screen", "x": 1000.0, "y": 2000.0, "vx_view": 1.0, "vy_view": 0.0, "vz_view": 0.0}
P2 = {"agent": "omen", "ability": "paranoia", "x": 1500.0, "y": 3500.0, "vx_view": 0.0, "vy_view": 1.0, "vz_view": 0.0}
P3 = {"agent": "cypher", "ability": "trapwire", "x": 10.0, "y": -10.0, "vx_view": 0.0, "vy_view": 1.0, "vz_view": 0.0}


def cast(series, game, rnd, team, spot, t_ms):
    return {"series_id": series, "game_id": game, "round_no": rnd, "team_id": team, "player_id": f"p{spot['agent']}",
            "side": "attacker", "t_ms": t_ms, "speed": 0.0, "quality": "ok", "in_grid": True, **spot}


def rnd_row(series, game, rnd, att, de, start, site, jitter=0):
    cx, cy = SITE[site]
    return {"series_id": series, "game_id": game, "round_no": rnd, "map": "lotus", "attacker": att, "defender": de,
            "start_ts": start, "freeze_end_ts": start + 1000, "plant_ts": start + 1000 + 30_000,
            "plant_x": cx + jitter, "plant_y": cy - jitter}


def build(site_for, n_games=12, rounds=4, with_p3=True, order=("p1", "p2")):
    """Team A attacks `n_games` games in time order. site_for(game_index, round_no) -> (site, has_sequence).

    Sequence rounds cast P1 at 3 s and P2 at 8 s (swap with order=("p2", "p1")), plus a trapwire inside site 2.
    Other rounds cast P1 only. Team C supplies plants on both sites so the sites can be clustered.
    """
    crows, rrows = [], []
    for g in range(n_games):
        start = T0 + g * HOUR
        for r in range(1, rounds + 1):
            site, seq = site_for(g, r)
            rrows.append(rnd_row(f"s{g}", f"g{g}", r, "A", "B", start + r * 1000, site, jitter=(r % 3) * 20))
            first, second = (P1, P2) if order == ("p1", "p2") else (P2, P1)
            if seq:
                crows.append(cast(f"s{g}", f"g{g}", r, "A", first, 3000))
                crows.append(cast(f"s{g}", f"g{g}", r, "A", second, 8000))
                if with_p3:
                    crows.append(cast(f"s{g}", f"g{g}", r, "A", P3, 6000))
            else:
                crows.append(cast(f"s{g}", f"g{g}", r, "A", P1, 3000))
    for k in range(12):  # other team, plants on both sites, one unrelated cast
        for r in range(1, 6):
            rrows.append(rnd_row(f"o{k}", f"og{k}", r, "C", "B", T0 + k * HOUR + r * 1000, 1 + (r % 2), jitter=(r % 3) * 20))
        crows.append(cast(f"o{k}", f"og{k}", 1, "C", {**P1, "x": 7000.0}, 3000))
    return pd.DataFrame(crows), pd.DataFrame(rrows)


def alternating(g, r):  # half the rounds run the sequence and go to site 2, the rest go to site 1
    return (2, True) if r % 2 == 0 else (1, False)


def sequence_of(out, label):
    return next((p["sequence"] for p in out if p["sequence"] and p["sequence"]["label"] == label), None)


# ---- chronological split and statistics ---------------------------------------------------------

def test_chrono_split_is_strictly_later_and_refuses_ties_and_thin_data():
    s = pd.Series({"g1": 10, "g2": 20, "g3": 30, "g4": 40, "g5": 50, "g6": 60})
    sp = chrono_split(s)
    assert sp.train == ("g1", "g2", "g3", "g4") and sp.test == ("g5", "g6")
    assert chrono_split(pd.Series({"g1": 1, "g2": 2})) is None
    assert chrono_split(pd.Series({"g1": 1, "g2": 2, "g3": 2})) is None  # tie at the boundary
    assert chrono_split(pd.Series({"g1": 1.0, "g2": 2.0, "g3": float("nan")})) is None


def test_exact_tests_and_holm():
    assert math.isclose(hypergeom_sf(2, 2, 2, 4), 1 / 6)
    assert hypergeom_sf(3, 2, 5, 10) == 0.0
    assert math.isclose(binom_sf(3, 3, 0.5), 0.125)
    assert holm_adjust([0.01, 0.04, 0.03]) == pytest.approx([0.03, 0.06, 0.06])
    assert holm_adjust([0.6]) == [0.6]


# ---- held-out placement persistence --------------------------------------------------------------

def test_held_out_counts_later_games_and_never_uses_them_for_discovery():
    casts, rounds = build(alternating, with_p3=False)
    # A spot that exists only in the last two games is discovered on all games but cannot be validated.
    late = []
    for g in (10, 11):
        for r in range(1, 5):
            late.append(cast(f"s{g}", f"g{g}", r, "A", {**P2, "ability": "late-spot", "x": 4000.0, "agent": "sova"}, 5000))
    casts = pd.concat([casts, pd.DataFrame(late)], ignore_index=True)
    out = scout(casts, rounds, "A", "lotus", "attack")
    p1 = next(p for p in out if p["ability"] == "toxic-screen")
    # 12 games, one third (4) are later games; 4 rounds each; P1 is cast in every round
    assert p1["heldOut"] == {"hits": 16, "rounds": 16, "games": 4}
    assert next(p for p in out if p["ability"] == "late-spot")["heldOut"] is None
    assert p1["repeated"] is True


def test_held_out_shows_a_spot_that_stops_being_used():
    casts, rounds = build(alternating, with_p3=False)
    casts = casts[~((casts["ability"] == "paranoia") & casts["game_id"].isin([f"g{g}" for g in range(8, 12)]))]
    p2 = next(p for p in scout(casts, rounds, "A", "lotus", "attack") if p["ability"] == "paranoia")
    assert p2["heldOut"] == {"hits": 0, "rounds": 16, "games": 4}
    assert p2["repeated"] is False


def test_no_held_out_without_a_strict_time_order():
    casts, rounds = build(alternating, with_p3=False)
    rounds["start_ts"] = T0  # every game starts at the same time
    out = scout(casts, rounds, "A", "lotus", "attack")
    assert out and all(p["heldOut"] is None and p["repeated"] is None and p["sequence"] is None for p in out)


# ---- sequences ----------------------------------------------------------------------------------

def test_sequence_is_found_in_order_validated_and_linked_to_its_rounds():
    casts, rounds = build(alternating)
    out = scout(casts, rounds, "A", "lotus", "attack")
    seq = sequence_of(out, "Toxic Screen then Paranoia")
    assert seq is not None
    assert seq["site"] == 2 and seq["rounds"] == 24 and seq["hits"] == 24  # 12 games x 2 sequence rounds, all at site 2
    assert seq["teamRate"] == 0.5
    assert seq["validated"] is True
    assert len(seq["roundRefs"]) == seq["rounds"]
    assert set(seq["roundRefs"][0]) == {"series", "game", "round", "clockMs"} and seq["roundRefs"][0]["clockMs"] == 8000
    assert seq["later"] == {"hits": 8, "rounds": 8, "games": 4}
    assert 0 < seq["adjustedP"] <= 0.05
    by_id = {p["id"]: p for p in out}
    assert [by_id[i]["ability"] for i in seq["members"]] == ["toxic-screen", "paranoia"]
    # attached to both members
    assert sequence_of(out, "Toxic Screen then Paranoia") is by_id[seq["members"][0]]["sequence"]


def test_order_matters_and_in_site_spots_are_excluded():
    casts, rounds = build(alternating)
    out = scout(casts, rounds, "A", "lotus", "attack")
    labels = {p["sequence"]["label"] for p in out if p["sequence"]}
    assert "Paranoia then Toxic Screen" not in labels
    assert not any("Trapwire" in lab for lab in labels)  # cast inside the site area, trivially names the site
    casts2, rounds2 = build(alternating, order=("p2", "p1"))
    labels2 = {p["sequence"]["label"] for p in scout(casts2, rounds2, "A", "lotus", "attack") if p["sequence"]}
    assert "Paranoia then Toxic Screen" in labels2 and "Toxic Screen then Paranoia" not in labels2


def test_sequence_not_confirmed_when_later_games_go_the_other_way():
    def flips(g, r):
        return (2, True) if (r % 2 == 0 and g < 8) else ((1, True) if r % 2 == 0 else (1, False))
    casts, rounds = build(flips)
    seq = sequence_of(scout(casts, rounds, "A", "lotus", "attack"), "Toxic Screen then Paranoia")
    assert seq is not None and seq["validated"] is False
    assert seq["later"]["hits"] == 0 and seq["later"]["rounds"] == 8


def test_sequence_is_not_testable_when_it_hardly_appears_later():
    def stops(g, r):
        return (2, True) if (r % 2 == 0 and g < 8) else (1, False)
    casts, rounds = build(stops)
    seq = sequence_of(scout(casts, rounds, "A", "lotus", "attack"), "Toxic Screen then Paranoia")
    assert seq is not None and seq["validated"] is None  # fewer than 3 later rounds, so no claim either way
    assert seq["later"]["rounds"] == 0


def test_no_sequence_when_the_site_does_not_depend_on_the_utility():
    def indifferent(g, r):
        return (1 + (g + r) % 2, r % 2 == 0)  # sites alternate on their own, sequence on even rounds
    casts, rounds = build(indifferent)
    out = scout(casts, rounds, "A", "lotus", "attack")
    assert out and not any(p["sequence"] for p in out)


def test_site_shuffle_null_finds_nothing():
    casts, rounds = build(alternating)
    assert sequence_study(casts, rounds, "A", "lotus")  # the real link is found
    for seed in range(5):
        assert sequence_study(casts, rounds, "A", "lotus", shuffle_seed=seed) == []


def test_sequences_need_game_support_and_the_attack_side():
    casts, rounds = build(alternating, n_games=3)  # only 2 earlier games: the support rule needs 3
    out = scout(casts, rounds, "A", "lotus", "attack")
    assert not any(p["sequence"] for p in out)
    casts, rounds = build(alternating)
    assert all(p["sequence"] is None for p in scout(casts, rounds, "A", "lotus", "defense"))


def test_sequences_are_unavailable_without_plant_columns():
    casts, rounds = build(alternating)
    rounds = rounds.drop(columns=["plant_x", "plant_y", "plant_ts"])
    out = scout(casts, rounds, "A", "lotus", "attack")
    assert out and all(p["sequence"] is None for p in out)


# ---- API contract -------------------------------------------------------------------------------

def test_api_scout_exposes_the_additive_fields(monkeypatch, tmp_path):
    casts, rounds = build(alternating)
    for fn in (api._scout_cached, api.shape_for, api.series_events):
        fn.cache_clear()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("PREREAD_CACHE", str(tmp_path))
    body = TestClient(api.app).get("/api/scout", params={"team": "A", "map": "lotus", "side": "attack"}).json()
    p = next(x for x in body["placements"] if x["ability"] == "toxic-screen")
    for rate in ("peerRate", "eligibleRate"):
        assert rate in p and (p[rate] is None or 0 <= p[rate] <= 1)
    assert p["peerRate"] is None  # no event names in this fixture
    assert set(p["heldOut"]) == {"hits", "rounds", "games"}
    assert set(p["sequence"]) >= {"label", "hits", "rounds", "site", "teamRate", "validated", "roundRefs"}
    assert p["sequence"]["hits"] <= p["sequence"]["rounds"] == len(p["sequence"]["roundRefs"])
    for fn in (api._scout_cached, api.shape_for, api.series_events):
        fn.cache_clear()
