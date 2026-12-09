"""Gate 3: do rehearsed placements exist in sufficient number? Aggregate output only."""
from __future__ import annotations

import sys

import numpy as np
import pandas as pd
from sklearn.cluster import DBSCAN

from common import is_gc, load, write_md

POS_EPS = 150.0
AIM_DEG = 4.0
AIM_SCALE = POS_EPS / (2 * np.sin(np.radians(AIM_DEG) / 2))  # cm per unit of aim chord
MIN_CASTS, MIN_GAMES = 3, 2


def clusters_for(df: pd.DataFrame, speed_max: float, eps: float, aim_deg: float, rng=None, null: str | None = None):
    df = df[df.speed <= speed_max]
    if len(df) < MIN_CASTS:
        return 0
    X = np.column_stack([df.x, df.y, df.vx_view, df.vy_view, df.vz_view]).astype(float)
    s = eps / (2 * np.sin(np.radians(aim_deg) / 2))
    X[:, 2:] *= s
    games = df.game_id.to_numpy().copy()
    if null == "aim":  # break the joint position/aim structure
        X[:, 2:] = X[rng.permutation(len(X)), 2:]
    elif null == "rounds":  # break the repeated-across-games structure
        games = games[rng.permutation(len(games))]
    lab = DBSCAN(eps=eps, min_samples=MIN_CASTS, metric="chebyshev").fit_predict(X)
    n = 0
    for k in set(lab) - {-1}:
        m = lab == k
        if m.sum() >= MIN_CASTS and len(set(games[m])) >= MIN_GAMES:
            n += 1
    return n


def main():
    rounds, casts, damages, kills, teams = load()
    gc26 = casts[is_gc(casts.event) & casts.event.str.contains("NA") & casts.event.str.contains("2026")]
    gc26 = gc26[(~gc26.lowrate) & (gc26.quality == "ok")]
    # top 8 teams by number of GC NA 2026 games
    tg = gc26.groupby("team_id").game_id.nunique().sort_values(ascending=False)
    top = list(tg.head(8).index)
    names = dict(zip(teams.team_id, teams.name))
    lines = ["# Gate 3: Detect (rehearsed placements)", "",
             "Data: Game Changers NA 2026 (Kickoff, Split 1, Split 2), 5 Hz, quality ok. Top 8 teams by games played. Aggregate counts only.", ""]
    lines += ["| Team | Games | Top-3 maps (games) |", "|---|---|---|"]
    rng = np.random.default_rng(7)
    res = []
    per_pair = []
    for tid in top:
        tdf = gc26[gc26.team_id == tid]
        maps = tdf.groupby("map" if "map" in tdf else "game_id").game_id.nunique()
        # map is on rounds, join via game_id
    gmap = rounds[["game_id", "map"]].drop_duplicates()
    gc26 = gc26.merge(gmap, on="game_id", how="left")
    for tid in top:
        tdf = gc26[gc26.team_id == tid]
        mg = tdf.groupby("map").game_id.nunique().sort_values(ascending=False).head(3)
        lines.append(f"| {names.get(tid, tid)} | {tg[tid]} | " + ", ".join(f"{m} ({n})" for m, n in mg.items()) + " |")
        for m in mg.index:
            sub = tdf[tdf["map"] == m]
            n_obs = n_aim = n_rnd = 0
            for ab, ads in sub.groupby("ability"):
                n_obs += clusters_for(ads, 30, POS_EPS, AIM_DEG)
                n_aim += clusters_for(ads, 30, POS_EPS, AIM_DEG, rng, "aim")
                n_rnd += clusters_for(ads, 30, POS_EPS, AIM_DEG, rng, "rounds")
            per_pair.append({"team": names.get(tid, tid), "map": m, "games": int(mg[m]), "clusters": n_obs,
                             "null_aim": n_aim, "null_rounds": n_rnd})
    pp = pd.DataFrame(per_pair)
    med = pp.clusters.median()
    lines += ["", "## Clusters per (team, map) on each team's top-3 maps", "",
              "Rehearsed cluster = at least 3 casts, from at most 30 cm/s, within 150 cm and 4 degrees, in at least 2 games. "
              "Counted over all abilities of the team on that map. Null A shuffles aim vectors within (team, map, ability); "
              "null B shuffles game labels of casts. (The plan's 'shuffle cast times' leaves position and aim unchanged, so it cannot differ from the observed count; these two nulls test the same idea.)", "",
              "| Team | Map | Games | Observed | Null A (aim shuffled) | Null B (games shuffled) |", "|---|---|---|---|---|---|"]
    for _, r in pp.iterrows():
        lines.append(f"| {r.team} | {r['map']} | {r.games} | {r.clusters} | {r.null_aim} | {r.null_rounds} |")
    lines += ["", f"Median observed clusters per (team, map) pair: **{med}**. Median null A: {pp.null_aim.median()}, null B: {pp.null_rounds.median()}.",
              f"Pairs with at least 5 clusters: {(pp.clusters >= 5).sum()} of {len(pp)}.",
              f"**Gate 3 pass criterion (median >= 5): {'PASS' if med >= 5 else 'FAIL'}**", ""]

    # sensitivity sweep on the same pairs, using three representative abilities-agnostic totals
    lines += ["## Sweep (median clusters across the same pairs)", "", "| Speed max cm/s | Position eps cm | Aim deg | Median clusters |", "|---|---|---|---|"]
    for sp, eps, ad in [(10, 150, 4), (30, 150, 4), (60, 150, 4), (30, 100, 4), (30, 200, 4), (30, 150, 2), (30, 150, 8)]:
        vals = []
        for tid in top:
            tdf = gc26[gc26.team_id == tid]
            mg = tdf.groupby("map").game_id.nunique().sort_values(ascending=False).head(3)
            for m in mg.index:
                sub = tdf[tdf["map"] == m]
                vals.append(sum(clusters_for(a, sp, eps, ad) for _, a in sub.groupby("ability")))
        lines.append(f"| {sp} | {eps} | {ad} | {np.median(vals)} |")

    # which abilities carry the clusters
    ab_tot = {}
    for tid in top:
        tdf = gc26[gc26.team_id == tid]
        mg = tdf.groupby("map").game_id.nunique().sort_values(ascending=False).head(3)
        for m in mg.index:
            for ab, ads in tdf[tdf["map"] == m].groupby("ability"):
                ab_tot[ab] = ab_tot.get(ab, 0) + clusters_for(ads, 30, POS_EPS, AIM_DEG)
    top_ab = sorted(ab_tot.items(), key=lambda kv: -kv[1])[:12]
    lines += ["", "## Abilities with the most rehearsed clusters (summed over the 24 pairs)", "",
              "| Ability | Clusters |", "|---|---|"] + [f"| {a} | {n} |" for a, n in top_ab]

    # buy-phase check
    g = casts[is_gc(casts.event) & ~casts.lowrate]
    g = g.assign(pre=g.t_ms < 0)
    bp = g.groupby("ability").agg(casts=("ts", "size"), in_grid=("in_grid", "mean"), pre_freeze_end=("pre", "mean"))
    bp = bp[bp.casts >= 2000].sort_values("pre_freeze_end", ascending=False)
    lines += ["", "## Buy-phase check (GC, 5 Hz, abilities with at least 2000 casts)",
              "", "Share of casts made before the end of freeze time (buy phase) and share reported by GRID (in_grid).", "",
              "| Ability | Casts | Share before freeze end | Share in GRID |", "|---|---|---|---|"]
    for ab, r in bp.head(20).iterrows():
        lines.append(f"| {ab} | {int(r.casts)} | {r.pre_freeze_end:.0%} | {r.in_grid:.0%} |")
    ng = g.groupby("in_grid").agg(casts=("ts", "size"), pre=("pre", "mean"))
    lines += ["", f"Casts not in GRID: {int(ng.loc[False, 'casts'])} ({ng.loc[False, 'pre']:.0%} before freeze end); in GRID: {int(ng.loc[True, 'casts'])} ({ng.loc[True, 'pre']:.0%} before freeze end)."]
    write_md("gate3_detect.md", "\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    sys.exit(main())
