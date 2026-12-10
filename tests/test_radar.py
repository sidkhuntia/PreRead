import pandas as pd
from fastapi.testclient import TestClient

from preread.radar import radar
from preread.service import api


def make(games_per_window: int = 5, rounds_per_game: int = 10):
    casts, rrows = [], []
    for win, sid in (("ref", "s1"), ("cur", "s2")):
        for g in range(games_per_window):
            for rnd in range(1, rounds_per_game + 1):
                key = {"series_id": sid, "game_id": f"{sid}g{g}", "round_no": rnd}
                rrows.append({**key, "map": "lotus", "attacker": "A", "defender": "B", "start_ts": 1_767_225_600_000})
                spots = [("toxic-screen", 1000.0, 2000.0, 1.0, 0.0)]  # kept in both windows
                spots.append(("trapwire", 3000.0, 100.0, 0.0, 1.0) if win == "ref" else ("shear", -2000.0, 500.0, 0.0, -1.0))
                for ab, x, y, vx, vy in spots:
                    casts.append({**key, "team_id": "A", "player_id": "p", "agent": "viper", "ability": ab,
                                  "side": "attacker", "t_ms": 3000, "x": x, "y": y, "vx_view": vx, "vy_view": vy,
                                  "vz_view": 0.0, "speed": 0.0, "quality": "ok", "in_grid": True})
    return pd.DataFrame(casts), pd.DataFrame(rrows)


def test_new_dropped_and_kept_with_counts():
    casts, rounds = make()
    out = radar(casts, rounds, "A", "lotus", "attack", {"s1"}, {"s2"})
    by = {i["ability"]: i for i in out["items"]}
    assert by["shear"]["status"] == "new" and by["shear"]["ref"]["rounds"] == 0 and by["shear"]["cur"]["rounds"] == 50
    assert by["trapwire"]["status"] == "dropped" and by["trapwire"]["ref"]["rounds"] == 50 and by["trapwire"]["cur"]["rounds"] == 0
    assert by["toxic-screen"]["status"] == "kept"
    assert out["reference"]["rounds"] == 50 and out["current"]["games"] == 5
    assert out["tooThin"] is False and [i["status"] for i in out["items"]][:2] == ["new", "dropped"]


def test_thin_windows_are_flagged():
    casts, rounds = make(games_per_window=3, rounds_per_game=10)  # 30 rounds per window
    out = radar(casts, rounds, "A", "lotus", "attack", {"s1"}, {"s2"})
    assert out["tooThin"] is True and out["reference"]["thin"] and all(i["thin"] for i in out["items"])


def test_empty_window_returns_no_items():
    casts, rounds = make()
    out = radar(casts, rounds, "A", "lotus", "attack", {"nope"}, {"s2"})
    assert out["items"] == [] and out["tooThin"] and "no rounds" in out["reason"]


def test_same_window_is_all_kept():
    casts, rounds = make()
    out = radar(casts, rounds, "A", "lotus", "attack", {"s2"}, {"s2"})
    assert {i["status"] for i in out["items"]} == {"kept"}


def test_api_radar_and_windows(monkeypatch, tmp_path):
    casts, rounds = make()
    monkeypatch.setattr(api, "tables", lambda: (casts, rounds))
    (tmp_path / "val").mkdir()
    (tmp_path / "val" / "series.csv").write_text(
        "series_id,event,stage,scheduled_start,teams,file,ability_supplement\n"
        "s1,GC NA - Kickoff 2026,x,2026-02-01T00:00:00Z,a,f,g\ns2,GC NA - Split 1 2026,x,2026-04-01T00:00:00Z,a,f,g\n")
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    for fn in (api.series_events, api._radar_cached, api.shape_for):
        fn.cache_clear()
    client = TestClient(api.app)
    w = client.get("/api/windows", params={"team": "A", "map": "lotus"}).json()
    assert [x["id"] for x in w] == ["GC NA - Kickoff 2026", "GC NA - Split 1 2026"] and w[0]["games"] == 5
    r = client.get("/api/radar", params={"team": "A", "map": "lotus", "side": "attack",
                                         "ref": "GC NA - Kickoff 2026", "cur": "GC NA - Split 1 2026"}).json()
    assert {i["status"] for i in r["items"]} == {"new", "dropped", "kept"} and "mx" in r["items"][0]
    assert client.get("/api/radar", params={"team": "A", "map": "lotus", "ref": "x", "cur": "y"}).status_code == 404
