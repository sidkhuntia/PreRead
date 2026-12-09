"""Shared loaders for the feasibility gates. Reads the local cache; never writes data outside it."""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from preread.config import cache_dir, data_dir


def load():
    c = cache_dir()
    rounds = pd.read_parquet(c / "rounds.parquet")
    casts = pd.read_parquet(c / "casts.parquet")
    damages = pd.read_parquet(c / "damages.parquet")
    kills = pd.read_parquet(c / "kills.parquet")
    series = pd.read_csv(data_dir() / "val" / "series.csv", dtype=str)[["series_id", "event", "stage", "scheduled_start"]]
    games = pd.read_csv(data_dir() / "meta" / "games.csv", dtype=str)
    games = games[games.title == "val"][["series_id", "game_id", "session_valid", "map"]].rename(columns={"map": "map_meta"})
    teams = pd.read_csv(data_dir() / "meta" / "teams.csv", dtype=str)
    teams = teams[teams.title == "val"][["team_id", "name"]]
    for df in (rounds, casts, damages, kills):
        df["series_id"] = df["series_id"].astype(str)
    rounds = rounds.merge(series, on="series_id", how="left").merge(games, on=["series_id", "game_id"], how="left")
    casts = casts.merge(series[["series_id", "event", "scheduled_start"]], on="series_id", how="left")
    return rounds, casts, damages, kills, teams


def is_gc(event: pd.Series) -> pd.Series:
    return event.str.startswith("Game Changers")


def write_md(name: str, text: str) -> Path:
    p = Path(__file__).resolve().parents[2] / "docs" / "gates" / name
    p.write_text(text, encoding="utf-8")
    return p
