"""Paths for the licensed data clone and the derived-data cache.

Both live outside the repository. Nothing derived from the data is ever committed.
"""
from __future__ import annotations

import os
from pathlib import Path


def data_dir() -> Path:
    return Path(os.environ.get("STL_DATA_DIR", "../stl-hackathon-2026-grid-starter")).expanduser()


def cache_dir() -> Path:
    return Path(os.environ.get("PREREAD_CACHE", "~/.cache/preread")).expanduser()


def feed_path(series_id: str | int) -> Path:
    return data_dir() / "val" / f"events_{series_id}_grid.jsonl.zst"


def supplement_path(series_id: str | int) -> Path:
    return data_dir() / "val-ability-supplements" / f"{series_id}.jsonl.zst"
