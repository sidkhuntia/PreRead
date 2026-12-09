"""Gate 2: which damaging abilities have a usable landing model? Aggregate output only."""
from __future__ import annotations

import sys

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import GroupKFold

from common import is_gc, load, write_md

WINDOW_MS = 6000


def label_casts(casts: pd.DataFrame, damages: pd.DataFrame, window_ms: int = WINDOW_MS) -> pd.DataFrame:
    abil = set(casts.ability) & set(damages.source.dropna())
    d = damages[damages.source.isin(abil)][["game_id", "round_no", "attacker", "source", "ts", "vx", "vy", "victim"]]
    d = d.rename(columns={"ts": "dts", "source": "ability", "attacker": "player_id"})
    c = casts[casts.ability.isin(abil)].reset_index(drop=True).reset_index(names="cid")
    m = c.merge(d, on=["game_id", "round_no", "player_id", "ability"], how="inner")
    m = m[(m.dts >= m.ts) & (m.dts - m.ts <= window_ms) & m.vx.notna()]
    m = m.sort_values(["cid", "dts"]).drop_duplicates("cid")
    m["dist"] = np.hypot(m.vx - m.x, m.vy - m.y)
    ang_aim = np.degrees(np.arctan2(m.vy_view, m.vx_view))
    ang_vic = np.degrees(np.arctan2(m.vy - m.y, m.vx - m.x))
    m["bearing_err"] = np.abs((ang_aim - ang_vic + 180) % 360 - 180)
    return m, c


def evaluate(m: pd.DataFrame) -> dict:
    X = np.column_stack([m.z.fillna(0), m.vz_view, m.speed, np.hypot(m.vx_view, m.vy_view),
                         pd.factorize(m["map"])[0]]).astype(float)
    y = m.dist.to_numpy()
    g = m.game_id.to_numpy()
    k = min(5, len(set(g)))
    pred = np.zeros(len(m)); base = np.zeros(len(m))
    for tr, te in GroupKFold(k).split(X, y, g):
        mdl = GradientBoostingRegressor(n_estimators=120, max_depth=3, learning_rate=0.05, subsample=0.8, random_state=0).fit(X[tr], y[tr])
        pred[te] = mdl.predict(X[te]); base[te] = np.median(y[tr])
    mae_m, mae_b = np.abs(pred - y).mean(), np.abs(base - y).mean()
    return {"mae_model": mae_m, "mae_base": mae_b, "gain": 1 - mae_m / mae_b}


def main():
    rounds, casts, damages, kills, teams = load()
    gmap = rounds[["game_id", "map"]].drop_duplicates()
    casts = casts.merge(gmap, on="game_id", how="left")
    out = ["# Gate 2: Landing", "",
           "Label: position of the first victim damaged by the same player's same ability within 6 s of the cast (victim position is GRID's 2D position at the damage event, which can lag). "
           "Casts: 5 Hz series, quality ok, speed any. Model: gradient boosting on height, pitch, speed, horizontal aim magnitude, map; leave-game-out 5-fold. Baseline: that ability's median distance. Bearing error is the angle between the aim direction and the direction to the victim.", ""]
    for scope, mask in [("Game Changers (primary)", is_gc(casts.event) & ~casts.lowrate), ("All 5 Hz series", ~casts.lowrate)]:
        cs = casts[mask & (casts.quality == "ok")]
        m, c = label_casts(cs, damages)
        tot = c.groupby("ability").size()
        rows = []
        for ab, sub in m.groupby("ability"):
            n_g = sub.game_id.nunique()
            r = {"ability": ab, "casts": int(tot[ab]), "labelled": len(sub), "coverage": len(sub) / tot[ab], "games": n_g,
                 "bearing_med": sub.bearing_err.median(), "dist_med": sub.dist.median()}
            if len(sub) >= 30 and n_g >= 5:
                r.update(evaluate(sub))
            rows.append(r)
        df = pd.DataFrame(rows).sort_values("labelled", ascending=False)
        df["pass"] = (df.labelled >= 150) & (df.games >= 40) & (df.bearing_med <= 10) & (df.get("gain", 0).fillna(0) >= 0.25)
        out += [f"## {scope}", "", "| Ability | Casts | Labelled | Coverage | Games | Median bearing err (deg) | Median distance (cm) | MAE model | MAE baseline | MAE gain | Pass |", "|---|---|---|---|---|---|---|---|---|---|---|"]
        for _, r in df.iterrows():
            out.append(f"| {r.ability} | {r.casts} | {r.labelled} | {r.coverage:.0%} | {r.games} | {r.bearing_med:.1f} | {r.dist_med:.0f} | "
                       + (f"{r.mae_model:.0f} | {r.mae_base:.0f} | {r.gain:.0%}" if "gain" in r and pd.notna(r.get('gain')) else "- | - | -")
                       + f" | {'yes' if r['pass'] else 'no'} |")
        out += ["", f"Abilities passing: {int(df['pass'].sum())} of {len(df)} ({', '.join(df[df['pass']].ability) or 'none'}).", ""]
    write_md("gate2_landing.md", "\n".join(out) + "\n")
    print("\n".join(out))


if __name__ == "__main__":
    sys.exit(main())
