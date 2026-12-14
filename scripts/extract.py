"""Extract flat tables from every VALORANT series into the local cache (derived data, never committed).

Usage: python scripts/extract.py [--limit N]
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from multiprocessing import Pool

import pandas as pd

from preread.config import cache_dir, data_dir
from preread.ingest.report import build_report, describe
from preread.ingest.series import extract_series


def _work(item: tuple[str, str | None]):
    sid, event = item
    try:
        return sid, extract_series(sid, event=event), None
    except Exception as exc:  # noqa: BLE001 - keep going, report at the end
        return sid, None, repr(exc)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--procs", type=int, default=7)
    ap.add_argument("--allow-failures", action="store_true", help="exit 0 even when some series failed")
    args = ap.parse_args()
    with open(data_dir() / "val" / "series.csv", encoding="utf-8", newline="") as fh:
        series = [(r["series_id"], r.get("event")) for r in csv.DictReader(fh)]
    if args.limit:
        series = series[: args.limit]
    out = cache_dir()
    out.mkdir(parents=True, exist_ok=True)
    tables: dict[str, list[dict]] = {"rounds": [], "casts": [], "kills": [], "damages": [], "player_games": []}
    errors = []
    outcomes = []
    with Pool(args.procs) as pool:
        for i, (sid, res, err) in enumerate(pool.imap_unordered(_work, series, chunksize=1), 1):
            if err:
                errors.append((sid, err))
            else:
                for k, rows in tables.items():
                    rows.extend(res[k])
            # the report only reads the rounds table (same row objects, no copy)
            outcomes.append((sid, {"rounds": res["rounds"]} if res else None, err))
            if i % 50 == 0:
                print(f"{i}/{len(series)}", flush=True)
    for k, rows in tables.items():
        pd.DataFrame(rows).to_parquet(out / f"{k}.parquet")
        print(k, len(rows))
    report = build_report(outcomes)
    (out / "extract_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("\n".join(describe(report)))
    return 1 if errors and not args.allow_failures else 0


if __name__ == "__main__":
    sys.exit(main())
