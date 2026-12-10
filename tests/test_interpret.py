import numpy as np
import pandas as pd

from preread.interpret import analyse_map, order_sites, team_view

FREEZE = 1_000_000


def make(tell: bool, n_games: int = 24, per_game: int = 10, seed: int = 0):
    rng = np.random.default_rng(seed)
    rounds, casts = [], []
    centres = {0: (6000.0, -3000.0), 1: (6000.0, 3000.0)}
    for g in range(n_games):
        for rnd in range(1, per_game + 1):
            site = int(rng.integers(0, 2))
            team = "T1" if g % 2 == 0 else "T2"
            cx, cy = centres[site]
            key = {"series_id": "s", "game_id": f"g{g}", "round_no": rnd}
            rounds.append({**key, "map": "m", "attacker": team, "defender": "D", "freeze_end_ts": FREEZE,
                           "plant_x": cx + rng.normal(0, 150), "plant_y": cy + rng.normal(0, 150),
                           "plant_ts": FREEZE + 40_000})
            # the window is 10 to 20 s before the site is reached, which is at 34 s: casts at 14 to 24 s
            kind = site if tell else int(rng.integers(0, 2))
            pos = [(1000.0, 1000.0), (-1000.0, 3000.0)][kind]
            casts.append({**key, "side": "attacker", "x": pos[0] + rng.normal(0, 100), "y": pos[1] + rng.normal(0, 100),
                          "ts": FREEZE + 18_000, "ability": ["a", "b"][kind], "agent": "viper"})
            casts.append({**key, "side": "attacker", "x": 3000 + rng.normal(0, 900), "y": rng.normal(0, 900),
                          "ts": FREEZE + 2_000, "ability": "z", "agent": "viper"})
    empty_d = pd.DataFrame({"series_id": [], "game_id": [], "round_no": [], "ts": [], "ax": [], "ay": [], "attacker_team": []})
    empty_k = pd.DataFrame({"series_id": [], "game_id": [], "round_no": [], "ts": [], "kx": [], "ky": [], "killer_team": []})
    return pd.DataFrame(rounds), pd.DataFrame(casts), empty_d, empty_k


def test_tell_is_found_and_reliable():
    r, c, d, k = make(tell=True)
    st = analyse_map(r, c, d, k)
    p = st.public
    assert p["status"] == "ok" and p["rounds"] == 240 and p["windowFrom"] == 20.0
    assert p["reliable"] is True and p["gain"]["ciMap"][0] > 0
    abilities_by_site = {(e["site"], e["ability"]) for e in p["evidence"]}
    assert (1, "a") in abilities_by_site and (2, "b") in abilities_by_site
    e = next(e for e in p["evidence"] if e["ability"] == "a")
    assert e["rateAtSite"] > 0.95 and e["rateElsewhere"] < 0.05
    assert isinstance(e["x"], float) and isinstance(e["y"], float)
    assert [s["site"] for s in p["sites"]] == [1, 2]
    assert all(isinstance(s["x"], float) and isinstance(s["y"], float) for s in p["sites"])


def test_no_tell_is_not_reliable():
    r, c, d, k = make(tell=False, seed=3)
    st = analyse_map(r, c, d, k)
    assert st.public["status"] == "ok" and st.public["reliable"] is False


def test_team_view_has_counts_and_thin_flag():
    r, c, d, k = make(tell=True)
    st = analyse_map(r, c, d, k)
    view = team_view(st, "T1")
    mine = next(v for v in view if v["feature"].startswith("a|"))
    assert mine["teamRounds"] > 0 and mine["teamRate"] > 0.95 and mine["leagueRate"] > 0.95
    assert mine["thin"] is False
    assert all(v["teamRounds"] == 0 and v["thin"] for v in team_view(st, "nobody"))


def test_too_few_rounds():
    r, c, d, k = make(tell=True, n_games=3)
    assert analyse_map(r, c, d, k).public["status"] == "too few rounds"


def test_site_order_left_to_right():
    ctr = np.array([[6000.0, 3000.0], [6000.0, -3000.0]])
    assert order_sites(ctr).tolist() == [1, 0]
    stacked = np.array([[6000.0, 0.0], [-2000.0, 100.0]])  # larger x is higher on screen, so site 1 is the top one
    assert order_sites(stacked).tolist() == [0, 1]
