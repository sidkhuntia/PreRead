"""Shared fixtures for the judges' snapshot tests: a synthetic cache and an export built from it."""
from __future__ import annotations

import pytest

from preread import synthetic
from preread.service import snapshot

# Tight enough that the selection visibly filters: 2 GC teams, 1 VCT team plus both Cloud9 teams,
# two maps (not ascent), 3 games per team, 2 radar windows, 5 refs per placement.
TEST_SELECTION = snapshot.Selection(
    name="test",
    leagues=(snapshot.LeagueSel("Game Changers NA", ("2026",), 2), snapshot.LeagueSel("VCT Americas", ("2025",), 1)),
    always_include=("Cloud9",),
    maps=("lotus", "haven"),
    max_teams=10,
    max_games_per_team=3,
    radar_windows=2,
    max_refs_per_placement=5,
    max_total_mb=5.0,
)


@pytest.fixture(scope="module")
def synthetic_cache(tmp_path_factory):
    """PREREAD_CACHE pointing at a synthetic cache for the whole module; API caches reset around it."""
    cache = synthetic.write_cache(tmp_path_factory.mktemp("synthetic-cache"))
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("PREREAD_CACHE", str(cache))
        mp.setenv("STL_DATA_DIR", str(cache / "no-raw-data-here"))
        snapshot.reset_api_caches()
        yield cache
    snapshot.reset_api_caches()


@pytest.fixture(scope="module")
def snapshot_export(synthetic_cache, tmp_path_factory):
    out = tmp_path_factory.mktemp("judge-snapshot")
    report = snapshot.build_snapshot(TEST_SELECTION, out, emit_objects=True, log=lambda _m: None)
    return out, report
