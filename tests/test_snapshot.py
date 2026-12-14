"""Judges' snapshot exporter (Option B) on a synthetic league. No GRID data is used."""
from __future__ import annotations

import copy
import json

import pytest
from conftest import TEST_SELECTION

from preread import synthetic
from preread.service import api, snapshot
from preread.service.snapshot import SnapshotError, entry_key, esc, read_entry, request_path

GC_TEAMS = {"gc-c9", "gc-alpha"}
EXPECTED_TEAMS = {"gc-c9", "gc-alpha", "vct-c9", "vct-echo"}
GC_2026 = "Game Changers NA"


def keys(out):
    return set(json.loads((out / "index.json").read_text())["entries"])


# ---- entry keys -----------------------------------------------------------------------------

def test_esc_and_entry_keys_have_stable_vectors():
    assert esc("Game Changers NA - Split 1") == "Game%20Changers%20NA%20-%20Split%201"
    assert esc("a/b&c=d%") == "a%2Fb%26c%3Dd%25"
    assert esc("café") == "caf%C3%A9" and esc("日本") == "%E6%97%A5%E6%9C%AC"
    assert entry_key("games") == "games/all"
    assert entry_key("teams", map="lotus", league=None, year=None) == "teams/map=lotus"
    assert entry_key("scout", team="T1", map="lotus", side="attack") == "scout/team=T1&map=lotus&side=attack"
    assert entry_key("game", id="g 1") == "game/g%201"
    assert entry_key("leagues") == "leagues"
    with pytest.raises(ValueError):
        entry_key("scout", team="a", bogus="x")


def test_request_path_round_trips_through_the_api_query_format():
    assert request_path("teams", map="lotus", league="Game Changers NA", year="2026") == \
        "/api/teams?map=lotus&league=Game%20Changers%20NA&year=2026"
    assert request_path("games", map=None, team=None) == "/api/games"
    assert request_path("game", id="g1") == "/api/games/g1"


# ---- selection file -------------------------------------------------------------------------

def test_selection_file_in_the_repo_parses():
    sel = snapshot.load_selection(snapshot.Path(__file__).resolve().parents[1] / "deploy" / "option-b" / "selection.toml")
    assert {lg.name for lg in sel.leagues} >= {"Game Changers NA", "VCT Americas"} and "Cloud9" in sel.always_include


@pytest.mark.parametrize("data, message", [
    ({"leage": []}, "unknown key"),
    ({"league": [{"name": "X", "yeras": ["2026"]}]}, "unknown key"),
    ({"league": [{"years": ["2026"]}]}, "needs a name"),
    ({"league": [{"name": "X", "top_teams": -1}]}, "top_teams"),
    ({"teams": {"always_include": "Cloud9"}}, "list of strings"),
    ({"limits": {"max_teams": 0}}, "max_teams"),
])
def test_selection_typos_and_bad_values_are_errors(data, message):
    with pytest.raises(SnapshotError, match=message):
        snapshot.parse_selection(data)


# ---- selection applied to the cache ---------------------------------------------------------

def test_selection_picks_cloud9_and_top_teams_only(synthetic_cache):
    res = snapshot.resolve(TEST_SELECTION)
    assert set(res.teams) == EXPECTED_TEAMS
    assert res.teams[:2] == ["gc-c9", "vct-c9"], "always-included Cloud9 teams come first"
    assert res.maps == ["haven", "lotus"]
    assert {lg["league"] for lg in res.leagues} == {GC_2026, "VCT Americas"}


def test_selection_fails_loudly_when_over_the_team_cap(synthetic_cache):
    tight = snapshot.Selection(leagues=TEST_SELECTION.leagues, maps=TEST_SELECTION.maps, max_teams=3)
    with pytest.raises(SnapshotError, match="max_teams"):
        snapshot.resolve(tight)
    with pytest.raises(SnapshotError, match="no team"):
        snapshot.resolve(snapshot.Selection(leagues=(snapshot.LeagueSel("Nonexistent", ("1999",)),), always_include=()))


def test_exclude_ids_and_include_ids(synthetic_cache):
    sel = snapshot.Selection(leagues=(), always_include=(), include_ids=("gc-zulu", "eu-hotel", "nope"), exclude_ids=("eu-hotel",))
    res = snapshot.resolve(sel)
    assert res.teams == ["gc-zulu"]
    assert any("nope" in w for w in res.warnings)


# ---- the export -----------------------------------------------------------------------------

def test_export_only_contains_selected_teams_maps_and_leagues(snapshot_export):
    out, report = snapshot_export
    ks = keys(out)
    assert report["entries"] == len(ks) and not report["skipped"]
    scout_teams = {k.split("&")[0].split("=")[1] for k in ks if k.startswith("scout/")}
    assert scout_teams == EXPECTED_TEAMS
    for team in ("gc-zulu", "gc-bravo", "eu-hotel"):
        assert not any(f"team={team}" in k for k in ks)
    assert not any("map=ascent" in k or "map=bind" in k for k in ks)
    assert read_entry(out, "maps") == ["haven", "lotus"]
    leagues = read_entry(out, "leagues")
    assert {lg["league"] for lg in leagues} == {GC_2026, "VCT Americas"} and all(lg["teams"] > 0 for lg in leagues)
    for k in ks:
        if k.startswith("teams/"):
            assert {t["id"] for t in read_entry(out, k)} <= EXPECTED_TEAMS
    assert {m["id"] for m in read_entry(out, "mirror")} == {"gc-c9", "vct-c9"}


def test_filter_combinations_the_web_app_uses_all_exist(snapshot_export):
    out, _ = snapshot_export
    ks = keys(out)
    for m in ("lotus", "haven"):
        assert f"teams/map={m}&league=Game%20Changers%20NA&year=2026" in ks
        assert f"teams/map={m}&league=VCT%20Americas&year=2025" in ks
        assert f"teams/map={m}&league=Game%20Changers%20NA" in ks and f"teams/map={m}" in ks
        for t in EXPECTED_TEAMS:
            for side in ("attack", "defense"):
                assert f"scout/team={t}&map={m}&side={side}" in ks
            assert f"interpret/map={m}&team={t}" in ks and f"windows/team={t}&map={m}" in ks
            assert f"games/map={m}&team={t}" in ks
        assert f"interpret/map={m}" in ks and f"games/map={m}" in ks
    assert "games/all" in ks and "windows/team=gc-c9" in {k.split("&")[0] for k in ks if k.startswith("windows/")}


def test_scout_preserves_approved_fields_and_bounds_round_links(snapshot_export):
    out, _ = snapshot_export
    game_ids = {k.split("/", 1)[1] for k in keys(out) if k.startswith("game/")}
    for team, map_, side in (("gc-c9", "lotus", "attack"), ("vct-c9", "haven", "defense"), ("gc-alpha", "lotus", "defense")):
        snap = read_entry(out, entry_key("scout", team=team, map=map_, side=side))
        live = api.scout_endpoint(team=team, map=map_, side=side)
        assert len(snap["placements"]) == len(live["placements"]) > 0
        for s, l in zip(snap["placements"], live["placements"], strict=True):
            refs, total = s.pop("rounds_refs"), s.pop("roundsRefsTotal")
            assert total == len(l["rounds_refs"]) == l["rounds"], "counts stay complete"
            assert len(refs) <= TEST_SELECTION.max_refs_per_placement
            assert all(r["game"] in game_ids for r in refs), "every round link opens a game the snapshot can show"
            local_fields = {"earlier", "comparisonDates", "unobservedRounds", "laterCheck", "benchmark"}
            assert local_fields.isdisjoint(s)
            l = {k: v for k, v in l.items() if k not in local_fields | {"rounds_refs"}}
            assert s == l
        assert {k: v for k, v in snap.items() if k != "placements"} == {k: v for k, v in live.items() if k != "placements"}


def test_round_links_are_capped_and_only_point_at_exported_games(snapshot_export):
    out, _ = snapshot_export
    snap = read_entry(out, entry_key("scout", team="gc-c9", map="lotus", side="attack"))
    p = max(snap["placements"], key=lambda d: d["rounds"])
    assert p["roundsRefsTotal"] == p["rounds"] > len(p["rounds_refs"]) > 0, "some rounds belong to games outside the snapshot"
    assert len(p["rounds_refs"]) <= TEST_SELECTION.max_refs_per_placement


def test_local_validation_details_never_enter_judge_pack():
    local = {"laterCheck": {"benchmark": 0.2}, "earlier": {"aim": [1, 0, 0]}, "comparisonDates": {"from": None}, "unobservedRounds": 4}
    payload = {"placements": [{**local, "repeated": True, "rounds_refs": []}]}
    result = snapshot._trim_refs(payload, set(), 1)
    assert result["placements"] == [{"repeated": True, "rounds_refs": [], "roundsRefsTotal": 0}]
    assert local.items() <= payload["placements"][0].items()


def test_nested_sequence_links_are_trimmed_too():
    payload = {"placements": [{"rounds_refs": [{"game": "a"}, {"game": "b"}, {"game": "a"}],
                               "sequence": {"label": "x", "earlier": {"hits": 2}, "benchmark": {"rate": 0.3},
                                            "roundRefs": [{"game": "b"}, {"game": "a"}, {"game": "a"}]}}]}
    out = snapshot._trim_refs(payload, {"a"}, 1)
    p = out["placements"][0]
    assert p["rounds_refs"] == [{"game": "a"}] and p["roundsRefsTotal"] == 3
    assert {"earlier", "benchmark"}.isdisjoint(p["sequence"])
    assert p["sequence"]["roundRefs"] == [{"game": "a"}]
    assert len(payload["placements"][0]["rounds_refs"]) == 3, "the API's cached result is not mutated"


def _ref_lists(node, found=None):
    found = [] if found is None else found
    if isinstance(node, dict):
        for k, v in node.items():
            if isinstance(v, list) and "ref" in k.lower() and k.lower() != "ref":
                found.append(v)
            _ref_lists(v, found)
    elif isinstance(node, list):
        for v in node:
            _ref_lists(v, found)
    return found


def test_every_round_link_list_in_the_export_is_bounded_and_opens_an_exported_game(snapshot_export):
    out, _ = snapshot_export
    game_ids = {k.split("/", 1)[1] for k in keys(out) if k.startswith("game/")}
    seen = 0
    for k in keys(out):
        for refs in _ref_lists(read_entry(out, k)):
            seen += 1
            assert len(refs) <= TEST_SELECTION.max_refs_per_placement, k
            assert all(str(r["game"]) in game_ids for r in refs), k
    assert seen > 0


def test_nested_sequence_links_are_bounded_in_a_real_export_run(synthetic_cache, tmp_path, monkeypatch):
    real = api.scout_endpoint

    def with_sequence(team, map, side="attack"):
        out = copy.deepcopy(real(team=team, map=map, side=side))
        if side == "attack" and out["placements"]:
            refs = [{"series": "s", "game": f"not-exported-{i}", "round": i, "clockMs": 0} for i in range(40)]
            richest = max(out["placements"], key=lambda d: len(d["rounds_refs"]))
            refs += richest["rounds_refs"] * 10  # enough links to exceed the cap even after dropping the others
            seq = {"label": "x then y", "hits": 3, "rounds": len(refs), "roundRefs": refs, "members": [1]}
            for p in out["placements"][:2]:
                p["sequence"] = seq  # one object shared by two placements, as scout.py does
        return out

    monkeypatch.setattr(api, "scout_endpoint", with_sequence)
    snapshot.build_snapshot(TEST_SELECTION, tmp_path / "o", log=lambda _m: None)
    game_ids = {k.split("/", 1)[1] for k in keys(tmp_path / "o") if k.startswith("game/")}
    snap = read_entry(tmp_path / "o", entry_key("scout", team="gc-c9", map="lotus", side="attack"))
    seqs = [p["sequence"] for p in snap["placements"] if p.get("sequence")]
    assert len(seqs) == 2
    for s in seqs:
        assert 0 < len(s["roundRefs"]) <= TEST_SELECTION.max_refs_per_placement
        assert all(r["game"] in game_ids for r in s["roundRefs"])
        assert s["rounds"] > len(s["roundRefs"]), "the sequence's round count stays complete"


def test_a_selection_without_the_web_apps_default_league_warns(synthetic_cache):
    sel = snapshot.Selection(leagues=(snapshot.LeagueSel("VCT Americas", ("2025",), 2),), always_include=())
    assert any("opens on Game Changers NA 2026" in w for w in snapshot.resolve(sel).warnings)
    assert not snapshot.resolve(TEST_SELECTION).warnings


def test_interpret_radar_and_game_detail_equal_the_api(snapshot_export):
    out, _ = snapshot_export
    assert read_entry(out, "interpret/map=lotus") == api.interpret_endpoint(map="lotus", team=None)
    wins = api.windows(team="gc-c9", map="lotus")
    assert len(wins) == 3
    snap_wins = read_entry(out, "windows/team=gc-c9&map=lotus")
    assert snap_wins == wins[-2:], "windows are bounded to the most recent radar_windows"
    ref, cur = snap_wins[0]["id"], snap_wins[1]["id"]
    for side in ("attack", "defense"):
        assert read_entry(out, entry_key("radar", team="gc-c9", map="lotus", side=side, ref=ref, cur=cur)) == \
            api.radar_endpoint(team="gc-c9", map="lotus", ref=ref, cur=cur, side=side)
    assert entry_key("radar", team="gc-c9", map="lotus", side="attack", ref=wins[0]["id"], cur=cur) not in keys(out)
    changed = read_entry(out, entry_key("radar", team="gc-c9", map="lotus", side="attack", ref=ref, cur=cur))
    assert {i["status"] for i in changed["items"]} >= {"dropped", "kept"}, "window 2 to 3 drops the first spot"
    gid = next(k.split("/", 1)[1] for k in keys(out) if k.startswith("game/"))
    assert read_entry(out, f"game/{esc(gid)}") == api.game_detail_endpoint(gid)


def test_games_are_bounded_and_scoreboards_exist_for_every_listed_game(snapshot_export):
    out, report = snapshot_export
    game_keys = {k.split("/", 1)[1] for k in keys(out) if k.startswith("game/")}
    assert 0 < len(game_keys) <= len(EXPECTED_TEAMS) * TEST_SELECTION.max_games_per_team
    listed = read_entry(out, "games/all")
    assert {g["gameId"] for g in listed} == game_keys and {g["map"] for g in listed} <= {"lotus", "haven"}
    per_team = read_entry(out, "games/team=gc-c9")
    assert TEST_SELECTION.max_games_per_team <= len(per_team) <= len(game_keys), "own newest games plus games picked for opponents"
    assert all("gc-c9" in {t["id"] for t in g["teams"]} for g in per_team)
    assert [g["startedAt"] for g in per_team] == sorted((g["startedAt"] for g in per_team), reverse=True), "newest first"
    snap = read_entry(out, "snapshot")
    assert snap["replays"] is False and snap["games"] == len(game_keys) and snap["entries"] == report["entries"]


def test_nothing_in_the_export_is_raw_or_a_replay(snapshot_export):
    out, _ = snapshot_export
    assert snapshot.verify_snapshot(out) == []
    assert {p.name for p in out.iterdir()} == {"index.json", "requests.json", "objects", next(out.glob("pack-*.bin")).name}
    assert not any("replay" in k for k in keys(out))
    blob = (out / json.loads((out / "index.json").read_text())["pack"]).read_bytes().decode()
    for banned in ('"frames"', '"keyframes"', '"events"', "jsonl", ".zst"):
        assert banned not in blob


def test_export_is_deterministic(synthetic_cache, tmp_path):
    from datetime import UTC, datetime
    when = datetime(2026, 12, 13, tzinfo=UTC)
    a = snapshot.build_snapshot(TEST_SELECTION, tmp_path / "a", now=when, log=lambda _m: None)
    b = snapshot.build_snapshot(TEST_SELECTION, tmp_path / "b", now=when, log=lambda _m: None)
    assert a["pack"] == b["pack"]
    assert (tmp_path / "a" / "index.json").read_bytes() == (tmp_path / "b" / "index.json").read_bytes()


def test_requests_file_lists_every_entry_with_the_api_path(snapshot_export):
    out, _ = snapshot_export
    requests = json.loads((out / "requests.json").read_text())
    assert {r["entry"] for r in requests} == keys(out)
    assert all(r["path"].startswith("/api/") for r in requests)


# ---- limits and guards ----------------------------------------------------------------------

def test_size_limit_fails_before_anything_is_written(synthetic_cache, tmp_path):
    tiny = snapshot.Selection(**{**TEST_SELECTION.__dict__, "max_total_mb": 0.001})
    with pytest.raises(SnapshotError, match="max_total_mb"):
        snapshot.build_snapshot(tiny, tmp_path / "x", log=lambda _m: None)
    assert not (tmp_path / "x").exists()


def test_verify_catches_tampering_and_banned_fields(snapshot_export, tmp_path):
    out, _ = snapshot_export
    bad = tmp_path / "tampered"
    bad.mkdir()
    for p in out.glob("*.bin"):
        data = bytearray(p.read_bytes())
        data[10] ^= 0xFF
        (bad / p.name).write_bytes(bytes(data))
    (bad / "index.json").write_bytes((out / "index.json").read_bytes())
    assert any("SHA-256" in p for p in snapshot.verify_snapshot(bad))

    w = snapshot._Writer(lambda _m: None)
    w.put("leagues", {}, [])
    w.put("maps", {}, [])
    w.put("snapshot", {}, {"rounds": [{"frames": [1, 2, 3]}]})
    with pytest.raises(SnapshotError, match="banned field"):
        snapshot._write(w, tmp_path / "frames", TEST_SELECTION, "now", False, lambda _m: None)
    assert snapshot.verify_snapshot(tmp_path / "missing") != []


def test_output_inside_the_repo_is_refused(tmp_path):
    repo = tmp_path / "repo"
    with pytest.raises(SnapshotError, match="inside the repository"):
        snapshot.ensure_outside_repo(repo / "deploy" / "out", repo)
    snapshot.ensure_outside_repo(tmp_path / "cache" / "judge-snapshot", repo)


def test_a_failing_entry_is_reported_not_hidden(synthetic_cache, tmp_path, monkeypatch):
    real = api.scout_endpoint

    def flaky(team, map, side="attack"):
        if (team, map, side) == ("gc-c9", "lotus", "attack"):
            raise ValueError("Out of range float values are not JSON compliant")
        return real(team=team, map=map, side=side)

    monkeypatch.setattr(api, "scout_endpoint", flaky)
    report = snapshot.build_snapshot(TEST_SELECTION, tmp_path / "o", log=lambda _m: None)
    assert any("scout gc-c9 lotus attack" in s for s in report["skipped"])
    assert "scout/team=gc-c9&map=lotus&side=attack" not in keys(tmp_path / "o")


def test_synthetic_league_is_labelled_and_has_no_real_ids():
    t = synthetic.build_tables()
    assert all("(synthetic)" in n for n in t["team_meta"]["name"])
    assert all("(synthetic)" in n for n in t["player_games"]["player_name"])
    assert all(str(s).startswith("synth-") for s in t["rounds"]["series_id"])


def test_patterns_are_bounded_game_counts_without_round_streams(snapshot_export):
    out, _ = snapshot_export
    ks = keys(out)
    for m in ("lotus", "haven"):
        for side in ("attack", "defense"):
            key = f"patterns/map={m}&side={side}"
            doc = read_entry(out, key)
            assert set(doc) == {"teams", "rows", "buckets"}
            assert {t["id"] for t in doc["teams"]} <= EXPECTED_TEAMS
            groups = doc["buckets"]
            assert len({(g["gameId"], g["team"]) for g in groups}) == len(groups)
            for g in groups:
                assert set(g) == {"gameId", "team", "event", "name", "rounds", "counts"}
                assert g["team"] in EXPECTED_TEAMS
                assert entry_key("game", id=g["gameId"]) in ks
                assert all(0 < n <= g["rounds"] for _, _, n in g["counts"])
            for team in [None, *EXPECTED_TEAMS]:
                rows = read_entry(out, key + (f"&team={team}" if team else ""))["rows"]
                selected = [g for g in groups if not team or g["team"] == team]
                baseline = [g for g in groups if g["team"] != team]
                assert len(rows) == len({(a, b) for g in selected for a, b, _ in g["counts"]})
                for row in rows:
                    assert row["refs"] == []
                    for scope, hits, total in [(selected, "hits", "rounds"), (baseline, "otherHits", "otherRounds")]:
                        assert row[total] == sum(g["rounds"] for g in scope)
                        assert row[hits] == sum(n for g in scope for a, b, n in g["counts"]
                                                if (a, b) == (row["agent"], row["ability"]))
    assert not any("patterns/" in k and ("event=" in k or "game_id=" in k) for k in ks)
