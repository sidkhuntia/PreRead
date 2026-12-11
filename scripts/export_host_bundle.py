"""Build the derived-only folder for the judges' demo host (Hugging Face Space) in PREREAD_CACHE/host/.

Contents: aggregate Parquet tables, stripped team and series lookups (no raw meta CSVs), gzipped
replay bundles. Never contains raw GRID feeds. Output stays inside PREREAD_CACHE; never commit it.

Usage: uv run python scripts/export_host_bundle.py
"""
from __future__ import annotations

import gzip
import shutil
import sys

from preread.config import cache_dir
from preread.service import api

TABLES = ("casts", "rounds", "kills", "damages", "player_games")


def main() -> int:
    src = cache_dir()
    out = src / "host"
    out.mkdir(exist_ok=True)
    for name in TABLES:
        f = src / f"{name}.parquet"
        if f.exists():
            shutil.copy2(f, out / f.name)
        else:
            print(f"missing {f.name} (skipped)")
    api.team_meta().to_parquet(out / "team_meta.parquet", index=False)
    api.series_events().to_parquet(out / "series_events.parquet", index=False)
    rep_out = out / "export" / "replays"
    rep_out.mkdir(parents=True, exist_ok=True)
    n = 0
    for f in sorted((src / "export" / "replays").glob("*.json")):
        target = rep_out / (f.name + ".gz")
        if not target.exists() or target.stat().st_mtime < f.stat().st_mtime:
            with f.open("rb") as i, gzip.open(target, "wb", compresslevel=6) as o:
                shutil.copyfileobj(i, o)
        n += 1
    print(f"host bundle at {out}: {n} replays")
    return 0


if __name__ == "__main__":
    sys.exit(main())
