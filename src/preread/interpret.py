"""What utility appeared in the last 10 to 20 seconds before an attacked site, per map.

This is evidence, not a forecast. For one map we find the site centres from where the spike was
planted, work out when each attack reached its site (the earlier of the first attacker action on
the site and the plant time minus the median walk), and count which (ability, zone, caster side)
casts appeared in the window 20 to 10 seconds before that moment. We report how much that window
improves a held-out prediction of the attacked site over the map rate, and say plainly when it does
not ("no reliable tell").
"""
from __future__ import annotations

import warnings
from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import silhouette_score
from sklearn.model_selection import GroupKFold

from preread.evidence import wilson_interval

WINDOW_FROM = 20.0  # seconds before the site is reached
WINDOW_TO = 10.0
N_ZONES = 10
MIN_ROUNDS = 150     # labelled rounds needed to say anything for a map
MIN_FEATURE_ROUNDS = 20
THRESH = 0.03        # nats per round, as in gate 1
MAX_PER_SITE = 6
_KEY = ["series_id", "game_id", "round_no"]


@dataclass(frozen=True)
class SiteModel:
    centres: np.ndarray   # (k, 2) game x, y
    radius: float
    median_walk: float


def _key(df: pd.DataFrame) -> pd.Series:
    return df["series_id"].astype(str) + "|" + df["game_id"].astype(str) + "|" + df["round_no"].astype(int).astype(str)


def find_sites(plants: pd.DataFrame) -> tuple[KMeans, float] | None:
    xy = plants[["plant_x", "plant_y"]].dropna().to_numpy()
    if len(xy) < 40:
        return None
    best = None
    for k in (2, 3):
        km = KMeans(k, n_init=10, random_state=0).fit(xy)
        s = silhouette_score(xy, km.labels_, sample_size=min(3000, len(xy)), random_state=0)
        if best is None or s > best[0] + 0.02:
            best = (s, km)
    km = best[1]
    own = np.linalg.norm(xy - km.cluster_centers_[km.predict(xy)], axis=1)
    return km, float(np.percentile(own, 95)) * 1.3


def order_sites(centres: np.ndarray) -> np.ndarray:
    """Site numbers 1..k in screen order: left to right, or top to bottom when the sites stack vertically.

    Screen right is game +y and screen up is game +x, so we sort by y, or by -x for stacked sites.
    """
    spread_y = np.ptp(centres[:, 1])
    spread_x = np.ptp(centres[:, 0])
    key = centres[:, 1] if spread_y >= spread_x else -centres[:, 0]
    rank = np.empty(len(centres), dtype=int)
    rank[np.argsort(key)] = np.arange(len(centres))
    return rank


def round_table(rounds: pd.DataFrame, casts: pd.DataFrame, damages: pd.DataFrame, kills: pd.DataFrame
                ) -> tuple[pd.DataFrame, KMeans, float] | None:
    """One row per planted attack on the map: key, attacker, game, site (screen order), Te in seconds."""
    r = rounds[rounds["attacker"].notna() & rounds["freeze_end_ts"].notna()].copy()
    plants = r[r["plant_x"].notna()]
    found = find_sites(plants)
    if found is None:
        return None
    km, radius = found
    rank = order_sites(km.cluster_centers_)
    r["rk"] = _key(r)
    p = r[r["plant_x"].notna()].copy()
    p["site"] = rank[km.predict(p[["plant_x", "plant_y"]].to_numpy())]
    p["plant_rel"] = (p["plant_ts"] - p["freeze_end_ts"]) / 1000.0
    ctr = km.cluster_centers_

    def in_site(xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
        d = np.min(np.stack([np.hypot(xs - cx, ys - cy) for cx, cy in ctr], 1), axis=1)
        return d <= radius

    fe = r.set_index("rk")["freeze_end_ts"]
    att = r.set_index("rk")["attacker"]
    def first_rel(df: pd.DataFrame) -> pd.Series:
        if df.empty:
            return pd.Series(dtype=float)
        return ((df["ts"] - df["rk"].map(fe).astype(float)) / 1000.0).groupby(df["rk"]).min()

    ev = []
    c = casts.copy()
    c["rk"] = _key(c)
    c = c[c["rk"].isin(fe.index) & (c["side"] == "attacker")]
    c = c[in_site(c["x"].to_numpy(), c["y"].to_numpy())]
    ev.append(first_rel(c))
    d = damages.dropna(subset=["ax", "ay"]).copy()
    d["rk"] = _key(d)
    d = d[d["rk"].isin(fe.index) & (d["attacker_team"].astype(str) == d["rk"].map(att).astype(str))]
    d = d[in_site(d["ax"].to_numpy(), d["ay"].to_numpy())]
    ev.append(first_rel(d))
    k = kills.dropna(subset=["kx", "ky"]).copy()
    k["rk"] = _key(k)
    k = k[k["rk"].isin(fe.index) & (k["killer_team"].astype(str) == k["rk"].map(att).astype(str))]
    k = k[in_site(k["kx"].to_numpy(), k["ky"].to_numpy())]
    ev.append(first_rel(k))
    first = pd.concat(ev, axis=1).min(axis=1).rename("first_site_rel")
    p = p.join(first, on="rk")
    walk = (p["plant_rel"] - p["first_site_rel"]).dropna()
    walk = walk[(walk >= 0) & (walk < 60)]
    med_walk = float(walk.median()) if len(walk) else 6.0
    p["te"] = np.fmin(p["first_site_rel"].fillna(np.inf), p["plant_rel"] - med_walk)
    p = p[np.isfinite(p["te"]) & (p["te"] > WINDOW_FROM)]
    out = p[["rk", "attacker", "game_id", "site", "te", "freeze_end_ts"]].reset_index(drop=True)
    out["attacker"] = out["attacker"].astype(str)
    return out, km, radius


def _zones(casts: pd.DataFrame, km_centres: np.ndarray, radius: float) -> KMeans:
    d = np.min(np.stack([np.hypot(casts["x"].to_numpy() - cx, casts["y"].to_numpy() - cy) for cx, cy in km_centres], 1), axis=1)
    xy = casts.loc[d > radius, ["x", "y"]]
    xy = xy.sample(min(60000, len(xy)), random_state=0)
    return KMeans(N_ZONES, n_init=5, random_state=0).fit(xy.to_numpy())


def _logloss(P: np.ndarray, y: np.ndarray) -> np.ndarray:
    return -np.log(np.clip(P[np.arange(len(y)), y], 1e-6, 1))


def held_out_gain(X: np.ndarray, y: np.ndarray, games: np.ndarray, teams: np.ndarray, n_cls: int,
                  seed: int = 11) -> dict:
    """Grouped 5-fold gain of a logistic model over the map rate and over the team rate, nats per round."""
    n = len(y)
    lm, lb, lt = np.zeros(n), np.zeros(n), np.zeros(n)
    k = min(5, len(set(games)))
    for tr, te in GroupKFold(k).split(X, y, games):
        base = np.bincount(y[tr], minlength=n_cls) + 1.0
        base /= base.sum()
        lb[te] = _logloss(np.tile(base, (len(te), 1)), y[te])
        tab: dict[str, np.ndarray] = {}
        for t, yy in zip(teams[tr], y[tr], strict=False):
            tab.setdefault(t, np.zeros(n_cls))[yy] += 1
        pt = np.tile(base, (len(te), 1))
        for i, t in enumerate(teams[te]):
            if t in tab:
                pt[i] = (tab[t] + 2.0 * base) / (tab[t].sum() + 2.0)
        lt[te] = _logloss(pt, y[te])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", FutureWarning)  # sklearn renames C; keep working on both
            m = LogisticRegression(C=0.1, max_iter=400).fit(X[tr], y[tr])
        P = np.full((len(te), n_cls), 1e-6)
        P[:, m.classes_] = m.predict_proba(X[te])
        lm[te] = _logloss(P / P.sum(1, keepdims=True), y[te])
    rng = np.random.default_rng(seed)
    ug, inv = np.unique(games, return_inverse=True)

    def ci(diff: np.ndarray) -> list[float]:
        s = np.bincount(inv, weights=diff)
        c = np.bincount(inv)
        b = rng.integers(0, len(ug), (500, len(ug)))
        means = s[b].sum(1) / c[b].sum(1)
        return [float(v) for v in np.percentile(means, [2.5, 97.5])]

    gb, gt = lb - lm, lt - lm
    return {"gainMap": float(gb.mean()), "ciMap": ci(gb), "gainTeam": float(gt.mean()), "ciTeam": ci(gt)}


@dataclass
class MapInterpret:
    """Public summary (JSON-safe) plus the per-round tables needed to compute a team's own rates."""

    public: dict
    rounds: pd.DataFrame | None = None   # rk, attacker, game_id, site
    presence: pd.DataFrame | None = None  # rk, feature, site


def analyse_map(rounds: pd.DataFrame, casts: pd.DataFrame, damages: pd.DataFrame, kills: pd.DataFrame,
                project=None) -> MapInterpret:
    """Evidence for one map. `project(x, y)` turns game cm into 0..100 map coordinates."""
    built = round_table(rounds, casts, damages, kills)
    if built is None or len(built[0]) < MIN_ROUNDS:
        return MapInterpret({"status": "too few rounds", "rounds": 0 if built is None else len(built[0])})
    rt, km, radius = built
    ctr = km.cluster_centers_
    c = casts.copy()
    c["rk"] = _key(c)
    c = c[c["rk"].isin(set(rt["rk"]))].copy()
    far = np.min(np.stack([np.hypot(c["x"].to_numpy() - cx, c["y"].to_numpy() - cy) for cx, cy in ctr], 1), axis=1) > radius
    c = c[far]
    zk = _zones(c, ctr, radius)
    c["zone"] = zk.predict(c[["x", "y"]].to_numpy())
    rel = (c["ts"] - c["rk"].map(rt.set_index("rk")["freeze_end_ts"])) / 1000.0
    c["gap"] = c["rk"].map(rt.set_index("rk")["te"]) - rel
    w = c[(c["gap"] >= WINDOW_TO) & (c["gap"] <= WINDOW_FROM)]
    w = w.assign(feature=w["ability"].astype(str) + "|" + w["zone"].astype(str) + "|" + w["side"].astype(str))
    pres = w.drop_duplicates(["rk", "feature"])[["rk", "feature", "ability", "side", "zone", "agent"]]
    n_site = rt.groupby("site").size()
    rk_site = rt.set_index("rk")["site"]
    pres = pres.assign(site=pres["rk"].map(rk_site))
    n_total = len(rt)
    sites_out = []
    rank = order_sites(km.cluster_centers_)
    for i, ctr in enumerate(km.cluster_centers_):
        mx, my = project(ctr[0], ctr[1]) if project else (50.0, 50.0)
        sites_out.append({
            "site": int(rank[i]) + 1, "x": float(ctr[0]), "y": float(ctr[1]),
            "mx": mx, "my": my, "rounds": int(n_site.get(rank[i], 0)),
        })
    sites_out.sort(key=lambda d: d["site"])

    counts = pres.groupby(["feature", "site"]).size().unstack(fill_value=0)
    totals = counts.sum(axis=1)
    keep = totals[totals >= MIN_FEATURE_ROUNDS].index
    meta = pres.drop_duplicates("feature").set_index("feature")
    zone_xy = zk.cluster_centers_
    evidence: list[dict] = []
    for f in keep:
        for s, n_s in n_site.items():
            a = int(counts.loc[f].get(s, 0))
            b = int(totals[f]) - a
            n_o = n_total - int(n_s)
            if a == 0 or n_o == 0:
                continue
            p1, p0 = a / n_s, b / n_o
            lo1, _ = wilson_interval(a, int(n_s))
            _, hi0 = wilson_interval(b, n_o)
            if lo1 <= hi0:
                continue  # intervals overlap: not different enough to show
            m = meta.loc[f]
            zx, zy = zone_xy[int(m["zone"])]
            zmx, zmy = project(zx, zy) if project else (50.0, 50.0)
            evidence.append({
                "feature": f, "site": int(s) + 1, "ability": str(m["ability"]), "agent": str(m["agent"]),
                "side": str(m["side"]), "x": float(zx), "y": float(zy), "mx": zmx, "my": zmy,
                "roundsAtSite": int(n_s), "withUtility": a, "rateAtSite": p1,
                "roundsElsewhere": int(n_o), "withUtilityElsewhere": b, "rateElsewhere": p0,
                "uplift": p1 - p0,
            })
    out_ev: list[dict] = []
    for s in sorted({e["site"] for e in evidence}):
        top = sorted((e for e in evidence if e["site"] == s), key=lambda e: -e["uplift"])[:MAX_PER_SITE]
        out_ev.extend(top)

    # held-out gain from presence of every kept feature
    fidx = {f: i for i, f in enumerate(keep)}
    ridx = {k: i for i, k in enumerate(rt["rk"])}
    X = np.zeros((len(rt), len(fidx)))
    sub = pres[pres["feature"].isin(fidx)]
    X[sub["rk"].map(ridx).to_numpy(), sub["feature"].map(fidx).to_numpy()] = 1.0
    y = rt["site"].astype(int).to_numpy()
    gain = held_out_gain(X, y, rt["game_id"].to_numpy(), rt["attacker"].to_numpy(), n_cls=int(y.max()) + 1) if len(fidx) else None
    reliable = bool(gain and gain["gainMap"] >= THRESH and gain["gainTeam"] >= THRESH
                    and gain["ciMap"][0] > 0 and gain["ciTeam"][0] > 0)
    public = {
        "status": "ok", "windowFrom": WINDOW_FROM, "windowTo": WINDOW_TO,
        "rounds": n_total, "games": int(rt["game_id"].nunique()),
        "sites": sites_out, "evidence": out_ev, "gain": gain, "reliable": reliable,
    }
    return MapInterpret(public, rt[["rk", "attacker", "game_id", "site"]], pres[["rk", "feature", "site"]])


def team_view(state: MapInterpret, team_id: str) -> list[dict]:
    """For each evidence item, the team's own rate at that site next to everyone else's."""
    if state.rounds is None or state.presence is None:
        return []
    rt, pres = state.rounds, state.presence
    mine = rt[rt["attacker"] == str(team_id)]
    out = []
    for e in state.public["evidence"]:
        site = e["site"] - 1
        mine_s = mine[mine["site"] == site]
        n = len(mine_s)
        hit = int(pres[(pres["feature"] == e["feature"]) & pres["rk"].isin(set(mine_s["rk"]))].shape[0])
        lo, hi = wilson_interval(hit, n) if n else (0.0, 0.0)
        out.append({
            "feature": e["feature"], "site": e["site"], "teamRounds": n, "teamWith": hit,
            "teamRate": (hit / n) if n else None, "interval": [lo, hi] if n else None,
            "leagueRate": e["rateAtSite"], "thin": n < 8,
            "games": int(mine_s["game_id"].nunique()),
        })
    return out
