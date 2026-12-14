"""Summarise an extraction run: series that failed outright, and rounds that have no ability data.

These are two different problems. A series that raised an error contributes nothing at all and is a
data-loss question. A series whose rounds were extracted without ability data (no supplement, or a game
the supplement does not cover) contributes rounds that must not be counted as "never cast it".
Counts only, no data.
"""
from __future__ import annotations

from collections.abc import Iterable
from typing import Any

# (series id, extracted tables or None, error text or None), as scripts/extract.py collects them
Outcome = tuple[str, dict[str, list[dict]] | None, str | None]


def build_report(outcomes: Iterable[Outcome]) -> dict[str, Any]:
    failed: list[dict[str, str]] = []
    no_ability: list[str] = []
    partial: list[str] = []
    series = rounds_total = rounds_missing = 0
    for sid, res, err in outcomes:
        series += 1
        if err is not None or res is None:
            failed.append({"series_id": str(sid), "error": str(err)})
            continue
        rows = res.get("rounds", [])
        flags = [bool(r.get("ability_data")) for r in rows]
        rounds_total += len(flags)
        rounds_missing += flags.count(False)
        if flags and not any(flags):
            no_ability.append(str(sid))
        elif flags and not all(flags):
            partial.append(str(sid))
    return {
        "series": series,
        "seriesFailed": failed,
        "seriesWithoutAbilityData": sorted(no_ability),
        "seriesPartlyWithoutAbilityData": sorted(partial),
        "rounds": rounds_total,
        "roundsWithoutAbilityData": rounds_missing,
    }


def describe(report: dict[str, Any]) -> list[str]:
    """Plain lines for the console."""
    lines = [
        f"series: {report['series']}, failed outright: {len(report['seriesFailed'])}",
        (f"series with no ability data: {len(report['seriesWithoutAbilityData'])}, "
         f"partly: {len(report['seriesPartlyWithoutAbilityData'])}"),
        (f"rounds: {report['rounds']}, without ability data (excluded from every count): "
         f"{report['roundsWithoutAbilityData']}"),
    ]
    lines += [f"FAILED {f['series_id']}: {f['error']}" for f in report["seriesFailed"]]
    return lines
