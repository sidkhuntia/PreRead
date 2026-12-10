import pandas as pd
from fastapi.testclient import TestClient

from preread.service import api
from preread.service.scout import scout


def make_tables():
    rows, rrows = [], []
    for g in range(3):
        for rnd in range(1, 4):
            rrows.append({"series_id": "s1", "game_id": f"g{g}", "round_no": rnd, "map": "lotus",
                          "attacker": "A", "defender": "B"})
            rows.append({"series_id": "s1", "game_id": f"g{g}", "round_no": rnd, "team_id": "A", "player_id": "p",
                         "agent": "viper", "ability": "toxic-screen", "side": "attacker", "t_ms": 3000,
                         "x": 1000.0, "y": 2000.0, "vx_view": 1.0, "vy_view": 0.0, "vz_view": 0.0,
                         "speed": 0.0, "quality": "ok", "in_grid": True})
    # another team casts from elsewhere, never from this spot
    for g in range(3):
        rrows.append({"series_id": "s2", "game_id": f"h{g}", "round_no": 1, "map": "lotus", "attacker": "C", "defender": "A"})
        rows.append({"series_id": "s2", "game_id": f"h{g}", "round_no": 1, "team_id": "C", "player_id": "q",
                     "agent": "viper", "ability": "toxic-screen", "side": "attacker", "t_ms": 3000,
                     "x": 5000.0, "y": 5000.0, "vx_view": 0.0, "vy_view": 1.0, "vz_view": 0.0,
                     "speed": 0.0, "quality": "ok", "in_grid": True})
    return pd.DataFrame(rows), pd.DataFrame(rrows)


def test_scout_finds_placement_with_league_baseline():
    casts, rounds = make_tables()
    out = scout(casts, rounds, "A", "lotus", "attack")
    assert len(out) == 1
    p = out[0]
    assert (p["casts"], p["games"], p["rounds"]) == (9, 3, 9)
    assert p["teamRounds"] == 9 and p["teamRate"] == 1.0 and p["leagueRate"] == 0.0
    assert len(p["rounds_refs"]) == 9 and p["landing"] == "aim only"


def test_scout_other_side_is_empty():
    casts, rounds = make_tables()
    assert scout(casts, rounds, "A", "lotus", "defense") == []


def test_api_scout_endpoint(monkeypatch):
    casts, rounds = make_tables()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    client = TestClient(api.app)
    r = client.get("/api/scout", params={"team": "A", "map": "lotus", "side": "attack"})
    assert r.status_code == 200
    body = r.json()
    assert body["placements"][0]["rounds"] == 9 and 0 <= body["placements"][0]["mx"] <= 100
    assert client.get("/api/scout", params={"team": "A", "map": "lotus", "side": "bad"}).status_code == 422


def test_api_teams_and_maps(monkeypatch, tmp_path):
    casts, rounds = make_tables()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    client = TestClient(api.app)
    assert client.get("/api/maps").json() == ["lotus"]
    ids = {t["id"] for t in client.get("/api/teams", params={"map": "lotus"}).json()}
    assert ids == {"A", "B", "C"}
