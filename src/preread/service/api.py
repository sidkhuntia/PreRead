"""Local API over the cache. Run: uvicorn preread.service.api:app --port 8000

Reads Parquet tables written by scripts/extract.py from PREREAD_CACHE. Nothing is served
that is not an aggregate placement with its evidence.
"""
from __future__ import annotations

from collections.abc import Iterable
from functools import lru_cache
from typing import Annotated

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query

from preread.config import cache_dir, data_dir
from preread.interpret import MapInterpret, analyse_map, team_view
from preread.radar import radar
from preread.service import patterns as patterns_mod
from preread.service.geometry import MapShape, build_shape
from preread.service.names import canonical_agents, display_name
from preread.service.replay import ReplayUnavailableError, load_round_replay
from preread.service.scout import scout
from preread.service.stats import game_detail, list_games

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
    for col in ("team_id", "player_id"):
        casts[col] = casts[col].astype(str)
    for col in ("attacker", "defender"):
        rounds[col] = rounds[col].astype("string")
    casts["agent"] = casts["ability"].map(canonical_agents(casts)).fillna(casts["agent"])
    return casts, rounds


@lru_cache(maxsize=1)
def team_meta() -> pd.DataFrame:
    """team_id, name, events (list) for VALORANT teams, from meta/teams.csv when present."""
    derived = cache_dir() / "team_meta.parquet"
    if derived.exists():
        return pd.read_parquet(derived)
    path = data_dir() / "meta" / "teams.csv"
    if not path.exists():
        return pd.DataFrame(columns=["team_id", "name", "events"])
    df = pd.read_csv(path, dtype=str)
    df = df[df["title"] == "val"].copy()
    df["events"] = df["events"].fillna("").map(lambda s: [e.strip() for e in s.split(";") if e.strip()])
    return df[["team_id", "name", "events"]].reset_index(drop=True)


def league_of(event: str) -> str:
    """'Game Changers NA - Split 1 2025' -> 'Game Changers NA'."""
    return event.split(" - ")[0].strip()


def year_of(event: str) -> str | None:
    tail = event.rsplit(" ", 1)[-1]
    return tail if tail.isdigit() and len(tail) == 4 else None


@lru_cache(maxsize=1)
def games_by_team() -> pd.DataFrame:
    """One row per (team, map, game_id) with the game's year."""
    _, rounds = tables()
    g = rounds.drop_duplicates(["game_id", "attacker", "defender"])
    ts = pd.to_datetime(rounds.groupby("game_id")["start_ts"].min(), unit="ms")
    year = ts.dt.year.rename("year")
    long = pd.concat([
        g[["game_id", "map", "attacker"]].rename(columns={"attacker": "team_id"}),
        g[["game_id", "map", "defender"]].rename(columns={"defender": "team_id"}),
    ]).dropna().drop_duplicates()
    return long.join(year, on="game_id")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/leagues")
def leagues() -> list[dict]:
    """Competitions seen in the team metadata, as {league, years}, largest first."""
    meta = team_meta()
    seen: dict[tuple[str, str], set[str]] = {}
    for team_id, events in zip(meta["team_id"], meta["events"], strict=False):
        for e in events:
            y = year_of(e)
            if y:
                seen.setdefault((league_of(e), y), set()).add(team_id)
    by_league: dict[str, list[tuple[str, int]]] = {}
    for (lg, y), ids in seen.items():
        by_league.setdefault(lg, []).append((y, len(ids)))
    out = [{"league": lg, "years": sorted((y for y, _ in v), reverse=True), "teams": sum(n for _, n in v)}
           for lg, v in by_league.items()]
    return sorted(out, key=lambda d: -d["teams"])


@app.get("/api/teams")
def teams(map: str | None = None, league: str | None = None, year: str | None = None) -> list[dict]:
    """Teams with games on the map, most games first.

    `league`/`year` pick teams by their events in meta/teams.csv. Counts are all games the team
    played on the map, which is what the scout view uses.
    """
    tables()
    g = games_by_team()
    if map is not None:
        g = g[g["map"] == map]
    games = g.groupby("team_id")["game_id"].nunique()
    meta = team_meta().set_index("team_id")
    out = []
    for tid, n in games.items():
        events = meta["events"].get(tid, [])
        if league and not any(league_of(e) == league and (year is None or year_of(e) == year) for e in events):
            continue
        out.append({"id": str(tid), "name": meta["name"].get(tid, str(tid)), "games": int(n)})
    return sorted(out, key=lambda d: (-d["games"], d["name"]))


@app.get("/api/maps")
def maps() -> list[str]:
    _, rounds = tables()
    return sorted(rounds["map"].dropna().unique().tolist())


@lru_cache(maxsize=4)
def _aux_table(name: str, cols: tuple[str, ...]) -> pd.DataFrame | None:
    path = cache_dir() / f"{name}.parquet"
    if not path.exists():
        return None
    df = pd.read_parquet(path)
    df["series_id"] = df["series_id"].astype(str)
    return df[["series_id", "game_id", "round_no", *[c for c in df.columns if c not in ("series_id", "game_id", "round_no")]]]


@lru_cache(maxsize=1)
def _player_games_table() -> pd.DataFrame | None:
    path = cache_dir() / "player_games.parquet"
    if not path.exists():
        return None
    df = pd.read_parquet(path)
    for col in ("series_id", "game_id", "team_id", "player_id"):
        if col in df.columns:
            df[col] = df[col].astype(str)
    return df


def _aux_for_map(name: str, keys: pd.DataFrame) -> pd.DataFrame:
    df = _aux_table(name, ())
    if df is None:
        return pd.DataFrame(columns=["series_id", "game_id", "round_no"])
    return df.merge(keys, on=["series_id", "game_id"])


@lru_cache(maxsize=32)
def shape_for(map_name: str) -> MapShape:
    """Outline from every position seen on the map: casts, kill positions and damage positions."""
    casts, rounds = tables()
    keys = rounds.loc[rounds["map"] == map_name, ["series_id", "game_id"]].drop_duplicates()
    xs = [casts.merge(keys, on=["series_id", "game_id"])[["x", "y"]].to_numpy()]
    for name, cols in (("kills", ["kx", "ky"]), ("damages", ["ax", "ay"])):
        df = _aux_for_map(name, keys)
        if len(df) and all(c in df.columns for c in cols):
            xs.append(df[cols].dropna().to_numpy())
    pts = np.vstack(xs)
    return build_shape(pts[:, 0], pts[:, 1])


@app.get("/api/mapshape")
def mapshape(map: str) -> dict:
    return {"map": map, "name": display_name(map), "path": shape_for(map).path()}


@lru_cache(maxsize=512)
def _scout_cached(team: str, map_name: str, side: str) -> tuple:
    casts, rounds = tables()
    found = scout(casts, rounds, team, map_name, side, landing_ok=LANDING_OK, series_events=series_events())
    shape = shape_for(map_name)
    for d in found:
        d["mx"], d["my"] = shape.project(d["x"], d["y"])
        d["abilityName"] = display_name(d["ability"])
        d["agentName"] = display_name(d["agent"])
    return tuple(found)


@app.get("/api/scout")
def scout_endpoint(team: str, map: str, side: str = Query("attack", pattern="^(attack|defense)$")) -> dict:
    found = list(_scout_cached(team, map, side))
    return {"team": team, "map": map, "side": side, "placements": found}


@lru_cache(maxsize=16)
def interpret_for(map_name: str) -> MapInterpret:
    casts, rounds = tables()
    r = rounds[rounds["map"] == map_name]
    keys = r[["series_id", "game_id"]].drop_duplicates()
    return analyse_map(r, casts.merge(keys, on=["series_id", "game_id"]), _aux_for_map("damages", keys),
                       _aux_for_map("kills", keys), project=shape_for(map_name).project)


@app.get("/api/interpret")
def interpret_endpoint(map: str, team: str | None = None) -> dict:
    """What appeared in the last 10 to 20 seconds before the attack reached a site, league-wide on the map.

    This is evidence from past rounds, not an early warning. When `reliable` is false the UI says
    there is no reliable tell on this map.
    """
    state = interpret_for(map)
    out = dict(state.public)
    if out.get("status") != "ok":
        return {"map": map, **out}
    mine = {t["feature"] + f"|{t['site']}": t for t in team_view(state, team)} if team else {}
    items = []
    for e in out["evidence"]:
        item = {**e, "abilityName": display_name(e["ability"]), "agentName": display_name(e["agent"])}
        t = mine.get(e["feature"] + f"|{e['site']}")
        if t:
            item["team"] = {k: t[k] for k in ("teamRounds", "teamWith", "teamRate", "interval", "thin", "games")}
        items.append(item)
    out["evidence"] = items
    return {"map": map, "team": team, **out}


@lru_cache(maxsize=1)
def series_events() -> pd.DataFrame:
    """series_id, event, start (ISO string) from val/series.csv; empty when the data clone is absent."""
    derived = cache_dir() / "series_events.parquet"
    if derived.exists():
        return pd.read_parquet(derived)
    path = data_dir() / "val" / "series.csv"
    if not path.exists():
        return pd.DataFrame(columns=["series_id", "event", "start"])
    df = pd.read_csv(path, dtype=str)
    return df.rename(columns={"scheduled_start": "start"})[["series_id", "event", "start"]]


@lru_cache(maxsize=32)
def _patterns_prepared(map_name: str, side: str) -> patterns_mod.Prepared:
    casts, rounds = tables()
    return patterns_mod.prepare(casts, rounds, series_events(), map_name, side)


@lru_cache(maxsize=16)
def _patterns_options(map_name: str) -> tuple[tuple[dict, ...], tuple[str, ...]]:
    _, rounds = tables()
    teams_, events_ = patterns_mod.options(rounds, series_events(), team_meta(), map_name)
    return tuple(teams_), tuple(events_)


@lru_cache(maxsize=16)
def _patterns_games(map_name: str) -> tuple[dict, ...]:
    _, rounds = tables()
    return tuple(patterns_mod.games(rounds, series_events(), team_meta(), map_name))


@lru_cache(maxsize=512)
def _patterns_cached(map_name: str, side: str, teams: tuple[str, ...], events: tuple[str, ...],
                     games: tuple[str, ...]) -> tuple:
    return tuple(patterns_mod.build(_patterns_prepared(map_name, side), teams, events, games))


def _picked(values: Iterable[str]) -> tuple[str, ...]:
    return tuple(sorted({v for v in values if v}))


@app.get("/api/patterns")
def patterns_endpoint(map: str, side: str = Query("attack", pattern="^(attack|defense)$"),
                      team: Annotated[list[str], Query()] = (), event: Annotated[list[str], Query()] = (),
                      game_id: Annotated[list[str], Query()] = ()) -> dict:
    """Ability usage on a map and side: share of side rounds with a cast, against other teams.

    `team` (team id), `event` (event name) and `game_id` can each repeat: values OR within a
    filter, AND across filters. Without a team the baseline is the whole league on the map side;
    with teams it is the other teams in the same event scope, ignoring the game choice. `games`
    lists every game on the map, most recent first, whatever the choices.
    """
    teams_, events_ = _patterns_options(map)
    return {"teams": list(teams_), "events": list(events_), "games": list(_patterns_games(map)),
            "rows": list(_patterns_cached(map, side, _picked(team), _picked(event), _picked(game_id)))}


@app.get("/api/windows")
def windows(team: str, map: str | None = None) -> list[dict]:
    """Events (splits) the team played in, oldest first, with games on the map or on any map."""
    _, rounds = tables()
    r = rounds[(rounds["attacker"] == team) | (rounds["defender"] == team)]
    if map is not None:
        r = r[r["map"] == map]
    ev = series_events().set_index("series_id")
    g = r.drop_duplicates(["series_id", "game_id"]).assign(event=lambda d: d["series_id"].map(ev["event"]),
                                                             start=lambda d: d["series_id"].map(ev["start"]))
    g = g.dropna(subset=["event"])
    out = [{"id": name, "games": int(sub["game_id"].nunique()), "first": str(sub["start"].min())[:10]}
           for name, sub in g.groupby("event")]
    return sorted(out, key=lambda d: d["first"])


@lru_cache(maxsize=256)
def _radar_cached(team: str, map_name: str, side: str, ref: str, cur: str) -> dict:
    casts, rounds = tables()
    ev = series_events()
    ref_s, cur_s = set(ev.loc[ev["event"] == ref, "series_id"]), set(ev.loc[ev["event"] == cur, "series_id"])
    if not ref_s or not cur_s:
        raise HTTPException(404, "Unknown window")
    out = radar(casts, rounds, team, map_name, side, ref_s, cur_s)
    shape = shape_for(map_name)
    for d in out["items"]:
        d["mx"], d["my"] = shape.project(d["x"], d["y"])
        d["abilityName"], d["agentName"] = display_name(d["ability"]), display_name(d["agent"])
    return out


@app.get("/api/radar")
def radar_endpoint(team: str, map: str, ref: str, cur: str,
                   side: str = Query("attack", pattern="^(attack|defense)$")) -> dict:
    """New and dropped rehearsed placements between a reference window and the current one (events)."""
    return {"team": team, "map": map, "side": side, "referenceWindow": ref, "currentWindow": cur,
            **_radar_cached(team, map, side, ref, cur)}


@app.get("/api/mirror")
def mirror() -> list[dict]:
    """Cloud9 teams in the data, for the mirror view: what opponents can read about them.

    `lowRate` is true when most of the team's casts come from the 1 Hz VCT 2025 feed.
    """
    casts, _ = tables()
    games = games_by_team().groupby("team_id")["game_id"].nunique()
    meta = team_meta()
    out = []
    for tid, name in zip(meta["team_id"], meta["name"], strict=False):
        if not str(name).lower().startswith("cloud9") or tid not in games.index:
            continue
        mine = casts[casts["team_id"] == tid]
        share = float(mine["lowrate"].mean()) if len(mine) and "lowrate" in mine else 0.0
        out.append({"id": tid, "name": name, "games": int(games[tid]), "lowRate": share >= 0.5,
                    "lowRateShare": share})
    return sorted(out, key=lambda d: -d["games"])


@app.get("/api/games")
def games_endpoint(
    map: str | None = None,
    team: str | None = None,
    limit: int = Query(50, ge=1, le=200),
) -> list[dict]:
    """List matches matching optional map and team filters, newest first."""
    casts, rounds = tables()
    return list_games(
        rounds,
        casts,
        player_games=_player_games_table(),
        team_meta=team_meta(),
        series_events=series_events(),
        map_name=map,
        team_id=team,
        limit=limit,
    )


@app.get("/api/games/{game_id}")
def game_detail_endpoint(game_id: str) -> dict:
    """Match scoreboard and round-by-round summary for one game."""
    casts, rounds = tables()
    detail = game_detail(
        game_id,
        rounds,
        casts,
        kills=_aux_table("kills", ()),
        damages=_aux_table("damages", ()),
        player_games=_player_games_table(),
        team_meta=team_meta(),
        series_events=series_events(),
    )
    if detail is None:
        raise HTTPException(404, f"Unknown game: {game_id}")
    return detail


def _project_for_game(game_id: str):
    try:
        _, rounds = tables()
        sub = rounds.loc[rounds["game_id"].astype(str) == str(game_id), "map"].dropna()
        if not sub.empty:
            return shape_for(str(sub.iloc[0])).project
    except HTTPException:
        return None
    except Exception:  # noqa: BLE001 - fallback to raw coordinates
        return None
    return None


@app.get("/api/replay/{series_id}/{game_id}/{round_no}")
def replay_endpoint(series_id: str, game_id: str, round_no: int) -> dict:
    """Return 10-player keyframes and discrete events for one round."""
    try:
        return load_round_replay(series_id, game_id, round_no, project=_project_for_game(game_id))
    except ReplayUnavailableError as exc:
        raise HTTPException(status_code=404, detail={"code": exc.code, "message": exc.message}) from exc


def _install_hosting() -> None:
    """Judges' demo: optional password gate and the built web app, both driven by env vars."""
    import os
    from pathlib import Path

    from fastapi.staticfiles import StaticFiles

    from preread.service.auth import install

    web = os.environ.get("PREREAD_WEB_DIR")
    if web and Path(web).is_dir():
        app.mount("/", StaticFiles(directory=web, html=True), name="web")
    install(app)


_install_hosting()
