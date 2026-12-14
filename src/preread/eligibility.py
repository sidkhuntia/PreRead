"""Which rounds can be counted as "this ability was not cast": only rounds with ability data.

GRID ability casts come from a separate supplement. When a series has no supplement, or the supplement
does not cover a game, extraction still emits the rounds (from the main feed) but no casts. Counting
those rounds would turn missing data into "never cast it", for the team and for the other teams alike.

A round is OBSERVED when its game has ability data. Extraction writes this as the boolean column
`ability_data` on the rounds table. Tables extracted before that column existed are handled by
inference: a game is observed when any cast of any team was extracted for it. A genuine round in which
nobody cast the ability is observed, and counts as zero.
"""
from __future__ import annotations

import pandas as pd

GAME_KEY = ["series_id", "game_id"]


def observed_mask(rounds: pd.DataFrame, casts: pd.DataFrame) -> pd.Series:
    """True for every round whose game has ability data (index aligned with `rounds`)."""
    if rounds.empty:
        return pd.Series(dtype=bool, index=rounds.index)
    keys = rounds[GAME_KEY].astype(str)
    if len(casts):
        seen = casts[GAME_KEY].astype(str).drop_duplicates().assign(_seen=True)
        inferred = keys.merge(seen, on=GAME_KEY, how="left")["_seen"].fillna(False).astype(bool).to_numpy()
    else:
        inferred = pd.Series(False, index=rounds.index).to_numpy()
    inferred = pd.Series(inferred, index=rounds.index)
    if "ability_data" not in rounds.columns:
        return inferred
    flag = rounds["ability_data"]
    return flag.where(flag.notna(), inferred).astype(bool)


def observed_rounds(rounds: pd.DataFrame, casts: pd.DataFrame) -> pd.DataFrame:
    """The rounds with ability data. Use for every denominator, team and comparison alike."""
    return rounds[observed_mask(rounds, casts)]
