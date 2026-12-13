"""Export the judges' snapshot (docs/DEPLOYMENT.md, Option B): precomputed aggregate API responses.

Reads the local cache (PREREAD_CACHE) only. Writes index.json, a pack of JSON documents and
requests.json to PREREAD_CACHE/judge-snapshot/ by default. Never writes inside the repository,
never uploads, never reads the raw GRID feeds. No replay frames are exported.

Usage:
    uv run python scripts/export_aggregates.py --list-candidates
    uv run python scripts/export_aggregates.py [--selection deploy/option-b/selection.toml] [--out DIR]
    uv run python scripts/export_aggregates.py --verify DIR
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from preread.config import cache_dir
from preread.service import snapshot

REPO = Path(__file__).resolve().parents[1]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--selection", type=Path, default=REPO / "deploy" / "option-b" / "selection.toml")
    ap.add_argument("--out", type=Path, default=None, help="export directory (default PREREAD_CACHE/judge-snapshot)")
    ap.add_argument("--emit-objects", action="store_true", help="also write one JSON file per entry for audits")
    ap.add_argument("--strict", action="store_true", help="exit 1 when any entry was skipped")
    ap.add_argument("--list-candidates", action="store_true", help="print leagues, teams and maps in the cache")
    ap.add_argument("--verify", type=Path, default=None, help="check an existing export directory and exit")
    args = ap.parse_args()

    try:
        if args.verify:
            problems = snapshot.verify_snapshot(args.verify)
            print("\n".join(problems) if problems else f"ok: {args.verify} is consistent and aggregate-only")
            return 1 if problems else 0
        if args.list_candidates:
            print(json.dumps(snapshot.candidates(), indent=2))
            return 0
        out = (args.out or cache_dir() / "judge-snapshot").expanduser()
        snapshot.ensure_outside_repo(out, REPO)
        report = snapshot.build_snapshot(snapshot.load_selection(args.selection), out, emit_objects=args.emit_objects)
    except snapshot.SnapshotError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    print(json.dumps({k: report[k] for k in ("entries", "packBytes", "byKind", "pack", "dir")}, indent=2))
    return 1 if (args.strict and report["skipped"]) else 0


if __name__ == "__main__":
    sys.exit(main())
