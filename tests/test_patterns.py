import pandas as pd
import pytest
from fastapi.testclient import TestClient

from preread.service import api, patterns


def _rounds():
    rows = []
    # lotus: s1 (Event A): T1 attacks 4 rounds vs T2; s2 (Event B): T3 attacks 2 rounds vs T2
    for n in range(1, 5):
        rows.append(("s1", "g1", n, "lotus", "T1", "T2"))
    for n in range(1, 3):
        rows.append(("s2", "g2", n, "lotus", "T3", "T2"))
    rows.append(("s3", "g3", 1, "ascent", "T1", "T3"))
    return pd.DataFrame(rows, columns=["series_id", "game_id", "round_no", "map", "attacker", "defender"])


def _casts():
    def c(s, g, r, team, agent, ability, t, side="attacker"):
        return {"series_id": s, "game_id": g, "round_no": r, "team_id": team, "agent": agent,
                "ability": ability, "t_ms": t, "side": side, "lowrate": False}
    return pd.DataFrame([
        c("s1", "g1", 1, "T1", "viper", "toxic-screen", 5000),
        c("s1", "g1", 1, "T1", "viper", "toxic-screen", 3000),  # same round twice counts once
        c("s1", "g1", 2, "T1", "viper", "toxic-screen", 4000),
        c("s1", "g1", 3, "T1", "viper", "toxic-screen", 4100),
        c("s1", "g1", 4, "T1", "viper", "toxic-screen", 4200),
        c("s1", "g1", 4, "T1", "sova", "recon-bolt", 1000),
        c("s2", "g2", 1, "T3", "viper", "toxic-screen", 2000),
        c("s2", "g2", 2, "T3", "viper", "poison-cloud", 2500),
        c("s1", "g1", 1, "T2", "omen", "dark-cover", 100, side="defender"),
        c("s3", "g3", 1, "T1", "viper", "toxic-screen", 100),  # other map
    ])


EVENTS = pd.DataFrame({"series_id": ["s1", "s2", "s3"], "event": ["Event A", "Event B", "Event A"],
                       "start": ["2026-01-01", "2026-02-01", "2026-01-02"]})
META = pd.DataFrame({"team_id": ["T1", "T2", "T3"], "name": ["Alpha", "Beta", "Gamma"], "events": [[], [], []]})


def _rows(team=None, event=None, side="attack"):
    prep = patterns.prepare(_casts(), _rounds(), EVENTS, "lotus", side)
    return {(r["agent"], r["ability"]): r for r in patterns.build(prep, team, event)}


def test_league_scope_counts_distinct_rounds_and_teams():
    rows = _rows()
    tox = rows[("Viper", "Toxic Screen")]
    assert (tox["hits"], tox["rounds"], tox["teamCount"]) == (5, 6, 2)
    assert (tox["otherHits"], tox["otherRounds"]) == (5, 6)
    assert [r["round"] for r in tox["refs"]] == [1, 2, 3]  # at most 3, in round order
    assert tox["refs"][0] == {"series": "s1", "game": "g1", "round": 1, "clockMs": 3000}
    assert ("Omen", "Dark Cover") not in rows  # defender cast is another side


def test_team_baseline_is_other_teams_within_event_scope():
    rows = _rows(team="T1")
    tox = rows[("Viper", "Toxic Screen")]
    assert (tox["hits"], tox["rounds"], tox["teamCount"]) == (4, 4, 1)
    assert (tox["otherHits"], tox["otherRounds"]) == (1, 2)
    assert rows[("Sova", "Recon Bolt")]["otherHits"] == 0

    scoped = _rows(team="T1", event="Event A")
    assert (scoped[("Viper", "Toxic Screen")]["otherHits"], scoped[("Viper", "Toxic Screen")]["otherRounds"]) == (0, 0)


def test_event_scope_narrows_selection_but_league_baseline_stays_wide():
    rows = _rows(event="Event B")
    tox = rows[("Viper", "Toxic Screen")]
    assert (tox["hits"], tox["rounds"]) == (1, 2)
    assert (tox["otherHits"], tox["otherRounds"]) == (5, 6)
    assert _rows(team="T9") == {}


def test_options_are_map_wide():
    teams, events = patterns.options(_rounds(), EVENTS, META, "lotus")
    assert teams == [{"id": "T1", "name": "Alpha"}, {"id": "T2", "name": "Beta"}, {"id": "T3", "name": "Gamma"}]
    assert events == ["Event A", "Event B"]


@pytest.fixture
def client(monkeypatch):
    fns = (api._patterns_prepared, api._patterns_options, api._patterns_cached)
    for fn in fns:
        fn.cache_clear()
    monkeypatch.setattr(api, "tables", lambda: (_casts(), _rounds()))
    monkeypatch.setattr(api, "series_events", lambda: EVENTS)
    monkeypatch.setattr(api, "team_meta", lambda: META)
    yield TestClient(api.app)
    for fn in fns:
        fn.cache_clear()


def test_patterns_endpoint_shape_and_validation(client):
    body = client.get("/api/patterns", params={"map": "lotus", "side": "attack", "team": "T1"}).json()
    assert set(body) == {"teams", "events", "rows"}
    assert body["events"] == ["Event A", "Event B"]
    row = body["rows"][0]
    assert set(row) == {"agent", "ability", "hits", "rounds", "otherHits", "otherRounds", "teamCount", "refs"}
    assert set(row["refs"][0]) == {"series", "game", "round", "clockMs"}
    assert client.get("/api/patterns", params={"map": "lotus", "side": "mid"}).status_code == 422
    assert client.get("/api/patterns", params={"map": "nowhere"}).json()["rows"] == []
