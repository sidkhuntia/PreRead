import json

import zstandard

from preread.ingest.stream import iter_events, iter_sessions, read_jsonl


def write_zst(path, rows):
    data = "\n".join(json.dumps(r) for r in rows).encode()
    path.write_bytes(zstandard.ZstdCompressor().compress(data))


def env(seq, *types):
    return {"id": f"e{seq}", "seriesId": "1", "sequenceNumber": seq, "occurredAt": "2026-01-01T00:00:00.000Z",
            "events": [{"id": f"v{seq}{i}", "type": t} for i, t in enumerate(types)]}


def test_streams_synthetic_file(tmp_path):
    p = tmp_path / "x.jsonl.zst"
    write_zst(p, [env(1, "grid-started-feed"), env(2, "player-used-ability")])
    assert [e["sequenceNumber"] for e in read_jsonl(p)] == [1, 2]


def test_splits_two_sessions(tmp_path):
    p = tmp_path / "x.jsonl.zst"
    write_zst(p, [env(1, "grid-started-feed"), env(2, "a"), env(1, "grid-started-feed"), env(2, "b")])
    sessions = list(iter_sessions(read_jsonl(p)))
    assert len(sessions) == 2 and len(sessions[0]) == 2


def test_iter_events(tmp_path):
    p = tmp_path / "x.jsonl.zst"
    write_zst(p, [env(1, "a", "b")])
    assert [ev["type"] for _, ev in iter_events(read_jsonl(p))] == ["a", "b"]
