import pandas as pd
import pytest
from fastapi.testclient import TestClient

from preread.service import api
from preread.service.stats import game_detail, list_games


@pytest.fixture(autouse=True)
def _clear_caches():
    fns = (api.tables, api._aux_table, api._player_games_table, api.team_meta, api.series_events)
    for fn in fns:
        fn.cache_clear()
    yield
    for fn in fns:
        fn.cache_clear()


def _synthetic_tables():
    rounds = pd.DataFrame([
        # Game g1 on lotus (3 rounds: elimination, defuse, detonation)
        {
            "series_id": "s1", "game_id": "g1", "round_no": 1, "map": "lotus",
            "start_ts": 1_760_000_000_000, "freeze_end_ts": 1_760_000_010_000, "end_ts": 1_760_000_050_000,
            "winner": "T1", "attacker": "T1", "defender": "T2", "plant_ts": None, "defuse_ts": None,
        },
        {
            "series_id": "s1", "game_id": "g1", "round_no": 2, "map": "lotus",
            "start_ts": 1_760_000_060_000, "freeze_end_ts": 1_760_000_070_000, "end_ts": 1_760_000_120_000,
            "winner": "T2", "attacker": "T1", "defender": "T2", "plant_ts": 1_760_000_095_000, "defuse_ts": 1_760_000_115_000,
        },
        {
            "series_id": "s1", "game_id": "g1", "round_no": 3, "map": "lotus",
            "start_ts": 1_760_000_130_000, "freeze_end_ts": 1_760_000_140_000, "end_ts": 1_760_000_210_000,
            "winner": "T1", "attacker": "T1", "defender": "T2", "plant_ts": 1_760_000_165_000, "defuse_ts": None,
        },
        # Newer game g2 on ascent (1 round)
        {
            "series_id": "s2", "game_id": "g2", "round_no": 1, "map": "ascent",
            "start_ts": 1_765_000_000_000, "freeze_end_ts": 1_765_000_010_000, "end_ts": 1_765_000_040_000,
            "winner": "T3", "attacker": "T3", "defender": "T1", "plant_ts": None, "defuse_ts": None,
        },
    ])
    casts = pd.DataFrame([
        {"series_id": "s1", "game_id": "g1", "round_no": 1, "team_id": "T1", "player_id": "P1", "agent": "viper", "ability": "toxic-screen", "lowrate": False},
        {"series_id": "s1", "game_id": "g1", "round_no": 2, "team_id": "T1", "player_id": "P1", "agent": "viper", "ability": "poison-cloud", "lowrate": False},
        {"series_id": "s1", "game_id": "g1", "round_no": 3, "team_id": "T2", "player_id": "P2", "agent": "omen", "ability": "dark-cover", "lowrate": False},
        {"series_id": "s2", "game_id": "g2", "round_no": 1, "team_id": "T3", "player_id": "P3", "agent": "sova", "ability": "recon-bolt", "lowrate": True},
    ])
    kills = pd.DataFrame([
        {"series_id": "s1", "game_id": "g1", "round_no": 1, "ts": 1_760_000_020_000, "killer": "P1", "victim": "P2", "killer_team": "T1", "victim_team": "T2"},
        {"series_id": "s1", "game_id": "g1", "round_no": 2, "ts": 1_760_000_090_000, "killer": "P2", "victim": "P1", "killer_team": "T2", "victim_team": "T1"},
    ])
    damages = pd.DataFrame([
        {"series_id": "s1", "game_id": "g1", "round_no": 1, "ts": 1_760_000_019_000, "attacker": "P1", "victim": "P2", "amount": 120, "attacker_team": "T1", "victim_team": "T2"},
        {"series_id": "s1", "game_id": "g1", "round_no": 1, "ts": 1_760_000_020_000, "attacker": "P1", "victim": "P2", "amount": 40, "attacker_team": "T1", "victim_team": "T2"},
        {"series_id": "s1", "game_id": "g1", "round_no": 2, "ts": 1_760_000_088_000, "attacker": "P1", "victim": "P2", "amount": 80, "attacker_team": "T1", "victim_team": "T2"},
        {"series_id": "s1", "game_id": "g1", "round_no": 2, "ts": 1_760_000_089_000, "attacker": "P1", "victim": "P2", "amount": 60, "attacker_team": "T1", "victim_team": "T2"},
        {"series_id": "s1", "game_id": "g1", "round_no": 2, "ts": 1_760_000_090_000, "attacker": "P2", "victim": "P1", "amount": 150, "attacker_team": "T2", "victim_team": "T1"},
    ])
    player_games = pd.DataFrame([
        {
            "series_id": "s1", "game_id": "g1", "map": "lotus", "event": "GC NA - Split 1 2026",
            "started_at": "2026-04-12T20:00:00Z", "team_id": "T1", "team_name": "Cloud9 White",
            "team_score": 2, "opponent_score": 1, "won": True, "player_id": "P1", "player_name": "ViperPro",
            "agent": "viper", "kills": 3, "deaths": 1, "assists": 2, "damage_dealt": 300,
            "headshots": 1, "first_kills": 1, "casts": 2, "rounds_played": 3,
        },
        {
            "series_id": "s1", "game_id": "g1", "map": "lotus", "event": "GC NA - Split 1 2026",
            "started_at": "2026-04-12T20:00:00Z", "team_id": "T2", "team_name": "Rivals",
            "team_score": 1, "opponent_score": 2, "won": False, "player_id": "P2", "player_name": "OmenPro",
            "agent": "omen", "kills": 1, "deaths": 3, "assists": 0, "damage_dealt": 150,
            "headshots": 1, "first_kills": 1, "casts": 1, "rounds_played": 3,
        },
        {
            "series_id": "s2", "game_id": "g2", "map": "ascent", "event": "VCT Americas - Stage 1 2025",
            "started_at": "2026-05-01T18:00:00Z", "team_id": "T3", "team_name": "Gamma",
            "team_score": 1, "opponent_score": 0, "won": True, "player_id": "P3", "player_name": "SovaPro",
            "agent": "sova", "kills": 1, "deaths": 0, "assists": 0, "damage_dealt": 150,
            "headshots": 0, "first_kills": 1, "casts": 1, "rounds_played": 1,
        },
    ])
    return rounds, casts, kills, damages, player_games


def test_list_games_filters_and_sorts_newest_first():
    rounds, casts, _, _, pg = _synthetic_tables()
    all_games = list_games(rounds, casts, player_games=pg)
    assert [g["gameId"] for g in all_games] == ["g2", "g1"]
    assert all_games[0]["lowRate"] is True
    assert all_games[1]["lowRate"] is False

    lotus_only = list_games(rounds, casts, player_games=pg, map_name="lotus", team_id="T2")
    assert len(lotus_only) == 1
    assert lotus_only[0]["teams"][0]["id"] == "T2"
    assert lotus_only[0]["teams"][0]["name"] == "Rivals"


def test_game_detail_box_score_and_round_outcomes():
    rounds, casts, kills, damages, pg = _synthetic_tables()
    detail = game_detail("g1", rounds, casts, kills=kills, damages=damages, player_games=pg)
    assert detail is not None
    assert detail["summary"]["rounds"] == 3
    by_pid = {p["playerId"]: p for p in detail["players"]}
    # P1: 300 dmg / 3 rounds = 100.0 ADR; 1 headshot / 4 damage hits = 25.0%
    assert by_pid["P1"]["adr"] == 100.0
    assert by_pid["P1"]["hsPct"] == 25.0
    assert by_pid["P1"]["assists"] == 2
    assert by_pid["P1"]["agentName"] == "Viper"

    r_out = {r["roundNo"]: r for r in detail["rounds"]}
    assert r_out[1]["outcome"] == "elimination" and r_out[1]["winnerSide"] == "attack"
    assert r_out[2]["outcome"] == "defuse" and r_out[2]["planted"] is True and r_out[2]["defused"] is True
    assert r_out[3]["outcome"] == "detonation" and r_out[3]["durationMs"] == 70_000


def test_game_detail_fallback_without_player_games():
    rounds, casts, kills, damages, _ = _synthetic_tables()
    team_meta = pd.DataFrame([
        {"team_id": "T1", "name": "Cloud9 White"},
        {"team_id": "T2", "name": "Rivals"},
    ])
    detail = game_detail("g1", rounds, casts, kills=kills, damages=damages, player_games=None, team_meta=team_meta)
    assert detail is not None
    assert {t["name"] for t in detail["summary"]["teams"]} == {"Cloud9 White", "Rivals"}
    by_pid = {p["playerId"]: p for p in detail["players"]}
    assert by_pid["P1"]["kills"] == 1
    assert by_pid["P1"]["deaths"] == 1
    assert by_pid["P1"]["adr"] == 100.0
    assert by_pid["P1"]["casts"] == 2
    assert by_pid["P1"]["assists"] is None
    assert by_pid["P1"]["hsPct"] is None


def test_api_games_and_detail_endpoints(monkeypatch, tmp_path):
    rounds, casts, kills, damages, pg = _synthetic_tables()
    rounds.to_parquet(tmp_path / "rounds.parquet")
    casts.to_parquet(tmp_path / "casts.parquet")
    kills.to_parquet(tmp_path / "kills.parquet")
    damages.to_parquet(tmp_path / "damages.parquet")
    pg.to_parquet(tmp_path / "player_games.parquet")
    monkeypatch.setenv("PREREAD_CACHE", str(tmp_path))
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path / "missing-data"))

    client = TestClient(api.app)
    res = client.get("/api/games", params={"map": "lotus", "team": "T1"})
    assert res.status_code == 200
    games = res.json()
    assert len(games) == 1 and games[0]["gameId"] == "g1"

    dres = client.get("/api/games/g1")
    assert dres.status_code == 200
    body = dres.json()
    assert len(body["players"]) == 2
    assert len(body["rounds"]) == 3

    assert client.get("/api/games/does-not-exist").status_code == 404
