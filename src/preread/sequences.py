"""Bounded utility sequences and the site that was attacked next.

Question: when this team's rehearsed spots are used in a given order (a pair or triple, earliest first),
does the spike then go down on one site more often than the team's other rounds? This is an
observed tendency in past rounds, not a prediction and not a cause.

Rules, all fixed before looking at any result:
- Elements are rehearsed spots found on the EARLIER games only (see `validation.chrono_split`).
  Spots whose caster stands inside a site area are dropped, because they trivially name the site.
- A round contributes its spots in cast order, first cast of each spot, strictly increasing in time,
  only casts before the plant, at most `per_round_cap` spots per round. Sequences are ordered
  subsequences of length 2 and 3, so the number of candidates is bounded.
- The outcome is the site where the spike was planted (rounds with no plant have no outcome and are
  not counted). Sites are clustered from plant positions and numbered in screen order, the same
  numbering as the interpret panel.
- A candidate needs support in at least `min_rounds` rounds and `min_games` games on the earlier
  games, and hits in at least `min_hits` rounds and `min_hit_games` games. Its p-value is the exact
  one-sided Fisher test against the team's other planted rounds, adjusted with Holm over every
  (sequence, site) pair that met the support rule. It also needs a lift of `min_lift` over those rounds.
- Validation uses only later games: the sequence must occur in at least `min_test_rounds` later
  rounds and beat the earlier rate of that site in non-sequence rounds (one-sided binomial). If the
  later games do not show it often enough the answer is None (not testable), never True.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from itertools import combinations

import numpy as np
import pandas as pd

from preread.baselines import KEY, CastIndex
from preread.interpret import find_sites, order_sites
from preread.model import Placement
from preread.validation import Split, binom_sf, holm_adjust, hypergeom_sf


@dataclass(frozen=True)
class SeqParams:
    lengths: tuple[int, ...] = (2, 3)
    per_round_cap: int = 10
    min_rounds: int = 5
    min_games: int = 3
    min_hits: int = 3
    min_hit_games: int = 2
    alpha: float = 0.05
    min_lift: float = 0.15
    min_test_rounds: int = 3
    test_alpha: float = 0.05


class SiteModel:
    """Spike sites of one map from plant positions, numbered 1..k in screen order."""

    def __init__(self, km, radius: float, rank: np.ndarray):
        self.km, self.radius, self.rank = km, radius, rank

    @property
    def centres(self) -> np.ndarray:
        return self.km.cluster_centers_

    def site_of(self, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
        return self.rank[self.km.predict(np.column_stack([xs, ys]))] + 1

    def inside(self, x: float, y: float) -> bool:
        d = np.hypot(self.centres[:, 0] - x, self.centres[:, 1] - y)
        return bool(d.min() <= self.radius)


def build_site_model(rounds_on_map: pd.DataFrame) -> SiteModel | None:
    """None when the plant columns are missing or there are too few plants to cluster."""
    need = {"plant_x", "plant_y", "attacker", "freeze_end_ts"}
    if not need <= set(rounds_on_map.columns):
        return None
    r = rounds_on_map[rounds_on_map["attacker"].notna() & rounds_on_map["freeze_end_ts"].notna()]
    found = find_sites(r[r["plant_x"].notna()])
    if found is None:
        return None
    km, radius = found
    return SiteModel(km, radius, order_sites(km.cluster_centers_))


def planted_attack_rounds(rounds_on_map: pd.DataFrame, team: str, sites: SiteModel) -> pd.DataFrame:
    """The team's attacking rounds with a plant: KEY, game start, site (1-based) and plant time in ms since freeze end."""
    cols = KEY + ["site", "plant_rel_ms", "start_ts"]
    if "plant_x" not in rounds_on_map.columns:
        return pd.DataFrame(columns=cols)
    r = rounds_on_map[(rounds_on_map["attacker"] == team) & rounds_on_map["plant_x"].notna()
                      & rounds_on_map["plant_ts"].notna()].copy()
    if r.empty:
        return pd.DataFrame(columns=cols)
    base = r["freeze_end_ts"].where(r["freeze_end_ts"].notna(), r["start_ts"])  # same reference as the cast clock
    r["plant_rel_ms"] = r["plant_ts"] - base
    r["site"] = sites.site_of(r["plant_x"].to_numpy(float), r["plant_y"].to_numpy(float))
    r["series_id"] = r["series_id"].astype(str)
    r["game_id"] = r["game_id"].astype(str)
    return r[cols].reset_index(drop=True)


RoundSeq = dict[tuple[str, str, int], list[tuple[int, int]]]  # round -> [(spot index, first cast ms)] in time order


def round_sequences(spots: list[Placement], index: CastIndex, plants: pd.DataFrame, sites: SiteModel,
                    cap: int) -> RoundSeq:
    """For every planted round, the team's spots cast before the plant, earliest first."""
    rows: list[pd.DataFrame] = []
    for i, s in enumerate(spots):
        if sites.inside(s.x, s.y):
            continue
        m = index.match(s.ability, s.x, s.y, (s.aim_x, s.aim_y, s.aim_z))
        if m.empty:
            continue
        m = m[KEY + ["t_ms"]].copy()
        m["series_id"], m["game_id"] = m["series_id"].astype(str), m["game_id"].astype(str)
        m = m.merge(plants[KEY + ["plant_rel_ms"]], on=KEY, how="inner")
        m = m[m["t_ms"] < m["plant_rel_ms"]]
        if m.empty:
            continue
        first = m.groupby(KEY, as_index=False)["t_ms"].min()
        first["spot"] = i
        rows.append(first)
    out: RoundSeq = defaultdict(list)
    if not rows:
        return out
    allr = pd.concat(rows).sort_values(["series_id", "game_id", "round_no", "t_ms", "spot"], kind="stable")
    for (s, g, rn), spot, t in zip(
            zip(allr["series_id"], allr["game_id"], allr["round_no"].astype(int), strict=True),
            allr["spot"].astype(int), allr["t_ms"].astype(int), strict=True):
        lst = out[(s, g, rn)]
        if len(lst) < cap:
            lst.append((spot, t))
    return out


def _occurrences(rs: RoundSeq, lengths: tuple[int, ...]) -> dict[tuple[int, ...], list[tuple[tuple[str, str, int], int]]]:
    """Every ordered pair or triple of spots (strictly increasing cast time) with the round and the last cast time."""
    occ: dict[tuple[int, ...], list[tuple[tuple[str, str, int], int]]] = defaultdict(list)
    for key, items in rs.items():
        for n in lengths:
            for combo in combinations(items, n):
                if all(combo[j][1] < combo[j + 1][1] for j in range(n - 1)):
                    occ[tuple(c[0] for c in combo)].append((key, combo[-1][1]))
    return occ


@dataclass(frozen=True)
class Finding:
    spots: tuple[int, ...]        # indices into the earlier-games spot list, in cast order
    site: int                     # 1-based, screen order
    hits: int                     # all games: rounds with the sequence that planted on `site`
    rounds: int                   # all games: planted rounds with the sequence
    team_rate: float | None       # all games: share of the team's planted rounds on `site`
    validated: bool | None        # True / False on later games, None when not testable
    adjusted_p: float             # Holm-adjusted, earlier games
    later_hits: int
    later_rounds: int
    later_games: int
    refs: tuple[tuple[str, str, int, int], ...]  # (series, game, round, clock ms of the last element)
    earlier_hits: int = 0         # earlier games only: rounds with the sequence that planted on `site`
    earlier_rounds: int = 0       # earlier games only: planted rounds with the sequence
    earlier_team_rate: float | None = None  # earlier games only: share of the team's planted rounds on `site`
    # The non-chain benchmark the later games are tested against: the earlier rate of `site` in planted rounds
    # WITHOUT the sequence, smoothed as (hits + 1) / (rounds + 2). `rest_*` are its raw earlier counts.
    benchmark: float | None = None
    rest_hits: int = 0
    rest_rounds: int = 0


def analyse_sequences(spots: list[Placement], index: CastIndex, plants: pd.DataFrame, sites: SiteModel,
                      split: Split | None, params: SeqParams | None = None, stats: dict | None = None) -> list[Finding]:
    """Mine on earlier games, correct for multiple tests, validate on later games. Empty list when it cannot be done.

    `stats`, when given, is filled with `tested` (hypotheses after the support rule) and `passed` (before validation).
    """
    params = params or SeqParams()
    if split is None or not spots or plants.empty:
        return []
    train_games, test_games = set(split.train), set(split.test)
    site_of = {(r.series_id, r.game_id, int(r.round_no)): int(r.site) for r in plants.itertuples()}
    tr_keys = [k for k in site_of if k[1] in train_games]
    n_tr = len(tr_keys)
    k_site: dict[int, int] = defaultdict(int)
    for k in tr_keys:
        k_site[site_of[k]] += 1
    if n_tr == 0:
        return []

    rs = round_sequences(spots, index, plants, sites, params.per_round_cap)
    occ = _occurrences(rs, params.lengths)

    # candidates on the earlier games, one per (sequence, site) that meets the support rule
    cands: list[tuple[tuple[int, ...], int, int, int, int, float]] = []  # seq, site, n, h, hit_games, p
    for seq, hits_list in occ.items():
        tr = [k for k, _ in hits_list if k[1] in train_games]
        if len(tr) < params.min_rounds or len({k[1] for k in tr}) < params.min_games:
            continue
        n = len(tr)
        for site, big_k in k_site.items():
            h_keys = [k for k in tr if site_of[k] == site]
            h = len(h_keys)
            p = hypergeom_sf(h, n, big_k, n_tr)
            cands.append((seq, site, n, h, len({k[1] for k in h_keys}), p))
    if stats is not None:
        stats["tested"] = len(cands)
    if not cands:
        return []
    adj = holm_adjust([c[5] for c in cands])

    out: list[Finding] = []
    for (seq, site, n, h, hg, _), a in zip(cands, adj, strict=True):
        rest_n, rest_h = n_tr - n, k_site[site] - h
        lift = h / n - (rest_h / rest_n if rest_n > 0 else 0.0)
        if a > params.alpha or h < params.min_hits or hg < params.min_hit_games or lift < params.min_lift:
            continue
        hits_list = occ[seq]
        all_rounds = sorted({k for k, _ in hits_list})
        later = [k for k in all_rounds if k[1] in test_games]
        l_hits = sum(site_of[k] == site for k in later)
        validated: bool | None = None
        p0 = (rest_h + 1) / (rest_n + 2)  # earlier rate of this site without the sequence, smoothed
        if len(later) >= params.min_test_rounds:
            validated = bool(binom_sf(l_hits, len(later), p0) <= params.test_alpha and l_hits / len(later) > p0)
        last = {k: t for k, t in hits_list}
        refs = tuple((k[0], k[1], k[2], int(last[k])) for k in all_rounds)
        n_site_all = sum(1 for v in site_of.values() if v == site)
        out.append(Finding(
            spots=seq, site=site, hits=sum(site_of[k] == site for k in all_rounds), rounds=len(all_rounds),
            team_rate=n_site_all / len(site_of), validated=validated, adjusted_p=float(a),
            later_hits=l_hits, later_rounds=len(later), later_games=len({k[1] for k in later}), refs=refs,
            earlier_hits=h, earlier_rounds=n, earlier_team_rate=k_site[site] / n_tr,
            benchmark=p0, rest_hits=rest_h, rest_rounds=rest_n,
        ))
    if stats is not None:
        stats["passed"] = len(out)
    out.sort(key=lambda f: (f.validated is not True, f.validated is False, f.adjusted_p, -f.hits))
    return out
