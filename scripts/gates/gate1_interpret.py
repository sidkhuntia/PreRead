"""Gate 1: does early utility predict the site hit? Aggregate output only.

Labels come from plants (site centres are clustered from plant positions per map, no map art).
Features are counts of (ability, zone, caster side) from casts before a cutoff, excluding casts inside site areas.
"""
from __future__ import annotations

import sys

import numpy as np
import pandas as pd
import scipy.sparse as sp
from sklearn.cluster import KMeans
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import silhouette_score
from sklearn.model_selection import GroupKFold

from common import load, write_md

K_ORACLE = [0, 5, 10, 15, 20, 30]
CUT_ABS = [30, 45, 60]
N_ZONES = 10
MIN_LABELLED = 300
THRESH = 0.03
rng = np.random.default_rng(11)


def site_centres(pl: pd.DataFrame, map_name: str):
    xy = pl[["plant_x", "plant_y"]].dropna().to_numpy()
    best = None
    for k in (2, 3):
        km = KMeans(k, n_init=10, random_state=0).fit(xy)
        s = silhouette_score(xy, km.labels_, sample_size=min(3000, len(xy)), random_state=0)
        if best is None or s > best[0] + 0.02:
            best = (s, km, k)
    return best


def logloss(P: np.ndarray, y: np.ndarray) -> np.ndarray:
    return -np.log(np.clip(P[np.arange(len(y)), y], 1e-6, 1))


def team_baseline(teams_tr, y_tr, teams_te, n_cls, base, alpha=2.0):
    tab = {}
    for t, yy in zip(teams_tr, y_tr):
        tab.setdefault(t, np.zeros(n_cls))[yy] += 1
    out = np.tile(base, (len(teams_te), 1))
    for i, t in enumerate(teams_te):
        if t in tab:
            c = tab[t]
            out[i] = (c + alpha * base) / (c.sum() + alpha)
    return out


def cv_eval(X, y, games, teams, groups, n_cls, boost=False):
    """Return per-round log losses for model, map base rate, team base rate."""
    n = len(y)
    L_m, L_b, L_t, L_g = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
    k = min(5, len(set(groups)))
    for tr, te in GroupKFold(k).split(X, y, groups):
        base = np.bincount(y[tr], minlength=n_cls) + 1.0
        base = base / base.sum()
        L_b[te] = logloss(np.tile(base, (len(te), 1)), y[te])
        L_t[te] = logloss(team_baseline(teams[tr], y[tr], teams[te], n_cls, base), y[te])
        best = None
        for C in (0.01, 0.03, 0.1, 0.3):
            inner = []
            sub_g = groups[tr]
            for itr, ite in GroupKFold(min(3, len(set(sub_g)))).split(X[tr], y[tr], sub_g):
                m = LogisticRegression(C=C, max_iter=300).fit(X[tr][itr], y[tr][itr])
                P = np.full((len(ite), n_cls), 1e-6); P[:, m.classes_] = m.predict_proba(X[tr][ite])
                inner.append(logloss(P, y[tr][ite]).mean())
            if best is None or np.mean(inner) < best[0]:
                best = (np.mean(inner), C)
        m = LogisticRegression(C=best[1], max_iter=500).fit(X[tr], y[tr])
        P = np.full((len(te), n_cls), 1e-6); P[:, m.classes_] = m.predict_proba(X[te])
        L_m[te] = logloss(P / P.sum(1, keepdims=True), y[te])
        if boost:
            gb = HistGradientBoostingClassifier(max_iter=80, learning_rate=0.08, max_depth=3, random_state=0).fit(X[tr].toarray(), y[tr])
            P = np.full((len(te), n_cls), 1e-6); P[:, gb.classes_] = gb.predict_proba(X[te].toarray())
            L_g[te] = logloss(P / P.sum(1, keepdims=True), y[te])
    return L_m, L_b, L_t, L_g


def boot_ci(diff: np.ndarray, games: np.ndarray, n=1000):
    ug, inv = np.unique(games, return_inverse=True)
    s = np.bincount(inv, weights=diff); c = np.bincount(inv)
    b = rng.integers(0, len(ug), (n, len(ug)))
    means = s[b].sum(1) / c[b].sum(1)
    return np.percentile(means, [2.5, 97.5])


def main():
    rounds, casts, damages, kills, teams = load()
    r = rounds[(rounds.session_valid != "False") & rounds.attacker.notna() & rounds.freeze_end_ts.notna()].copy()
    r = r.reset_index(drop=True)
    r["rkey"] = np.arange(len(r))
    gmap = r[["game_id", "round_no", "rkey"]]
    c = casts.merge(gmap, on=["game_id", "round_no"], how="inner")
    c = c.merge(r[["rkey", "freeze_end_ts", "attacker"]], on="rkey")
    c["rel"] = (c.ts - c.freeze_end_ts) / 1000.0
    rt = r[["rkey", "freeze_end_ts", "attacker"]].rename(columns={"attacker": "att_team"})
    d = damages.merge(gmap, on=["game_id", "round_no"], how="inner").merge(rt, on="rkey")
    d = d[d.attacker_team == d.att_team]
    d["rel"] = (d.ts - d.freeze_end_ts) / 1000.0
    kl = kills.merge(gmap, on=["game_id", "round_no"], how="inner").merge(rt, on="rkey")
    kl = kl[kl.killer_team == kl.att_team]
    kl["rel"] = (kl.ts - kl.freeze_end_ts) / 1000.0
    out = ["# Gate 1: Interpret", ""]
    summary = []
    site_info = []
    for mp, rm in r.groupby("map"):
        pl = rm[rm.plant_x.notna()]
        if len(pl) < 150:
            continue
        s, km, k = site_centres(pl, mp)
        ctr = km.cluster_centers_
        dist_own = np.linalg.norm(pl[["plant_x", "plant_y"]].to_numpy() - ctr[km.predict(pl[["plant_x", "plant_y"]].to_numpy())], axis=1)
        R = float(np.percentile(dist_own, 95)) * 1.3
        site_info.append((mp, k, len(pl), s, R))

        def near(xs, ys):
            D = np.stack([np.hypot(xs - cx, ys - cy) for cx, cy in ctr], 1)
            return D.argmin(1), D.min(1) <= R

        cm = c[c["rkey"].isin(rm.rkey)].copy()
        cm["site_i"], cm["in_site"] = near(cm.x.to_numpy(), cm.y.to_numpy())
        dm = d[d.rkey.isin(rm.rkey)].dropna(subset=["ax", "ay"]).copy()
        dm["site_i"], dm["in_site"] = near(dm.ax.to_numpy(), dm.ay.to_numpy())
        km2 = kl[kl.rkey.isin(rm.rkey)].dropna(subset=["kx", "ky"]).copy()
        km2["site_i"], km2["in_site"] = near(km2.kx.to_numpy(), km2.ky.to_numpy())
        # zones from cast positions (not in site)
        samp = cm[~cm.in_site][["x", "y"]].sample(min(60000, int((~cm.in_site).sum())), random_state=0)
        zk = KMeans(N_ZONES, n_init=5, random_state=0).fit(samp.to_numpy())
        cm["zone"] = zk.predict(cm[["x", "y"]].to_numpy())
        # first attacker in-site event per round
        ev = pd.concat([
            cm[(cm.side == "attacker") & cm.in_site][["rkey", "rel", "site_i"]],
            dm[dm.in_site][["rkey", "rel", "site_i"]],
            km2[km2.in_site][["rkey", "rel", "site_i"]],
        ]).sort_values("rel").drop_duplicates("rkey")
        rm = rm.merge(ev.rename(columns={"rel": "first_site_rel", "site_i": "inf_site"}), on="rkey", how="left")
        rm["plant_rel"] = (rm.plant_ts - rm.freeze_end_ts) / 1000.0
        rm["plant_site"] = np.where(rm.plant_x.notna(), km.predict(np.nan_to_num(rm[["plant_x", "plant_y"]].to_numpy())), -1)
        walk = (rm.plant_rel - rm.first_site_rel).dropna()
        walk = walk[(walk >= 0) & (walk < 60)]
        med_walk = float(walk.median()) if len(walk) else 6.0
        rm["Te"] = np.where(rm.plant_rel.notna(), np.fmin(rm.first_site_rel.fillna(np.inf), rm.plant_rel - med_walk), rm.first_site_rel)
        rm.loc[~np.isfinite(rm.Te), "Te"] = np.nan
        rm["label_p"] = np.where(rm.plant_site >= 0, rm.plant_site, np.nan)
        rm["label_i"] = np.where(rm.plant_site >= 0, rm.plant_site, rm.inf_site)
        # feature indexing
        cm = cm[~cm.in_site]
        cm["f"] = cm.ability.astype(str) + "|" + cm.zone.astype(str) + "|" + cm.side.astype(str)
        fcodes, fnames = pd.factorize(cm.f)
        cm["fi"] = fcodes
        nF = len(fnames)

        def build(rows: pd.DataFrame, cut: np.ndarray):
            idx = {k: i for i, k in enumerate(rows.rkey)}
            sub = cm[cm.rkey.isin(idx)]
            cutmap = dict(zip(rows.rkey, cut))
            sub = sub[sub.rel <= sub.rkey.map(cutmap)]
            ri = sub.rkey.map(idx).to_numpy()
            M = sp.coo_matrix((np.ones(len(sub)), (ri, sub.fi.to_numpy())), shape=(len(rows), nF)).tocsr()
            M.data = np.log1p(M.data)
            return M

        for label_name, lab in (("planted only", "label_p"), ("planted + inferred", "label_i")):
            lr = rm[rm[lab].notna() & rm.Te.notna()].copy()
            if label_name == "planted only" and True:
                pass
            variants = [("oracle k=%d" % kk, lr, (lr.Te - kk).to_numpy(), kk) for kk in K_ORACLE]
            for ca in CUT_ABS:
                sel = lr[lr.Te > ca]
                variants.append((f"deployable t={ca}s", sel, np.full(len(sel), float(ca)), ca))
            for vname, rows, cut, _ in variants:
                rows = rows.reset_index(drop=True)
                if len(rows) < 60:
                    continue
                X = build(rows, cut)
                y = rows[lab].astype(int).to_numpy()
                n_cls = len(ctr)
                boost = vname == "oracle k=10" and label_name == "planted only"
                Lm, Lb, Lt, Lg = cv_eval(X, y, rows.game_id.to_numpy(), rows.attacker.to_numpy(), rows.game_id.to_numpy(), n_cls, boost)
                gm = rows.game_id.to_numpy()
                imp_b, imp_t = (Lb - Lm), (Lt - Lm)
                rec = {"map": mp, "labels": label_name, "variant": vname, "n": len(rows), "games": rows.game_id.nunique(),
                       "model": Lm.mean(), "base": Lb.mean(), "team": Lt.mean(),
                       "imp_base": imp_b.mean(), "imp_team": imp_t.mean(),
                       "ci_base": boot_ci(imp_b, gm), "ci_team": boot_ci(imp_t, gm)}
                if boost:
                    rec["gb_imp_base"] = (Lb - Lg).mean()
                rec["pass"] = (len(rows) >= MIN_LABELLED and imp_b.mean() >= THRESH and imp_t.mean() >= THRESH
                               and rec["ci_base"][0] > 0 and rec["ci_team"][0] > 0)
                summary.append(rec)
                print(mp, label_name, vname, len(rows), round(imp_b.mean(), 3), round(imp_t.mean(), 3), rec["pass"], flush=True)
        # label coverage
        site_info[-1] = site_info[-1] + (len(rm), int(rm.label_p.notna().sum()), int(rm.label_i.notna().sum()), med_walk)

    S = pd.DataFrame(summary)
    S.to_pickle("/tmp/gate1_summary.pkl")
    out += ["Labels: site centres are clustered from plant positions per map (number of sites chosen by silhouette); "
            "casts within 1.3 x the 95th-percentile plant-to-centre distance of a site centre are excluded from features. "
            "Features: log(1+count) of (ability, zone, caster side), 10 zones per map from cast positions. "
            "Model: multinomial logistic regression, L2, strength chosen by inner grouped CV. Folds: 5-fold grouped by game. "
            "Improvement = baseline log-loss minus model log-loss in nats per round (positive is better); "
            "interval = paired bootstrap over games, 1000 draws.", "",
            "## Maps and labels", "", "| Map | Sites | Plants | Silhouette | Site radius (cm) | Attack rounds | Labelled (planted) | Labelled (planted + inferred) | Median walk (s) |", "|---|---|---|---|---|---|---|---|---|"]
    for mp, k, npl, s, R, nr, lp, li, mw in site_info:
        out.append(f"| {mp} | {k} | {npl} | {s:.2f} | {R:.0f} | {nr} | {lp} | {li} | {mw:.1f} |")
    for lab in ("planted only", "planted + inferred"):
        for vkind, filt in (("Oracle cut (T_e - k)", S.variant.str.startswith("oracle")), ("Deployable cut (absolute round time)", S.variant.str.startswith("deploy"))):
            sub = S[(S.labels == lab) & filt]
            if sub.empty:
                continue
            out += ["", f"## {vkind}, labels: {lab}", "", "| Map | Cut | Rounds | Games | Model | Map base | Team base | Gain vs map | 95% CI | Gain vs team | 95% CI | Pass |", "|---|---|---|---|---|---|---|---|---|---|---|---|"]
            for _, q in sub.iterrows():
                out.append(f"| {q['map']} | {q.variant.split(' ',1)[1]} | {q.n} | {q.games} | {q.model:.3f} | {q.base:.3f} | {q.team:.3f} | {q.imp_base:+.3f} | [{q.ci_base[0]:+.3f}, {q.ci_base[1]:+.3f}] | {q.imp_team:+.3f} | [{q.ci_team[0]:+.3f}, {q.ci_team[1]:+.3f}] | {'yes' if q['pass'] else 'no'} |")
    write_md("gate1_interpret.md", "\n".join(out) + "\n")
    print("\n".join(out[-60:]))


if __name__ == "__main__":
    sys.exit(main())
