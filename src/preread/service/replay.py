"""In-memory LRU cache, disk cache, and static bundle loader for 2D round replays.

Lookup order:
1. In-memory LRU cache (maxsize=16 games)
2. Pre-exported static bundle: PREREAD_CACHE/export/replays/{series_id}_{game_id}.json[.gz]
3. Local disk cache: PREREAD_CACHE/replays/{series_id}_{game_id}.json
4. On-demand streaming extraction from STL_DATA_DIR via preread.ingest.replay
"""
from __future__ import annotations

import gzip
from collections import OrderedDict
from pathlib import Path
from typing import Any

import orjson

from preread.config import cache_dir, data_dir, feed_path
from preread.ingest.replay import ProjectFn, extract_game_replay

_CACHE_MAX = 16
_MEM_CACHE: OrderedDict[tuple[str, str, str, str], dict[str, Any]] = OrderedDict()


class ReplayUnavailableError(Exception):
    """Structured error when a replay cannot be served (missing feed, game, or round)."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def clear_replay_cache() -> None:
    _MEM_CACHE.clear()


def _safe_token(raw: str) -> str:
    return "".join(ch for ch in str(raw) if ch.isalnum() or ch in ("-", "_"))


def replay_bundle_filename(series_id: str, game_id: str) -> str:
    return f"{_safe_token(series_id)}_{_safe_token(game_id)}.json"


def export_bundle_path(series_id: str, game_id: str) -> Path:
    return cache_dir() / "export" / "replays" / replay_bundle_filename(series_id, game_id)


def export_bundle_gz_path(series_id: str, game_id: str) -> Path:
    return export_bundle_path(series_id, game_id).with_name(replay_bundle_filename(series_id, game_id) + ".gz")


def cache_bundle_path(series_id: str, game_id: str) -> Path:
    return cache_dir() / "replays" / replay_bundle_filename(series_id, game_id)


def _read_json(path: Path) -> dict[str, Any]:
    raw = path.read_bytes()
    if path.suffix == ".gz":
        raw = gzip.decompress(raw)
    return orjson.loads(raw)


def _write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(orjson.dumps(payload))
    tmp.replace(path)


def _mem_get(key: tuple[str, str, str, str]) -> dict[str, Any] | None:
    val = _MEM_CACHE.get(key)
    if val is not None:
        _MEM_CACHE.move_to_end(key)
    return val


def _mem_put(key: tuple[str, str, str, str], val: dict[str, Any]) -> None:
    _MEM_CACHE[key] = val
    _MEM_CACHE.move_to_end(key)
    while len(_MEM_CACHE) > _CACHE_MAX:
        _MEM_CACHE.popitem(last=False)


def load_game_replay(
    series_id: str,
    game_id: str,
    project: ProjectFn | None = None,
) -> dict[str, Any]:
    """Load or extract the replay bundle for one game, caching in memory and on disk."""
    sid = str(series_id)
    gid = str(game_id)
    key = (sid, gid, str(cache_dir()), str(data_dir()))

    cached = _mem_get(key)
    if cached is not None:
        return cached

    for candidate in (export_bundle_gz_path(sid, gid), export_bundle_path(sid, gid), cache_bundle_path(sid, gid)):
        if candidate.exists():
            bundle = _read_json(candidate)
            _mem_put(key, bundle)
            return bundle

    fp = feed_path(sid)
    if not fp.exists():
        raise ReplayUnavailableError(
            "feed_missing",
            f"Raw GRID feed is not available locally for series {sid} and no static replay bundle was found.",
        )

    bundle = extract_game_replay(sid, gid, project=project)
    if bundle is None:
        raise ReplayUnavailableError(
            "game_not_found",
            f"Game {gid} was not found or was invalidated in series {sid}.",
        )

    _write_json_atomic(cache_bundle_path(sid, gid), bundle)
    _mem_put(key, bundle)
    return bundle


def load_round_replay(
    series_id: str,
    game_id: str,
    round_no: int,
    project: ProjectFn | None = None,
) -> dict[str, Any]:
    """Return one RoundReplay payload for (series_id, game_id, round_no)."""
    bundle = load_game_replay(series_id, game_id, project=project)
    rnd = (bundle.get("rounds") or {}).get(str(int(round_no)))
    if rnd is None:
        raise ReplayUnavailableError(
            "round_not_found",
            f"Round {round_no} was not found in game {game_id}.",
        )
    return rnd
