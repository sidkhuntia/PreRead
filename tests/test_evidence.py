from preread.detect.placements import find_placements
from preread.evidence import (
    Reliability,
    compare,
    describe,
    evidence_for_placement,
    reliability_for,
    wilson_interval,
)
from preread.model import Cast


def test_wilson_known_value():
    low, high = wilson_interval(7, 9)
    assert 0.45 < low < 0.47 and 0.93 < high < 0.95


def test_wilson_no_trials_is_uninformative():
    assert wilson_interval(0, 0) == (0.0, 1.0)


def test_reliability_levels():
    assert reliability_for(3) is Reliability.RELIABLE
    assert reliability_for(2) is Reliability.EARLY
    assert reliability_for(1) is Reliability.NOT_ENOUGH


def make_placement():
    casts = [Cast("s1", f"g{i % 3}", i, "t", "p", "viper", "wall", "attack", 1000 + i, 0, 0, 1, 0, 0, 0)
             for i in range(9)]
    return find_placements(casts)[0]


def test_evidence_links_back_to_rounds():
    ev = evidence_for_placement(make_placement())
    assert (ev.n_casts, ev.n_games, ev.n_rounds) == (9, 3, 9)
    assert len(ev.rounds) == 9 and ev.reliability is Reliability.RELIABLE


def test_describe_has_counts_and_league():
    ev = evidence_for_placement(make_placement(), compare(7, 9, 0.78))
    text = describe(ev)
    assert "9 casts in 9 rounds across 3 games" in text and "7 of 9" in text and "league: 78%" in text
    assert chr(8212) not in text
