"""Gate 4 helper: write a local sheet of round clock offsets for 5 sample matches (cache only, not committed).

The owner opens each VOD, finds the first round's freeze-end on the video, and checks the offsets of a mid and a last round.
"""
from __future__ import annotations

import sys

import pandas as pd

from preread.config import cache_dir

SAMPLE = ["2972877", "2972883", "2888824", "2888826", "2972926"]


def main():
    r = pd.read_parquet(cache_dir() / "rounds.parquet")
    r = r[r.series_id.isin(SAMPLE)].sort_values(["series_id", "start_ts", "round_no"])
    rows = []
    for (sid, gid), g in r.groupby(["series_id", "game_id"], sort=False):
        t0 = g.freeze_end_ts.iloc[0]
        for _, x in g.iterrows():
            rows.append({"series_id": sid, "map": x["map"], "round": x.round_no,
                         "seconds_after_round1_freeze_end": (x.freeze_end_ts - t0) / 1000.0})
    out = cache_dir() / "gate4_vod_sheet.csv"
    pd.DataFrame(rows).to_csv(out, index=False)
    print(out, len(rows))


if __name__ == "__main__":
    sys.exit(main())
