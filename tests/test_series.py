from preread.ingest.series import _frame_source, parse_ts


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
