"""Local API over the cache. Run: uvicorn preread.service.api:app --port 8000

Reads Parquet tables written by scripts/extract.py from PREREAD_CACHE. Nothing is served
that is not an aggregate placement with its evidence.
"""
from __future__ import annotations

from functools import lru_cache

import pandas as pd
from fastapi import FastAPI, HTTPException, Query

from preread.config import cache_dir, data_dir
from preread.service.scout import coordinates_to_unit, scout

app = FastAPI(title="PreRead", version="0.0.1")

LANDING_OK = frozenset({"snake-bite", "frag-ment", "nanoswarm", "hot-hands", "razorvine", "incendiary"})


@lru_cache(maxsize=1)
def tables() -> tuple[pd.DataFrame, pd.DataFrame]:
    c = cache_dir()
    try:
        casts = pd.read_parquet(c / "casts.parquet")
        rounds = pd.read_parquet(c / "rounds.parquet")
    except FileNotFoundError as exc:
        raise HTTPException(503, "No cache found. Run scripts/extract.py first.") from exc
    for df in (casts, rounds):
        df["series_id"] = df["series_id"].astype(str)
    return casts, rounds


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/teams")
def teams(map: str | None = None) -> list[dict]:
    """Teams with games on the map (or any map), with names from meta/teams.csv when present."""
    _, rounds = tables()
    r = rounds if map is None else rounds[rounds["map"] == map]
    ids = sorted(set(r["attacker"].dropna()) | set(r["defender"].dropna()))
    names: dict[str, str] = {}
    meta = data_dir() / "meta" / "teams.csv"
    if meta.exists():
        df = pd.read_csv(meta, dtype=str)
        df = df[df["title"] == "val"]
        names = dict(zip(df["team_id"], df["name"], strict=False))
    games = r.groupby("attacker")["game_id"].nunique().to_dict()
    return [{"id": i, "name": names.get(i, i), "games": int(games.get(i, 0))} for i in ids]


@app.get("/api/maps")
def maps() -> list[str]:
    _, rounds = tables()
    return sorted(rounds["map"].dropna().unique().tolist())


@app.get("/api/scout")
def scout_endpoint(team: str, map: str, side: str = Query("attack", pattern="^(attack|defense)$")) -> dict:
    casts, rounds = tables()
    found = scout(casts, rounds, team, map, side, landing_ok=LANDING_OK)
    mc = casts[casts["team_id"] == team]
    bounds = (float(mc["x"].min()), float(mc["x"].max()), float(mc["y"].min()), float(mc["y"].max())) if len(mc) else (0, 1, 0, 1)
    return {"team": team, "map": map, "side": side, "placements": coordinates_to_unit(found, bounds)}
