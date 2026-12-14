"""The Cloudflare Worker (deploy/option-b/worker.js) against a real export, run with Node. Skipped without Node."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from preread.service import api
from preread.service.snapshot import read_entry

NODE = shutil.which("node")
REPO = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(NODE is None, reason="node is not installed")

# Validation cases: the Worker must answer with the same status the FastAPI app gives.
VALIDATION_PATHS = [
    "/api/scout?map=lotus&side=attack",
    "/api/scout?team=gc-c9&map=lotus&side=middle",
    "/api/interpret",
    "/api/windows",
    "/api/radar?team=gc-c9&map=lotus&ref=a",
    "/api/games?limit=0",
    "/api/games?limit=201",
    "/api/games?limit=abc",
    "/api/patterns",
    "/api/patterns?map=lotus&side=middle",
]


def test_worker_serves_the_export_and_matches_the_api_contract(snapshot_export, tmp_path):
    out, _ = snapshot_export
    work = tmp_path / "parity"
    work.mkdir()
    for f in out.glob("*.bin"):
        shutil.copy(f, work / f.name)
    shutil.copy(out / "index.json", work / "index.json")

    expected = []
    for item in json.loads((out / "requests.json").read_text()):
        expected.append({"path": item["path"], "status": 200, "body": read_entry(out, item["entry"])})

    # Query forms the web app uses that differ from the canonical key.
    games = read_entry(out, "games/map=lotus")
    expected += [
        {"path": "/api/games?map=lotus&limit=2", "status": 200, "body": games[:2]},
        {"path": "/api/games?map=lotus&limit=40", "status": 200, "body": games[:40]},
        {"path": "/api/teams?map=lotus&year=2026", "status": 200, "body": read_entry(out, "teams/map=lotus")},
        {"path": "/api/teams?map=lotus&league=Game+Changers+NA&year=2026", "status": 200,
         "body": read_entry(out, "teams/map=lotus&league=Game%20Changers%20NA&year=2026")},
        {"path": "/api/scout?team=gc-c9&map=lotus", "status": 200,
         "body": read_entry(out, "scout/team=gc-c9&map=lotus&side=attack")},
        {"path": "/api/replay/synth-s001/synth-s001-g1/1", "status": 404, "code": "replay_not_in_snapshot"},
        {"path": "/api/scout?team=gc-zulu&map=lotus&side=attack", "status": 404, "code": "not_in_snapshot"},
        {"path": "/api/games/not-a-game", "status": 404, "code": "not_in_snapshot"},
        {"path": "/api/patterns?map=lotus&side=attack&team=gc-c9&team=gc-c9b", "status": 404, "code": "not_in_snapshot"},
        {"path": "/api/patterns?map=lotus&side=attack&event=X", "status": 404, "code": "not_in_snapshot"},
        {"path": "/api/patterns?map=lotus&side=attack&game_id=g", "status": 404, "code": "not_in_snapshot"},
        {"path": "/api/patterns?map=lotus&team=", "status": 200, "body": read_entry(out, "patterns/map=lotus&side=attack")},
    ]
    client = TestClient(api.app)
    for path in VALIDATION_PATHS:
        expected.append({"path": path, "status": client.get(path).status_code})
    assert all(e["status"] == 422 for e in expected if e["path"] in VALIDATION_PATHS)
    (work / "expected.json").write_text(json.dumps(expected))

    res = subprocess.run([NODE, "--test", str(REPO / "deploy/option-b/test/parity.test.mjs")], check=False, capture_output=True, text=True,
                         env={**os.environ, "PREREAD_PARITY_DIR": str(work)}, timeout=120)
    assert res.returncode == 0, res.stdout[-3000:] + res.stderr[-1000:]
    assert "pass 1" in res.stdout and "skipped 0" in res.stdout, "the parity test must run, not skip"


def test_worker_unit_tests_pass():
    res = subprocess.run([NODE, "--test", str(REPO / "deploy/option-b/test/worker.test.mjs")], check=False, capture_output=True,
                         text=True, timeout=120)
    assert res.returncode == 0, res.stdout[-3000:] + res.stderr[-1000:]
