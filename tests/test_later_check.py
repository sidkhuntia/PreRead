"""The later check, spelled out: the benchmark that was beaten, its group, the later range, the chain benchmark.

Synthetic tables only. Nothing here reads GRID data or a cache.
"""
import json

from test_evidence_correctness import SPOT, tables, team_a
from test_sequences import alternating, build

from preread.service.scout import _cohort, earlier_evaluation, scout


def _spot_placement(other=True):
    out = scout(*tables(team_a(lambda g: SPOT), other=other), "A", "lotus", "attack")
    return next(p for p in out if p["ability"] == "toxic-screen")


def test_later_check_names_the_benchmark_its_group_and_the_later_range():
    p = _spot_placement()
    lc = p["laterCheck"]
    assert lc["benchmark"] == p["earlier"]["strictestRate"] == 0.0
    assert lc["cohort"] in ("league", "eligible", "peer")
    assert lc["benchmarkRounds"] == p["earlier"]["baselineRounds"][lc["cohort"]]
    low, high = lc["laterInterval"]
    assert 0.0 <= low <= high <= 1.0 and low > lc["benchmark"]  # the lower end is what `repeated` compares
    assert p["repeated"] is True
    assert lc["earlierSample"] == {"hits": 18, "rounds": 18, "games": 6}
    assert p["heldOut"] == {"hits": 9, "rounds": 9, "games": 3}


def test_later_check_is_aggregate_only_and_json_safe():
    lc = _spot_placement()["laterCheck"]
    assert set(lc) == {"benchmark", "cohort", "benchmarkRounds", "laterInterval", "earlierSample"}
    assert set(lc["earlierSample"]) == {"hits", "rounds", "games"}
    json.dumps(lc, allow_nan=False)
    assert "x" not in lc and "aim" not in lc


def test_later_check_without_a_comparison_is_missing_not_zero():
    lc = _spot_placement(other=False)["laterCheck"]
    assert lc["benchmark"] is None and lc["cohort"] is None and lc["benchmarkRounds"] is None
    assert lc["laterInterval"] is not None  # the later count exists, only the comparison does not


def test_no_split_gives_no_later_check():
    c, r = team_a(lambda g: SPOT, n_games=2)
    out = scout(*tables((c, r)), "A", "lotus", "attack")
    assert all(p["laterCheck"] is None for p in out)


def test_cohort_is_the_group_that_holds_the_highest_rate_and_ties_go_to_the_narrower_group():
    assert _cohort(None, None, None, None) is None
    assert _cohort(0.3, 0.1, 0.3, 0.2) == "eligible"
    assert _cohort(0.3, 0.3, 0.3, None) == "eligible"
    assert _cohort(0.3, 0.3, 0.3, 0.3) == "peer"
    assert _cohort(0.3, 0.3, None, None) == "league"


def test_evaluation_rows_carry_the_cohort():
    ev = earlier_evaluation(*tables(team_a(lambda g: SPOT)), "A", "lotus", "attack")
    assert ev["rows"][0]["strictestCohort"] in ("league", "eligible", "peer")


def test_chain_exposes_the_smoothed_non_chain_benchmark_and_its_sample():
    seq = next(p["sequence"] for p in scout(*build(alternating), "A", "lotus", "attack") if p["sequence"])
    b = seq["benchmark"]
    assert b["smoothed"] is True
    assert b["rate"] == (b["hits"] + 1) / (b["rounds"] + 2)
    # 8 earlier games x 4 planted rounds: 16 have the chain (all on its site), the other 16 never went there
    assert (b["hits"], b["rounds"]) == (0, 16) and b["rate"] == 1 / 18
    assert set(seq["later"]) == {"hits", "rounds", "games"}
    json.dumps(seq["benchmark"], allow_nan=False)


def test_chain_benchmark_does_not_move_when_later_games_change():
    def flips(g, r):
        return (2, True) if (r % 2 == 0 and g < 8) else ((1, True) if r % 2 == 0 else (1, False))
    a = next(p["sequence"] for p in scout(*build(alternating), "A", "lotus", "attack") if p["sequence"])
    b = next(p["sequence"] for p in scout(*build(flips), "A", "lotus", "attack") if p["sequence"])
    assert a["benchmark"] == b["benchmark"]
    assert a["later"] != b["later"]
