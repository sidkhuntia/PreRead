"""Stream GRID series files and ability supplements line by line.

Files are zstd-compressed JSON Lines. Never load a whole file: they expand 50-150x.
A feed file can hold two sessions; sequenceNumber restarts at 1 at each grid-started-feed.
"""
from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import zstandard


def read_jsonl(path: Path) -> Iterator[dict[str, Any]]:
    with zstandard.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                yield json.loads(line)


def iter_sessions(envelopes: Iterator[dict[str, Any]]) -> Iterator[list[dict[str, Any]]]:
    """Split a feed into sessions, starting a new one at each grid-started-feed event."""
    current: list[dict[str, Any]] = []
    for env in envelopes:
        starts = any(e.get("type") == "grid-started-feed" for e in env.get("events", []))
        if starts and current:
            yield current
            current = []
        current.append(env)
    if current:
        yield current


def iter_events(envelopes: Iterator[dict[str, Any]]) -> Iterator[tuple[dict[str, Any], dict[str, Any]]]:
    """Yield (envelope, event) pairs."""
    for env in envelopes:
        for ev in env.get("events", []):
            yield env, ev
