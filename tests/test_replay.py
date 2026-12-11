import orjson
import pytest
import zstandard
from fastapi import FastAPI
from fastapi.testclient import TestClient

from preread.ingest.replay import extract_game_replay
from preread.service import api
from preread.service.replay import (
    ReplayUnavailableError,
    cache_bundle_path,
    clear_replay_cache,
    export_bundle_path,
    load_round_replay,
)


@pytest.fixture(autouse=True)
def _reset_caches():
    clear_replay_cache()
    yield
    clear_replay_cache()


def _write_zst(path, records):
    path.parent.mkdir(parents=True, exist_ok=True)
    with zstandard.open(path, "wb") as fh:
        for rec in records:
            fh.write(orjson.dumps(rec) + b"\n")


def _make_player(pid, name, agent, x, y, *, hp=100, armor=50, alive=True, weapon="vandal", spike=False, ult=3):
    items = [{"id": weapon, "name": weapon.title(), "equipped": 1}]
    if spike:
        items.append({"id": "spike", "name": "Spike", "equipped": 1})
    return {
        "id": pid,
        "name": name,
        "character": {"id": agent},
        "position": {"x": x, "y": y},
        "alive": alive,
        "currentHealth": hp,
        "currentArmor": armor,
        "ultimatePoints": ult,
        "inventory": {"items": items},
        "abilities": [{"id": "toxic-screen", "name": "toxic-screen", "charges": 1, "ready": True}],
    }


def _build_synthetic_feed_and_supplement(tmp_path):
    """Create a multi-session feed with a rolled-back game, buy-phase cast, kill, and spike lifecycle."""
    envelopes = [
        # Session 1: stale round 1 of G1 that gets superseded after grid-started-feed
        {
            "occurredAt": "2026-04-12T20:00:00.000Z",
            "events": [
                {"type": "grid-started-feed", "actor": {"id": "GRID"}},
                {
                    "type": "game-started-round",
                    "actor": {
                        "id": "G1",
                        "state": {
                            "map": {"name": "lotus"},
                            "teams": [
                                {"id": "T1", "side": "attacker", "score": 0, "players": [_make_player("P1", "Alice", "viper", 0.0, 0.0)]},
                                {"id": "T2", "side": "defender", "score": 0, "players": [_make_player("P2", "Bob", "omen", 999.0, 999.0)]},
                            ],
                        },
                        "stateDelta": {"segments": [{"sequenceNumber": 1}]},
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
            ],
        },
        # Session 2: valid restart + rolled-back game G_ROLLBACK + real G1 Round 1
        {
            "occurredAt": "2026-04-12T20:05:00.000Z",
            "events": [
                {"type": "grid-started-feed", "actor": {"id": "GRID"}},
                {
                    "type": "game-started-round",
                    "actor": {
                        "id": "G_ROLLBACK",
                        "state": {
                            "map": {"name": "lotus"},
                            "teams": [
                                {"id": "T1", "side": "attacker", "score": 0, "players": [_make_player("P1", "Alice", "viper", 10.0, 10.0)]},
                                {"id": "T2", "side": "defender", "score": 0, "players": [_make_player("P2", "Bob", "omen", 20.0, 20.0)]},
                            ],
                        },
                        "stateDelta": {"segments": [{"sequenceNumber": 1}]},
                    },
                    "seriesStateDelta": {"games": [{"id": "G_ROLLBACK"}]},
                },
                {"type": "grid-invalidated-game", "actor": {"id": "G_ROLLBACK"}, "seriesStateDelta": {"games": [{"id": "G_ROLLBACK"}]}},
            ],
        },
        # G1 Round 1 start (buy phase)
        {
            "occurredAt": "2026-04-12T20:10:00.000Z",
            "events": [
                {
                    "type": "game-started-round",
                    "actor": {
                        "id": "G1",
                        "state": {
                            "map": {"name": "lotus"},
                            "teams": [
                                {
                                    "id": "T1", "side": "attacker", "score": 4,
                                    "players": [_make_player("P1", "Alice", "viper", 1000.0, 2000.0, spike=True)],
                                },
                                {
                                    "id": "T2", "side": "defender", "score": 3,
                                    "players": [_make_player("P2", "Bob", "omen", 5000.0, 6000.0, weapon="phantom")],
                                },
                            ],
                        },
                        "stateDelta": {"segments": [{"sequenceNumber": 1}]},
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
                {"type": "round-started-freezetime", "seriesStateDelta": {"games": [{"id": "G1"}]}},
            ],
        },
        # Buy-phase cast at t = -3000ms (matched by grid_event_id)
        {
            "occurredAt": "2026-04-12T20:10:07.000Z",
            "events": [
                {
                    "id": "ev-cast-1",
                    "type": "player-used-ability",
                    "actor": {"id": "P1", "state": {"game": {"position": {"x": 1100.0, "y": 2100.0}}}},
                    "target": {"id": "toxic-screen"},
                    "seriesState": {
                        "games": [{
                            "id": "G1",
                            "teams": [
                                {"id": "T1", "players": [{"id": "P1", "position": {"x": 1100.0, "y": 2100.0}}]},
                                {"id": "T2", "players": [{"id": "P2", "position": {"x": 4900.0, "y": 5900.0}}]},
                            ],
                        }]
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                }
            ],
        },
        # Freeze ends at t = 0
        {
            "occurredAt": "2026-04-12T20:10:10.000Z",
            "events": [{"type": "round-ended-freezetime", "seriesStateDelta": {"games": [{"id": "G1"}]}}],
        },
        # Live round: P1 plants spike at t = 5000ms
        {
            "occurredAt": "2026-04-12T20:10:15.000Z",
            "events": [
                {
                    "type": "player-completed-plantBomb",
                    "actor": {"id": "P1", "state": {"game": {"position": {"x": 2500.0, "y": 3000.0}}}},
                    "seriesState": {
                        "games": [{
                            "id": "G1",
                            "teams": [
                                {"id": "T1", "players": [{"id": "P1", "position": {"x": 2500.0, "y": 3000.0}}]},
                                {"id": "T2", "players": [{"id": "P2", "position": {"x": 3800.0, "y": 4200.0}}]},
                            ],
                        }]
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                }
            ],
        },
        # Damage + Kill at t = 8000ms: P2 kills P1
        {
            "occurredAt": "2026-04-12T20:10:18.000Z",
            "events": [
                {
                    "type": "player-damaged-player",
                    "actor": {"id": "P2", "stateDelta": {"game": {"damageDealtSources": [{"source": {"name": "phantom"}, "damageAmount": 160}]}}},
                    "target": {"id": "P1", "state": {"game": {"currentHealth": 0}}},
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
                {
                    "type": "player-killed-player",
                    "actor": {"id": "P2", "state": {"game": {"position": {"x": 3200.0, "y": 3400.0}}}, "stateDelta": {"game": {"weaponKills": {"phantom": 1}}}},
                    "target": {"id": "P1", "state": {"game": {"position": {"x": 2600.0, "y": 3100.0}, "alive": False, "currentHealth": 0, "currentArmor": 0}}},
                    "seriesState": {
                        "games": [{
                            "id": "G1",
                            "teams": [
                                {"id": "T1", "players": [{"id": "P1", "position": {"x": 2600.0, "y": 3100.0}}]},
                                {"id": "T2", "players": [{"id": "P2", "position": {"x": 3200.0, "y": 3400.0}}]},
                            ],
                        }]
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
            ],
        },
        # Defuse start, stop, complete, round end
        {
            "occurredAt": "2026-04-12T20:10:20.000Z",
            "events": [
                {"type": "player-completed-beginDefuseBomb", "actor": {"id": "P2", "state": {"game": {"position": {"x": 2520.0, "y": 3020.0}}}}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
            ],
        },
        {
            "occurredAt": "2026-04-12T20:10:22.000Z",
            "events": [
                {"type": "player-completed-stopDefuseBomb", "actor": {"id": "P2", "state": {"game": {"position": {"x": 2520.0, "y": 3020.0}}}}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
            ],
        },
        {
            "occurredAt": "2026-04-12T20:10:28.000Z",
            "events": [
                {"type": "player-completed-defuseBomb", "actor": {"id": "P2", "state": {"game": {"position": {"x": 2510.0, "y": 3010.0}}}}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {"type": "team-won-round", "actor": {"id": "T2"}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {"type": "game-ended-round", "actor": {"id": "G1", "state": {}}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
            ],
        },
    ]

    supplement = [
        # Matches ev-cast-1 with 3D aim vector
        {
            "series_id": "777",
            "game_id": "G1",
            "grid_event_id": "ev-cast-1",
            "player_id": "P1",
            "ability": "toxic-screen",
            "occurred_at": "2026-04-12T20:10:07.000Z",
            "in_grid": True,
            "quality": "ok",
            "frame_before": {"offset_ms": -100},
            "frame_after": {"offset_ms": 100},
            "interpolated": {"position": {"x": 1105.0, "y": 2105.0, "z": 0.0}, "view": {"x": 0.7071, "y": 0.7071, "z": 0.0}},
        },
        # Unmatched in_grid=False supplement cast at t = 2000ms
        {
            "series_id": "777",
            "game_id": "G1",
            "grid_event_id": None,
            "player_id": "P2",
            "ability": "dark-cover",
            "occurred_at": "2026-04-12T20:10:12.000Z",
            "in_grid": False,
            "quality": "ok",
            "frame_before": {"offset_ms": -100},
            "frame_after": {"offset_ms": 100},
            "interpolated": {"position": {"x": 4500.0, "y": 5500.0, "z": 0.0}, "view": {"x": -1.0, "y": 0.0, "z": 0.0}},
        },
    ]
    _write_zst(tmp_path / "val" / "events_777_grid.jsonl.zst", envelopes)
    _write_zst(tmp_path / "val-ability-supplements" / "777.jsonl.zst", supplement)


def test_extract_game_replay_full_lifecycle(monkeypatch, tmp_path):
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))
    _build_synthetic_feed_and_supplement(tmp_path)

    # Rolled-back game returns None
    assert extract_game_replay("777", "G_ROLLBACK") is None

    bundle = extract_game_replay("777", "G1", project=lambda x, y: (x / 100.0, y / 100.0))
    assert bundle is not None
    assert bundle["map"] == "lotus"
    assert bundle["lowRate"] is False
    assert list(bundle["rounds"].keys()) == ["1"]

    r1 = bundle["rounds"]["1"]
    assert r1["freezeStartMs"] == -10_000
    assert r1["durationMs"] == 18_000
    assert r1["scoreBefore"] == {"attacker": 4, "defender": 3}
    assert r1["winnerId"] == "T2"

    # Verify buy-phase cast got supplement aim vector, and unmatched supplement cast was attached
    casts = [e for e in r1["events"] if e["type"] == "cast"]
    assert len(casts) == 2
    assert casts[0]["tMs"] == -3000
    assert casts[0]["ability"] == "toxic-screen"
    assert casts[0]["aim"] == [0.7071, 0.7071, 0.0]
    assert casts[0]["x"] == 1105.0
    assert casts[1]["tMs"] == 2000 and casts[1]["ability"] == "dark-cover" and casts[1]["inGrid"] is False

    # Verify spike carrier transitions to false after plant, and defuse events exist
    first_p1 = next(p for p in r1["frames"][0]["players"] if p["id"] == "P1")
    assert first_p1["hasSpike"] is True
    plant_frame = next(f for f in r1["frames"] if f["tMs"] == 5000)
    plant_p1 = next(p for p in plant_frame["players"] if p["id"] == "P1")
    assert plant_p1["hasSpike"] is False

    # Verify kill marks P1 dead and captures killer/victim coords
    kill_ev = next(e for e in r1["events"] if e["type"] == "kill")
    assert kill_ev["killerId"] == "P2" and kill_ev["victimId"] == "P1" and kill_ev["weapon"] == "Phantom"
    kill_frame = next(f for f in r1["frames"] if f["tMs"] == 8000)
    dead_p1 = next(p for p in kill_frame["players"] if p["id"] == "P1")
    assert dead_p1["alive"] is False and dead_p1["hp"] == 0

    ev_types = [e["type"] for e in r1["events"]]
    assert {"plant", "defuse_start", "defuse_stop", "defuse_complete"}.issubset(ev_types)


def test_replay_service_cache_and_static_export_and_api(monkeypatch, tmp_path):
    data_root = tmp_path / "data"
    cache_root = tmp_path / "cache"
    monkeypatch.setenv("STL_DATA_DIR", str(data_root))
    monkeypatch.setenv("PREREAD_CACHE", str(cache_root))
    _build_synthetic_feed_and_supplement(data_root)

    # First call extracts and writes disk cache
    r1 = load_round_replay("777", "G1", 1)
    assert r1["roundNo"] == 1
    assert cache_bundle_path("777", "G1").exists()

    # Remove raw feed; second call still succeeds from memory and disk cache
    (data_root / "val" / "events_777_grid.jsonl.zst").unlink()
    assert load_round_replay("777", "G1", 1)["roundNo"] == 1
    clear_replay_cache()
    assert load_round_replay("777", "G1", 1)["roundNo"] == 1

    # Static export bundle takes precedence over missing feed/disk cache
    cache_bundle_path("777", "G1").unlink()
    clear_replay_cache()
    with pytest.raises(ReplayUnavailableError) as exc_info:
        load_round_replay("777", "G1", 1)
    assert exc_info.value.code == "feed_missing"

    exp_path = export_bundle_path("777", "G1")
    exp_path.parent.mkdir(parents=True, exist_ok=True)
    exp_path.write_bytes(orjson.dumps({"seriesId": "777", "gameId": "G1", "map": "lotus", "lowRate": False, "rounds": {"1": r1}}))
    client = TestClient(api.app)
    ok = client.get("/api/replay/777/G1/1")
    assert ok.status_code == 200 and ok.json()["roundNo"] == 1

    missing_round = client.get("/api/replay/777/G1/99")
    assert missing_round.status_code == 404
    assert missing_round.json()["detail"]["code"] == "round_not_found"

    missing_feed = client.get("/api/replay/999999/UNKNOWN/1")
    assert missing_feed.status_code == 404
    assert missing_feed.json()["detail"]["code"] == "feed_missing"


def test_gz_bundle_and_judge_auth(monkeypatch, tmp_path):
    import base64
    import gzip

    from preread.service.auth import JudgeAuth
    from preread.service.replay import export_bundle_gz_path

    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path / "none"))
    monkeypatch.setenv("PREREAD_CACHE", str(tmp_path / "cache"))
    clear_replay_cache()
    gz = export_bundle_gz_path("5", "G")
    gz.parent.mkdir(parents=True, exist_ok=True)
    gz.write_bytes(gzip.compress(orjson.dumps({"seriesId": "5", "gameId": "G", "map": "lotus", "lowRate": False, "rounds": {"1": {"roundNo": 1}}})))
    assert load_round_replay("5", "G", 1)["roundNo"] == 1

    protected = FastAPI()
    protected.add_middleware(JudgeAuth, user="judge", password="pw")

    @protected.get("/api/health")
    def _h():
        return {"ok": True}

    @protected.get("/x")
    def _x():
        return {"x": 1}

    c = TestClient(protected)
    assert c.get("/api/health").status_code == 200
    assert c.get("/x").status_code == 401
    good = {"Authorization": "Basic " + base64.b64encode(b"judge:pw").decode()}
    bad = {"Authorization": "Basic " + base64.b64encode(b"judge:no").decode()}
    assert c.get("/x", headers=good).status_code == 200
    assert c.get("/x", headers=bad).status_code == 401
