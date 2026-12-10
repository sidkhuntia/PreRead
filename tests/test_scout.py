import pandas as pd
import pytest
from fastapi.testclient import TestClient

from preread.service import api
from preread.service.scout import scout


@pytest.fixture(autouse=True)
def _clear_caches():
    for fn in (api._scout_cached, api.shape_for, api.games_by_team, api.team_meta):
        fn.cache_clear()
    yield


def make_tables():
    rows, rrows = [], []
    for g in range(3):
        for rnd in range(1, 4):
            rrows.append({"series_id": "s1", "game_id": f"g{g}", "round_no": rnd, "map": "lotus",
                          "attacker": "A", "defender": "B", "start_ts": 1_767_225_600_000})
            rows.append({"series_id": "s1", "game_id": f"g{g}", "round_no": rnd, "team_id": "A", "player_id": "p",
                         "agent": "viper", "ability": "toxic-screen", "side": "attacker", "t_ms": 3000,
                         "x": 1000.0, "y": 2000.0, "vx_view": 1.0, "vy_view": 0.0, "vz_view": 0.0,
                         "speed": 0.0, "quality": "ok", "in_grid": True})
    # another team casts from elsewhere, never from this spot
    for g in range(3):
        rrows.append({"series_id": "s2", "game_id": f"h{g}", "round_no": 1, "map": "lotus", "attacker": "C", "defender": "A",
                      "start_ts": 1_767_225_600_000})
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


def test_teams_sorted_by_games_with_league_filter(monkeypatch, tmp_path):
    casts, rounds = make_tables()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    (tmp_path / "meta").mkdir()
    (tmp_path / "meta" / "teams.csv").write_text(
        "title,team_id,name,other_names,series_count,events,first_seen,last_seen\n"
        'val,A,Alpha,,1,"Game Changers NA - Split 1 2026; Game Changers NA - Kickoff 2025",x,y\n'
        "val,B,Bravo,,1,VCT Americas - Stage 1 2025,x,y\n"
        'val,C,Charlie,,1,Game Changers NA - Split 1 2026,x,y\n')
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    client = TestClient(api.app)
    got = client.get("/api/teams", params={"map": "lotus", "league": "Game Changers NA", "year": "2026"}).json()
    assert [t["name"] for t in got] == ["Alpha", "Charlie"]  # Alpha has 3 games as attacker + 3 as defender
    assert got[0]["games"] == 6 and got[1]["games"] == 3
    lg = client.get("/api/leagues").json()
    assert lg[0]["league"] == "Game Changers NA" and lg[0]["years"] == ["2026", "2025"]


def test_mapshape_endpoint_covers_positions(monkeypatch):
    casts, rounds = make_tables()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    client = TestClient(api.app)
    assert client.get("/api/mapshape", params={"map": "lotus"}).json()["path"].startswith("M")


def test_low_rate_flag_follows_the_casts():
    casts, rounds = make_tables()
    casts["lowrate"] = False
    assert scout(casts, rounds, "A", "lotus", "attack")[0]["lowRateSource"] is False
    casts["lowrate"] = casts["team_id"] == "A"
    assert scout(casts, rounds, "A", "lotus", "attack")[0]["lowRateSource"] is True


def test_mirror_lists_cloud9_teams_with_precision(monkeypatch, tmp_path):
    casts, rounds = make_tables()
    casts["lowrate"] = casts["team_id"] == "A"
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    (tmp_path / "meta").mkdir()
    (tmp_path / "meta" / "teams.csv").write_text(
        "title,team_id,name,other_names,series_count,events,first_seen,last_seen\n"
        "val,A,Cloud9,,1,VCT Americas - Stage 1 2025,x,y\nval,B,Bravo,,1,x - y 2026,x,y\nval,C,Cloud9 GC,,1,x - y 2026,x,y\n")
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    got = TestClient(api.app).get("/api/mirror").json()
    assert {g["name"]: g["lowRate"] for g in got} == {"Cloud9": True, "Cloud9 GC": False}
