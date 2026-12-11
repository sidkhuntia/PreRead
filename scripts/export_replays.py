"""Export compact 2D replay JSON bundles for curated showcase games into PREREAD_CACHE/export/replays/.

These bundles allow hosted demos (Option B in docs/DEPLOYMENT.md) to serve 2D replays without
mounting raw licensed GRID feeds. Exported files remain strictly inside PREREAD_CACHE and must
never be committed to git.

Usage:
    uv run python scripts/export_replays.py --games SERIES_ID:GAME_ID [SERIES_ID:GAME_ID ...]
    uv run python scripts/export_replays.py --team TEAM_ID --map lotus --limit 3
"""
from __future__ import annotations

import argparse
import sys

import orjson
import pandas as pd

from preread.config import cache_dir
from preread.ingest.replay import extract_game_replay
from preread.service.api import shape_for
from preread.service.replay import export_bundle_path


def _resolve_games(args: argparse.Namespace) -> list[tuple[str, str, str | None]]:
    targets: list[tuple[str, str, str | None]] = []
    if args.games:
        for spec in args.games:
            if ":" not in spec:
                raise SystemExit(f"Invalid --games spec {spec!r}; expected SERIES_ID:GAME_ID")
            sid, gid = spec.split(":", 1)
            targets.append((sid.strip(), gid.strip(), None))
        return targets

    rounds_path = cache_dir() / "rounds.parquet"
    if not rounds_path.exists():
        raise SystemExit(f"Missing {rounds_path}. Run scripts/extract.py first.")
    rounds = pd.read_parquet(rounds_path)
    if args.map:
        rounds = rounds[rounds["map"] == args.map]
    if args.team:
        mask = (rounds["attacker"].astype(str) == args.team) | (rounds["defender"].astype(str) == args.team)
        gids = set(rounds.loc[mask, "game_id"].astype(str).unique())
        rounds = rounds[rounds["game_id"].astype(str).isin(gids)]
    games = (
        rounds.groupby(["series_id", "game_id", "map"], as_index=False)["start_ts"]
        .min()
        .sort_values("start_ts", ascending=False)
        .head(args.limit)
    )
    for row in games.itertuples(index=False):
        targets.append((str(row.series_id), str(row.game_id), str(row.map)))
    return targets


def main() -> int:
    ap = argparse.ArgumentParser(description="Export replay JSON bundles into PREREAD_CACHE/export/replays/")
    ap.add_argument("--games", nargs="*", help="Explicit SERIES_ID:GAME_ID pairs")
    ap.add_argument("--team", type=str, default=None, help="Filter games by team_id")
    ap.add_argument("--map", type=str, default=None, help="Filter games by map name")
    ap.add_argument("--limit", type=int, default=3, help="Max games when filtering by team/map")
    args = ap.parse_args()

    targets = _resolve_games(args)
    if not targets:
        print("No matching games found.")
        return 1

    exported = 0
    for sid, gid, map_name in targets:
        proj = None
        if map_name:
            try:
                proj = shape_for(map_name).project
            except Exception:  # noqa: BLE001 - optional fallback shape
                proj = None
        bundle = extract_game_replay(sid, gid, project=proj)
        if bundle is None:
            print(f"SKIP {sid}:{gid} (not found or invalidated)")
            continue
        out_path = export_bundle_path(sid, gid)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        raw = orjson.dumps(bundle)
        out_path.write_bytes(raw)
        exported += 1
        print(f"OK   {out_path.name} ({len(bundle['rounds'])} rounds, {len(raw) / 1024:.1f} KB)")

    print(f"Exported {exported}/{len(targets)} game bundles.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
