import orjson
import zstandard

from preread.ingest.series import _frame_source, extract_series, parse_ts


def test_parse_ts_millis():
    assert parse_ts("1970-01-01T00:00:01.250Z") == 1250


def _frame(off):
    return {"offset_ms": off, "position": {"x": 1, "y": 2, "z": 3}, "view": {"x": 1, "y": 0, "z": 0}, "velocity": {}}


def test_interpolated_used_when_close():
    c = {"quality": "ok", "frame_before": _frame(-100), "frame_after": _frame(100), "interpolated": {"position": {}}}
    assert _frame_source(c)[1] == "interp"


def test_gap_exceeded_uses_nearest_frame():
    c = {"quality": "gap_exceeded", "frame_before": _frame(-100), "frame_after": _frame(4000), "interpolated": None}
    src, how = _frame_source(c)
    assert how == "frame" and src["offset_ms"] == -100


def test_missing_both_dropped():
    assert _frame_source({"quality": "missing_both", "interpolated": None})[0] is None


def _write_zst_lines(path, records):
    path.parent.mkdir(parents=True, exist_ok=True)
    with zstandard.open(path, "wb") as fh:
        for rec in records:
            fh.write(orjson.dumps(rec) + b"\n")


def test_extract_series_emits_player_games_and_drops_rollback(monkeypatch, tmp_path):
    monkeypatch.setenv("STL_DATA_DIR", str(tmp_path))

    def team_block(t1_score, t2_score, p1_stats, p2_stats, won1=False, won2=False):
        return [
            {
                "id": "T1",
                "name": "Alpha",
                "side": "attacker",
                "score": t1_score,
                "won": won1,
                "players": [{"id": "P1", "name": "Alice", "character": {"id": "viper"}, **p1_stats}],
            },
            {
                "id": "T2",
                "name": "Bravo",
                "side": "defender",
                "score": t2_score,
                "won": won2,
                "players": [{"id": "P2", "name": "Bob", "character": {"id": "omen"}, **p2_stats}],
            },
        ]

    envelopes = [
        # Rolled-back game G_BAD
        {
            "occurredAt": "2026-04-12T20:00:00.000Z",
            "events": [
                {
                    "type": "game-started-round",
                    "actor": {
                        "id": "G_BAD",
                        "state": {
                            "map": {"name": "lotus"},
                            "titleVersion": {"name": "10.0"},
                            "startedAt": "2026-04-12T20:00:00.000Z",
                            "teams": team_block(0, 0, {"kills": 0, "deaths": 0}, {"kills": 0, "deaths": 0}),
                        },
                        "stateDelta": {"segments": [{"sequenceNumber": 1}]},
                    },
                    "seriesStateDelta": {"games": [{"id": "G_BAD"}]},
                },
                {
                    "type": "series-!started-game",
                    "actor": {"id": "G_BAD"},
                    "seriesStateDelta": {"games": [{"id": "G_BAD"}]},
                },
            ],
        },
        # Valid game G1, Round 1
        {
            "occurredAt": "2026-04-12T20:10:00.000Z",
            "events": [
                {
                    "type": "game-started-round",
                    "actor": {
                        "id": "G1",
                        "state": {
                            "map": {"name": "lotus"},
                            "titleVersion": {"name": "10.0"},
                            "startedAt": "2026-04-12T20:10:00.000Z",
                            "teams": team_block(
                                0, 0,
                                {"kills": 0, "deaths": 0, "killAssistsGiven": 0, "damageDealt": 0, "headshots": 0},
                                {"kills": 0, "deaths": 0, "killAssistsGiven": 0, "damageDealt": 0, "headshots": 0},
                            ),
                        },
                        "stateDelta": {"segments": [{"sequenceNumber": 1}]},
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                }
            ],
        },
        {
            "occurredAt": "2026-04-12T20:10:10.000Z",
            "events": [
                {"type": "round-ended-freezetime", "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {"type": "player-used-ability", "actor": {"id": "P1"}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {"type": "player-used-ability", "actor": {"id": "P1"}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {
                    "type": "player-killed-player",
                    "actor": {"id": "P1", "state": {"teamId": "T1", "game": {"position": {"x": 100.0, "y": 200.0}}}},
                    "target": {"id": "P2", "state": {"teamId": "T2", "game": {"position": {"x": 300.0, "y": 400.0}}}},
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
                {"type": "team-won-round", "actor": {"id": "T1"}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
                {
                    "type": "game-ended-round",
                    "actor": {
                        "id": "G1",
                        "state": {
                            "map": {"name": "lotus"},
                            "teams": team_block(
                                1, 0,
                                {"kills": 1, "deaths": 0, "killAssistsGiven": 2, "damageDealt": 160, "headshots": 1},
                                {"kills": 0, "deaths": 1, "killAssistsGiven": 0, "damageDealt": 40, "headshots": 0},
                            ),
                        },
                    },
                    "seriesStateDelta": {"games": [{"id": "G1"}]},
                },
                {"type": "team-won-game", "actor": {"id": "T1"}, "target": {"id": "G1"}, "seriesStateDelta": {"games": [{"id": "G1"}]}},
            ],
        },
    ]
    _write_zst_lines(tmp_path / "val" / "events_9001_grid.jsonl.zst", envelopes)

    out = extract_series("9001", event="Test League - Split 1 2026")
    assert len(out["rounds"]) == 1
    pg = {row["player_id"]: row for row in out["player_games"]}
    assert set(pg) == {"P1", "P2"}
    assert pg["P1"]["game_id"] == "G1"
    assert pg["P1"]["team_name"] == "Alpha"
    assert pg["P1"]["player_name"] == "Alice"
    assert pg["P1"]["agent"] == "viper"
    assert pg["P1"]["kills"] == 1
    assert pg["P1"]["assists"] == 2
    assert pg["P1"]["damage_dealt"] == 160
    assert pg["P1"]["headshots"] == 1
    assert pg["P1"]["first_kills"] == 1
    assert pg["P1"]["casts"] == 2
    assert pg["P1"]["team_score"] == 1
    assert pg["P1"]["opponent_score"] == 0
    assert pg["P1"]["won"] is True
    assert pg["P1"]["event"] == "Test League - Split 1 2026"
    assert pg["P2"]["won"] is False
    assert pg["P2"]["deaths"] == 1
