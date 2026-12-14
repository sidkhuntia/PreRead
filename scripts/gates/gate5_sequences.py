"""Gate 5: fair baselines, held-out persistence and utility sequences. Aggregate output only.

Runs the shipped scout code on every (team, map) with enough games, both sides, and writes counts
and rates to docs/gates/gate5_sequences.md. No team, player or game identifier is written.
Usage: python scripts/gates/gate5_sequences.py [--min-games 8]
"""
from __future__ import annotations

import argparse
import sys

import numpy as np
import pandas as pd
from common import write_md

from preread.config import cache_dir, data_dir
from preread.eligibility import observed_rounds
from preread.service.names import canonical_agents
from preread.service.scout import earlier_evaluation, scout, sequence_study

NULL_RUNS = 3


def load_tables() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    c = cache_dir()
    casts, rounds = pd.read_parquet(c / "casts.parquet"), pd.read_parquet(c / "rounds.parquet")
    for df in (casts, rounds):
        df["series_id"] = df["series_id"].astype(str)
    casts["team_id"] = casts["team_id"].astype(str)
    casts["agent"] = casts["ability"].map(canonical_agents(casts)).fillna(casts["agent"])
    ev = pd.read_csv(data_dir() / "val" / "series.csv", dtype=str)[["series_id", "event"]]
    return casts, rounds, ev


def pct(a: float, b: float) -> str:
    return f"{100 * a / b:.0f}%" if b else "n/a"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-games", type=int, default=8)
    args = ap.parse_args()
    casts, rounds, ev = load_tables()
    g = observed_rounds(rounds, casts).groupby(["attacker", "map"])["game_id"].nunique()
    pairs = [(str(t), m) for (t, m), n in g.items() if n >= args.min_games]

    pl_rows: list[dict] = []
    seq_rows: list[dict] = []
    null_findings = 0
    null_runs = 0
    n_with_split = 0
    tested_total = 0
    earlier = dict.fromkeys(("candidates", "disappeared", "cleared", "notCleared", "couldNotCheck"), 0)
    for i, (team, mp) in enumerate(pairs, 1):
        for side in ("attack", "defense"):
            evaluation = earlier_evaluation(casts, rounds, team, mp, side, series_events=ev)
            if evaluation:
                for metric in earlier:
                    earlier[metric] += evaluation[metric]
            for d in scout(casts, rounds, team, mp, side, series_events=ev):
                held = d["heldOut"]
                pl_rows.append({
                    "side": side, "games": d["games"], "teamRate": d["teamRate"], "league": d["leagueRate"],
                    "eligible": d["eligibleRate"], "peer": d["peerRate"], "interval_low": (d["interval"] or [0])[0],
                    "distinctive": d["distinctive"], "repeated": d["repeated"],
                    "held_hits": held["hits"] if held else None, "held_rounds": held["rounds"] if held else None,
                    "has_seq": d["sequence"] is not None,
                })
                if d["sequence"]:
                    s = d["sequence"]
                    seq_rows.append({"validated": s["validated"], "hits": s["hits"], "rounds": s["rounds"],
                                     "teamRate": s["teamRate"], "later_rounds": s["later"]["rounds"],
                                     "later_hits": s["later"]["hits"]})
        stats: dict = {}
        found = sequence_study(casts, rounds, team, mp, stats=stats)
        if stats:
            n_with_split += 1
            tested_total += stats.get("tested", 0)
        for k in range(NULL_RUNS):
            st: dict = {}
            nf = sequence_study(casts, rounds, team, mp, shuffle_seed=1000 + k, stats=st)
            if st:
                null_runs += 1
                null_findings += int(len(nf) > 0)
        if i % 20 == 0:
            print(f"{i}/{len(pairs)}", file=sys.stderr, flush=True)
        del found

    df = pd.DataFrame(pl_rows)
    n = len(df)
    old_dist = (df["interval_low"] > df["league"].fillna(np.inf)).sum()
    new_dist = df["distinctive"].sum()
    held = df[df["held_rounds"].notna()]
    persisted = (held["held_hits"] >= 1).sum()
    dist_held = held[held["distinctive"]]
    sq = pd.DataFrame(seq_rows)

    lines = [
        "# Gate 5: fair baselines, held-out persistence, utility sequences", "",
        (f"Population: every team and map with at least {args.min_games} games ({len(pairs)} pairs), both sides, "
        "all events, 1 Hz and 5 Hz feeds together. Aggregate counts only; no team or game is named."), "",
        "## Baselines (all placements)", "",
        (f"- Placements: {n}. Distinctive against the league rate alone: {old_dist} ({pct(old_dist, n)}). "
        f"Distinctive against the strictest of league, agent-eligible and same-competition peer rates: {new_dist} ({pct(new_dist, n)})."),
        (f"- Median league / eligible / peer rate: {df['league'].median():.3f} / {df['eligible'].median():.3f} / "
        f"{df['peer'].median():.3f}. Peer rate unavailable for {int(df['peer'].isna().sum())} placements "
        "(an event name was missing)."),
        ("- The eligible and peer rates are higher than the league rate because they leave out teams that could not "
        "have cast the ability (wrong agent) and other competitions. A placement now has to beat the highest."), "",
        "## All setups discovered on earlier games", "",
        f"- Earlier candidates: {earlier['candidates']}, including {earlier['disappeared']} missing from the full-history list.",
        f"- Cleared: {earlier['cleared']}. Did not clear: {earlier['notCleared']}. Could not check: {earlier['couldNotCheck']}.",
        "Comparison teams include the entire observation period. These are retrospective checks.", "",
        "## Later counts for full-history placements only", "",
        (f"- Placements with a held-out count: {len(held)} of {n} ({pct(len(held), n)}). The rest have fewer than 3 games, "
        "tied start times, or no matching spot in the earlier games."),
        (f"- Seen again in at least one later round: {persisted} ({pct(persisted, len(held))}). "
        f"Marked repeated (lower end of the later-rounds interval above every baseline): {int(held['repeated'].eq(True).sum())} "
        f"({pct(held['repeated'].eq(True).sum(), len(held))}); could not be checked against a comparison rate: {int(held['repeated'].isna().sum())}."),
    ]
    if len(held):
        lr = held["held_hits"].sum() / held["held_rounds"].sum()
        dr = held["teamRate"].mean()
        lines.append(f"- Pooled later-round rate {lr:.3f} against mean rate on all games {dr:.3f}. These use different weights.")
    if len(dist_held):
        lines.append(f"- Of the {len(dist_held)} distinctive placements with a held-out count, "
                     f"{int((dist_held['held_hits'] >= 1).sum())} were seen again and "
                     f"{int(dist_held['repeated'].eq(True).sum())} are marked repeated.")
    lines += ["", "## Sequences (attacking, pairs and triples, followed by the planted site)", "",
              f"- (Team, map) pairs with a chronological split: {n_with_split}. Hypotheses tested after the support rule: {tested_total}.",
              f"- Placements carrying a sequence: {int(df['has_seq'].sum())}. Distinct sequence rows attached: {len(sq)}."]
    if len(sq):
        v = sq["validated"]
        lines.append(f"- Validated on later games: {int((v == True).sum())}; tested and not confirmed: {int((v == False).sum())}; "
                     f"not testable (fewer than 3 later rounds with the sequence): {int(v.isna().sum())}.")
    lines += [
        (f"- Null control: site labels shuffled across the team's planted rounds, {NULL_RUNS} shuffles per pair. "
        f"{null_findings} of {null_runs} runs produced any finding ({pct(null_findings, null_runs)}). "
        "The Holm-adjusted rule targets at most 5% of runs."), "",
        ("Honest limit: sequences describe where the spike went after these utility spots in past rounds. They are not a "
        "forecast, and rounds within one game are not independent, so game support and the later-games check carry the weight."), "",
    ]
    out = write_md("gate5_sequences.md", "\n".join(lines))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
