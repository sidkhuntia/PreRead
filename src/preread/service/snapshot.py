"""Judges' snapshot (docs/DEPLOYMENT.md, Option B): precomputed aggregate API responses in one pack.

The snapshot holds the exact JSON the local API would return for a curated set of requests (leagues,
maps, teams, scouting placements, interpret evidence, windows, Change Radar, game summaries). It never
holds raw feeds, Parquet tables, replay frames or any file copied from the data clone.

Layout of an export directory (everything stays outside git, in PREREAD_CACHE by default):

    index.json         entry key -> [offset, length] inside the pack, plus the pack's name and SHA-256
    pack-<sha>.bin     the JSON documents concatenated (this and index.json are the only two uploads)
    requests.json      every API request the snapshot answers, for smoke tests (local only)
    objects/           one file per entry, only with --emit-objects (for audits with jq, local only)

The Cloudflare Worker in deploy/option-b/ maps an incoming API request to an entry key with the same
rules as `entry_key` below. Keep `esc` and `entry_key` in step with deploy/option-b/worker.js.
"""
from __future__ import annotations

import copy
import hashlib
import json
import tomllib
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlencode

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder

from preread.service import api, patterns
from preread.service.names import display_name
from preread.service.stats import list_games

SNAPSHOT_VERSION = 1
SIDES = ("attack", "defense")
GAMES_LIST_MAX = 200  # the API maximum for /api/games?limit=
DEFAULT_LEAGUE, DEFAULT_YEAR = "Game Changers NA", "2026"  # what web/src/App.tsx opens on
_SAFE = frozenset("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-")

# Query parameters per endpoint, in the order they appear in an entry key.
ENDPOINT_PARAMS: dict[str, tuple[str, ...]] = {
    "teams": ("map", "league", "year"),
    "scout": ("team", "map", "side"),
    "interpret": ("map", "team"),
    "windows": ("team", "map"),
    "radar": ("team", "map", "side", "ref", "cur"),
    "games": ("map", "team"),
    "patterns": ("map", "side", "team"),
}
# Fields that must never appear in a snapshot entry: replay frames and raw event streams.
BANNED_KEYS = frozenset({"frames", "keyframes", "events"})


class SnapshotError(Exception):
    """Selection or export problem the owner has to fix."""


# ---------------------------------------------------------------------------------------------
# Entry keys (mirrored in deploy/option-b/worker.js)
# ---------------------------------------------------------------------------------------------

def esc(value: str) -> str:
    """Keep [A-Za-z0-9._-], percent-encode every other UTF-8 byte (uppercase hex)."""
    return "".join(ch if ch in _SAFE else "".join(f"%{b:02X}" for b in ch.encode("utf-8")) for ch in str(value))


def entry_key(endpoint: str, **params: str | None) -> str:
    """Canonical key of one API response, e.g. 'scout/team=T1&map=lotus&side=attack'.

    Parameters that are None are left out. `leagues`, `maps`, `mirror` and `snapshot` have no
    parameters and use their own name as the key. `game` takes `id`. A list endpoint with no
    parameters uses 'all'.
    """
    if endpoint in ("leagues", "maps", "mirror", "snapshot"):
        return endpoint
    if endpoint == "game":
        return f"game/{esc(str(params['id']))}"
    order = ENDPOINT_PARAMS[endpoint]
    unknown = set(params) - set(order)
    if unknown:
        raise ValueError(f"unknown parameters for {endpoint}: {sorted(unknown)}")
    parts = [f"{k}={esc(str(params[k]))}" for k in order if params.get(k) is not None]
    return f"{endpoint}/{'&'.join(parts) if parts else 'all'}"


def request_path(endpoint: str, **params: str | None) -> str:
    """The API path and query the entry answers."""
    if endpoint in ("leagues", "maps", "mirror", "snapshot"):
        return f"/api/{endpoint}"
    if endpoint == "game":
        return f"/api/games/{quote(str(params['id']), safe='')}"
    api_name = "games" if endpoint == "games" else endpoint
    order = ENDPOINT_PARAMS[endpoint]
    query = urlencode([(k, str(params[k])) for k in order if params.get(k) is not None], quote_via=quote)
    return f"/api/{api_name}" + (f"?{query}" if query else "")


# ---------------------------------------------------------------------------------------------
# Selection
# ---------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class LeagueSel:
    name: str
    years: tuple[str, ...] = ()
    top_teams: int = 0  # 0 = every team with games in the league and years


@dataclass(frozen=True)
class Selection:
    name: str = "judges"
    leagues: tuple[LeagueSel, ...] = ()
    always_include: tuple[str, ...] = ("Cloud9",)  # team-name prefixes, case-insensitive
    include_ids: tuple[str, ...] = ()
    exclude_ids: tuple[str, ...] = ()
    maps: tuple[str, ...] = ()  # empty = every map the selected teams played
    max_teams: int = 24
    max_games_per_team: int = 12
    radar_windows: int = 4
    max_refs_per_placement: int = 25
    max_total_mb: float = 60.0


_TOP_KEYS = {"name", "league", "teams", "maps", "limits"}
_LEAGUE_KEYS = {"name", "years", "top_teams"}
_TEAMS_KEYS = {"always_include", "include_ids", "exclude_ids"}
_MAPS_KEYS = {"include"}
_LIMIT_KEYS = {"max_teams", "max_games_per_team", "radar_windows", "max_refs_per_placement", "max_total_mb"}


def _only(section: str, data: dict, allowed: set[str]) -> None:
    extra = set(data) - allowed
    if extra:
        raise SnapshotError(f"selection: unknown key(s) in {section}: {sorted(extra)}")


def _strs(section: str, value: Any) -> tuple[str, ...]:
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise SnapshotError(f"selection: {section} must be a list of strings")
    return tuple(value)


def parse_selection(data: dict) -> Selection:
    """Strict parser for the TOML selection file (unknown keys are errors, so typos are caught)."""
    _only("the top level", data, _TOP_KEYS)
    leagues = []
    for i, lg in enumerate(data.get("league", [])):
        _only(f"[[league]] #{i + 1}", lg, _LEAGUE_KEYS)
        if not isinstance(lg.get("name"), str) or not lg["name"]:
            raise SnapshotError(f"selection: [[league]] #{i + 1} needs a name")
        top = lg.get("top_teams", 0)
        if not isinstance(top, int) or top < 0:
            raise SnapshotError(f"selection: [[league]] {lg['name']}: top_teams must be a whole number, 0 or more")
        leagues.append(LeagueSel(lg["name"], _strs("years", lg.get("years", [])), top))
    teams = data.get("teams", {})
    _only("[teams]", teams, _TEAMS_KEYS)
    maps = data.get("maps", {})
    _only("[maps]", maps, _MAPS_KEYS)
    limits = data.get("limits", {})
    _only("[limits]", limits, _LIMIT_KEYS)
    base = Selection()
    for key in ("max_teams", "max_games_per_team", "radar_windows", "max_refs_per_placement"):
        if key in limits and (not isinstance(limits[key], int) or limits[key] < 1):
            raise SnapshotError(f"selection: limits.{key} must be a whole number of 1 or more")
    if "max_total_mb" in limits and not isinstance(limits["max_total_mb"], (int, float)):
        raise SnapshotError("selection: limits.max_total_mb must be a number")
    return Selection(
        name=str(data.get("name", base.name)),
        leagues=tuple(leagues),
        always_include=_strs("teams.always_include", teams.get("always_include", list(base.always_include))),
        include_ids=_strs("teams.include_ids", teams.get("include_ids", [])),
        exclude_ids=_strs("teams.exclude_ids", teams.get("exclude_ids", [])),
        maps=_strs("maps.include", maps.get("include", [])),
        max_teams=int(limits.get("max_teams", base.max_teams)),
        max_games_per_team=int(limits.get("max_games_per_team", base.max_games_per_team)),
        radar_windows=int(limits.get("radar_windows", base.radar_windows)),
        max_refs_per_placement=int(limits.get("max_refs_per_placement", base.max_refs_per_placement)),
        max_total_mb=float(limits.get("max_total_mb", base.max_total_mb)),
    )


def load_selection(path: Path) -> Selection:
    try:
        with Path(path).open("rb") as fh:
            return parse_selection(tomllib.load(fh))
    except tomllib.TOMLDecodeError as exc:
        raise SnapshotError(f"selection: {path} is not valid TOML: {exc}") from exc


@dataclass
class Resolved:
    """A selection applied to the local cache."""
    teams: list[str]
    names: dict[str, str]
    leagues: list[dict]            # shaped like /api/leagues, selected teams only
    league_years: list[tuple[str, str]]
    maps: list[str]
    game_ids: set[str]
    warnings: list[str] = field(default_factory=list)


def _memberships(events: Any) -> set[tuple[str, str]]:
    out = set()
    for e in list(events) if events is not None else []:
        year = api.year_of(e)
        if year:
            out.add((api.league_of(e), year))
    return out


def resolve(sel: Selection) -> Resolved:
    """Pick teams, leagues, maps and games from the cache according to the selection."""
    _, rounds = api.tables()
    meta = api.team_meta()
    gbt = api.games_by_team()
    total = gbt.groupby("team_id")["game_id"].nunique()
    names = {str(t): str(n) for t, n in zip(meta["team_id"], meta["name"], strict=False)}
    events = {str(t): ev for t, ev in zip(meta["team_id"], meta["events"], strict=False)}
    warnings: list[str] = []

    present = [str(t) for t in total.index]
    priority: list[str] = []

    def add(tid: str) -> None:
        if tid in present and tid not in priority and tid not in sel.exclude_ids:
            priority.append(tid)

    for prefix in sel.always_include:
        for tid in sorted(present, key=lambda t: (-int(total[t]), names.get(t, t))):
            if names.get(tid, "").lower().startswith(prefix.lower()):
                add(tid)
    for tid in sel.include_ids:
        if tid not in present:
            warnings.append(f"include_ids: team {tid} has no games in the cache")
        add(tid)
    for lg in sel.leagues:
        cand = [t for t in present
                if any(name == lg.name and (not lg.years or y in lg.years) for name, y in _memberships(events.get(t)))]
        cand.sort(key=lambda t: (-int(total[t]), names.get(t, t)))
        if not cand:
            warnings.append(f"league {lg.name!r} {list(lg.years)}: no team with games in the cache")
        for tid in (cand[: lg.top_teams] if lg.top_teams else cand):
            add(tid)
    if not priority:
        raise SnapshotError("selection matches no team with games in the cache; run --list-candidates")
    if len(priority) > sel.max_teams:
        raise SnapshotError(
            f"selection picks {len(priority)} teams, above limits.max_teams={sel.max_teams}; "
            "lower top_teams or raise max_teams")
    teams = priority

    leagues_out, league_years = [], []
    for lg in sel.leagues:
        counts: dict[str, int] = {}
        for tid in teams:
            for name, y in _memberships(events.get(tid)):
                if name == lg.name and (not lg.years or y in lg.years):
                    counts[y] = counts.get(y, 0) + 1
        if counts:
            leagues_out.append({"league": lg.name, "years": sorted(counts, reverse=True), "teams": sum(counts.values())})
            league_years.extend((lg.name, y) for y in sorted(counts, reverse=True))
    leagues_out.sort(key=lambda d: -d["teams"])

    maps_seen = sorted(gbt[gbt["team_id"].isin(teams)]["map"].dropna().unique().tolist())
    maps = [m for m in maps_seen if not sel.maps or m in sel.maps]
    for m in sel.maps:
        if m not in maps_seen:
            warnings.append(f"maps.include: no selected team played {m}")
    if not maps:
        raise SnapshotError("selection leaves no maps")
    if (DEFAULT_LEAGUE, DEFAULT_YEAR) not in league_years:
        warnings.append(f"the web app opens on {DEFAULT_LEAGUE} {DEFAULT_YEAR}, which this selection does not offer; "
                        "judges would land on an empty team list")

    start = rounds.groupby("game_id")["start_ts"].min()
    game_ids: set[str] = set()
    for tid in teams:
        mine = rounds[((rounds["attacker"] == tid) | (rounds["defender"] == tid)) & rounds["map"].isin(maps)]
        gids = mine["game_id"].drop_duplicates()
        newest = gids.map(start).sort_values(ascending=False).head(sel.max_games_per_team).index
        game_ids.update(str(g) for g in gids.loc[newest])
    return Resolved(teams, {t: names.get(t, t) for t in teams}, leagues_out, league_years, maps, game_ids, warnings)


# ---------------------------------------------------------------------------------------------
# Building
# ---------------------------------------------------------------------------------------------

def reset_api_caches() -> None:
    """Drop every cached table and result in the API module (needed when PREREAD_CACHE changes)."""
    for name in ("tables", "team_meta", "games_by_team", "_aux_table", "_player_games_table", "shape_for",
                 "_scout_cached", "interpret_for", "series_events", "_radar_cached", "_patterns_prepared",
                 "_patterns_options", "_patterns_games", "_patterns_cached"):
        fn = getattr(api, name, None)
        if hasattr(fn, "cache_clear"):
            fn.cache_clear()


def encode(payload: Any) -> bytes:
    """Serialise exactly as the FastAPI app does (jsonable_encoder, compact, no NaN)."""
    return json.dumps(jsonable_encoder(payload), ensure_ascii=False, allow_nan=False,
                      separators=(",", ":")).encode("utf-8")


class _Writer:
    def __init__(self, log: Callable[[str], None]) -> None:
        self.entries: dict[str, bytes] = {}
        self.requests: list[dict] = []
        self.skipped: list[str] = []
        self.log = log

    def put(self, endpoint: str, params: dict[str, str | None], payload: Any) -> None:
        key = entry_key(endpoint, **params)
        data = encode(payload)
        if key in self.entries and self.entries[key] != data:
            raise SnapshotError(f"two different payloads for {key}")
        self.entries[key] = data
        self.requests.append({"path": request_path(endpoint, **params), "entry": key})

    def call(self, label: str, fn: Callable[[], Any]) -> Any:
        """Run an API function; a failure skips that entry and is reported, never hidden."""
        try:
            return fn()
        except HTTPException as exc:
            self.skipped.append(f"{label}: HTTP {exc.status_code} {exc.detail}")
        except ValueError as exc:  # NaN or another value FastAPI could not serialise either
            self.skipped.append(f"{label}: {exc}")
        return None


def judge_patterns(map_: str, side: str, team_ids: set[str], game_ids: set[str]) -> dict:
    """Count ability use only for selected teams in games with an exported scoreboard.

    One bucket per game and side holder, including holders with zero recorded casts.
    Filters can pool the counts without exporting round IDs, times, positions or cast streams.
    """
    prepared = api._patterns_prepared(map_, side)
    rounds = prepared.rounds
    scope = rounds[rounds["game_id"].astype(str).isin(game_ids) & rounds["holder"].isin(team_ids)]
    casts = prepared.casts
    used = casts[casts["game_id"].astype(str).isin(game_ids) & casts["holder"].isin(team_ids)]
    counts: dict[tuple[str, str], list] = {}
    for (gid, holder, agent, ability), hits in used.groupby(["game_id", "holder", "agent", "ability"]).size().items():
        counts.setdefault((str(gid), str(holder)), []).append([display_name(agent), display_name(ability), int(hits)])
    choices = {g["id"]: g for g in api._patterns_games(map_) if g["id"] in game_ids}
    buckets = []
    for (gid, holder), total in scope.groupby(["game_id", "holder"]).size().items():
        game = choices[str(gid)]
        buckets.append({"gameId": str(gid), "team": str(holder), "name": game["name"], "event": game["event"],
                        "rounds": int(total), "counts": counts.get((str(gid), str(holder)), [])})
    teams = [t for t in api._patterns_options(map_)[0] if t["id"] in set(scope["holder"])]
    bounded = patterns.Prepared(scope, used)
    return {"teams": teams, "buckets": buckets, "bounded": bounded}


REF_LISTS = ("rounds_refs", "roundRefs")


def _trim_lists(node: Any, game_ids: set[str], cap: int) -> None:
    """Keep only round links whose game has a scoreboard in the snapshot, at most `cap` per list."""
    if isinstance(node, dict):
        # Local check details on placements and nested sequences are outside the approved snapshot.
        for local_key in ("earlier", "comparisonDates", "unobservedRounds", "laterCheck", "benchmark"):
            node.pop(local_key, None)
        for key, value in node.items():
            if key in REF_LISTS and isinstance(value, list):
                node[key] = [r for r in value if str(r.get("game")) in game_ids][:cap]
            else:
                _trim_lists(value, game_ids, cap)
    elif isinstance(node, list):
        for item in node:
            _trim_lists(item, game_ids, cap)


def _trim_refs(payload: dict, game_ids: set[str], cap: int) -> dict:
    """Bound the rounds behind each placement (and behind its sequence) to games exported with a scoreboard.

    Every link that remains opens a game the snapshot can show. Counts stay complete, and
    `roundsRefsTotal` says how many rounds the placement really has.
    """
    out = copy.deepcopy(payload)
    for p in out["placements"]:
        total = len(p.get("rounds_refs") or [])
        _trim_lists(p, game_ids, cap)
        p["roundsRefsTotal"] = total
    return out


def build_snapshot(sel: Selection, out_dir: Path, *, emit_objects: bool = False, now: datetime | None = None,
                   log: Callable[[str], None] = print) -> dict:
    """Compute every entry for the selection and write index.json, the pack and requests.json."""
    reset_api_caches()
    res = resolve(sel)
    for w in res.warnings:
        log(f"warning: {w}")
    teams, maps, games = res.teams, res.maps, res.game_ids
    tset = set(teams)
    w = _Writer(log)
    log(f"selected {len(teams)} teams, {len(maps)} maps, {len(games)} games")

    w.put("leagues", {}, res.leagues)
    w.put("maps", {}, maps)
    w.put("mirror", {}, [m for m in api.mirror() if m["id"] in tset])

    combos: list[tuple[str | None, str | None]] = [(None, None)]
    combos += [(lg["league"], None) for lg in res.leagues]
    combos += [(lg, y) for lg, y in res.league_years]
    for map_ in [None, *maps]:
        for league, year in combos:
            rows = [t for t in api.teams(map=map_, league=league, year=year) if t["id"] in tset]
            w.put("teams", {"map": map_, "league": league, "year": year}, rows)
    log(f"teams: {sum(1 for k in w.entries if k.startswith('teams/'))} entries")

    for i, team in enumerate(teams, 1):
        for map_ in maps:
            for side in SIDES:
                found = w.call(f"scout {team} {map_} {side}",
                               lambda t=team, m=map_, s=side: api.scout_endpoint(team=t, map=m, side=s))
                if found is not None:
                    w.put("scout", {"team": team, "map": map_, "side": side},
                          _trim_refs(found, games, sel.max_refs_per_placement))
        log(f"scouting {i}/{len(teams)}: {res.names[team]}")

    for map_ in maps:
        for team in [None, *teams]:
            out = w.call(f"interpret {map_} {team}", lambda m=map_, t=team: api.interpret_endpoint(map=m, team=t))
            if out is not None:
                w.put("interpret", {"map": map_, "team": team}, out)

    k = sel.radar_windows
    for team in teams:
        w.put("windows", {"team": team, "map": None}, api.windows(team=team, map=None)[-k:])
        for map_ in maps:
            wins = api.windows(team=team, map=map_)[-k:]
            w.put("windows", {"team": team, "map": map_}, wins)
            if len(wins) < 2:
                continue
            for side in SIDES:
                for ref in wins:
                    for cur in wins:
                        out = w.call(f"radar {team} {map_} {side} {ref['id']} {cur['id']}",
                                     lambda t=team, m=map_, s=side, r=ref["id"], c=cur["id"]:
                                     api.radar_endpoint(team=t, map=m, ref=r, cur=c, side=s))
                        if out is not None:
                            w.put("radar", {"team": team, "map": map_, "side": side, "ref": ref["id"], "cur": cur["id"]}, out)
    log(f"windows and radar: {sum(1 for key in w.entries if key.startswith(('windows/', 'radar/')))} entries")

    for map_ in maps:
        for side in SIDES:
            subset = judge_patterns(map_, side, tset, games)
            for team in [None, *teams]:
                rows = patterns.build(subset["bounded"], team)
                out = {"teams": subset["teams"], "rows": [{**row, "refs": []} for row in rows]}
                if team is None:
                    out["buckets"] = subset["buckets"]
                w.put("patterns", {"map": map_, "side": side, "team": team}, out)
    log(f"patterns: {sum(1 for key in w.entries if key.startswith('patterns/'))} entries")

    casts, rounds = api.tables()
    rg = rounds[rounds["game_id"].astype(str).isin(games)]
    cg = casts[casts["game_id"].astype(str).isin(games)]
    for map_ in [None, *maps]:
        for team in [None, *teams]:
            w.put("games", {"map": map_, "team": team},
                  list_games(rg, cg, player_games=api._player_games_table(), team_meta=api.team_meta(),
                             series_events=api.series_events(), map_name=map_, team_id=team,
                             limit=GAMES_LIST_MAX))
    for gid in sorted(games):
        detail = w.call(f"game {gid}", lambda g=gid: api.game_detail_endpoint(g))
        if detail is not None:
            w.put("game", {"id": gid}, detail)
    log(f"games: {len(games)} summaries")

    generated = (now or datetime.now(UTC)).strftime("%Y-%m-%dT%H:%M:%SZ")
    w.put("snapshot", {}, {
        "version": SNAPSHOT_VERSION, "name": sel.name, "generatedAt": generated, "replays": False,
        "teams": [{"id": t, "name": res.names[t]} for t in teams], "leagues": res.leagues, "maps": maps,
        "games": len(games), "entries": len(w.entries) + 1,
        "limits": {"maxGamesPerTeam": sel.max_games_per_team, "radarWindows": sel.radar_windows,
                   "maxRefsPerPlacement": sel.max_refs_per_placement},
    })
    return _write(w, out_dir, sel, generated, emit_objects, log)


def _write(w: _Writer, out_dir: Path, sel: Selection, generated: str, emit_objects: bool,
           log: Callable[[str], None]) -> dict:
    out_dir = Path(out_dir)
    pack = bytearray()
    entries: dict[str, list[int]] = {}
    for key in sorted(w.entries):
        data = w.entries[key]
        entries[key] = [len(pack), len(data)]
        pack += data
    size_mb = len(pack) / 1_000_000
    if size_mb > sel.max_total_mb:
        raise SnapshotError(f"snapshot is {size_mb:.1f} MB, above limits.max_total_mb={sel.max_total_mb}; "
                            "lower max_games_per_team, top_teams or radar_windows")
    sha = hashlib.sha256(pack).hexdigest()
    pack_name = f"pack-{sha[:12]}.bin"
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("pack-*.bin"):
        old.unlink()
    (out_dir / pack_name).write_bytes(bytes(pack))
    index = {"version": SNAPSHOT_VERSION, "generatedAt": generated, "pack": pack_name, "packBytes": len(pack),
             "packSha256": sha, "entries": entries}
    (out_dir / "index.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")
    (out_dir / "requests.json").write_text(json.dumps(w.requests, indent=0), encoding="utf-8")
    if emit_objects:
        for key, data in w.entries.items():
            target = out_dir / "objects" / f"{key}.json"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    problems = verify_snapshot(out_dir, max_mb=sel.max_total_mb)
    if problems:
        raise SnapshotError("snapshot failed verification:\n  " + "\n  ".join(problems))
    by_kind: dict[str, int] = {}
    for key in entries:
        by_kind[key.split("/", 1)[0]] = by_kind.get(key.split("/", 1)[0], 0) + 1
    report = {"entries": len(entries), "packBytes": len(pack), "byKind": by_kind, "skipped": w.skipped,
              "pack": pack_name, "dir": str(out_dir)}
    log(f"wrote {len(entries)} entries, {size_mb:.2f} MB, {pack_name}")
    for line in w.skipped:
        log(f"skipped {line}")
    return report


# ---------------------------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------------------------

def _banned(node: Any, path: str = "") -> str | None:
    if isinstance(node, dict):
        for k, v in node.items():
            if k in BANNED_KEYS:
                return f"{path}/{k}"
            hit = _banned(v, f"{path}/{k}")
            if hit:
                return hit
    elif isinstance(node, list):
        for i, v in enumerate(node):
            hit = _banned(v, f"{path}[{i}]")
            if hit:
                return hit
    return None


def verify_snapshot(out_dir: Path, max_mb: float | None = None) -> list[str]:
    """Return a list of problems; empty means the export is consistent and aggregate-only."""
    out_dir = Path(out_dir)
    problems: list[str] = []
    try:
        index = json.loads((out_dir / "index.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return [f"index.json unreadable: {exc}"]
    if index.get("version") != SNAPSHOT_VERSION:
        problems.append(f"unsupported snapshot version {index.get('version')!r}")
    try:
        pack = (out_dir / index["pack"]).read_bytes()
    except (OSError, KeyError) as exc:
        return problems + [f"pack unreadable: {exc}"]
    if hashlib.sha256(pack).hexdigest() != index.get("packSha256"):
        problems.append("pack SHA-256 does not match index.json")
    if len(pack) != index.get("packBytes"):
        problems.append("pack size does not match index.json")
    if max_mb is not None and len(pack) / 1_000_000 > max_mb:
        problems.append(f"pack is {len(pack) / 1_000_000:.1f} MB, above the {max_mb} MB limit")
    entries = index.get("entries", {})
    for required in ("leagues", "maps", "snapshot"):
        if required not in entries:
            problems.append(f"missing required entry {required}")
    for key, (offset, length) in entries.items():
        if key.startswith(("replay", "frames")) or "/replay" in key:
            problems.append(f"{key}: replay entries are not allowed")
        if offset < 0 or length <= 0 or offset + length > len(pack):
            problems.append(f"{key}: range outside the pack")
            continue
        try:
            doc = json.loads(pack[offset:offset + length].decode("utf-8"))
        except ValueError as exc:
            problems.append(f"{key}: not valid JSON ({exc})")
            continue
        hit = _banned(doc)
        if hit:
            problems.append(f"{key}: contains banned field {hit}")
    return problems


def ensure_outside_repo(path: Path, repo_root: Path) -> None:
    """Refuse an output directory inside the git checkout: exports must never be committable."""
    p, r = Path(path).expanduser().resolve(), Path(repo_root).resolve()
    if p == r or r in p.parents:
        raise SnapshotError(f"{p} is inside the repository ({r}). Exports stay in PREREAD_CACHE, outside git.")


def candidates() -> dict:
    """What the cache offers, to help write the selection: leagues, top teams per league-year, maps."""
    _, rounds = api.tables()
    meta = api.team_meta()
    total = api.games_by_team().groupby("team_id")["game_id"].nunique()
    names = {str(t): str(n) for t, n in zip(meta["team_id"], meta["name"], strict=False)}
    by_ly: dict[tuple[str, str], list[tuple[int, str, str]]] = {}
    for tid, ev in zip(meta["team_id"], meta["events"], strict=False):
        if str(tid) in total.index.astype(str):
            for ly in _memberships(ev):
                by_ly.setdefault(ly, []).append((int(total[tid]), names.get(str(tid), str(tid)), str(tid)))
    rows = [{"league": lg, "year": y, "teams": len(v),
             "top": [{"id": t, "name": n, "games": g} for g, n, t in sorted(v, key=lambda r: (-r[0], r[1]))[:5]]}
            for (lg, y), v in sorted(by_ly.items())]
    return {"leagueYears": rows, "maps": sorted(rounds["map"].dropna().unique().tolist()),
            "cloud9": [{"id": t, "name": n, "games": int(total.get(t, 0))}
                       for t, n in sorted(names.items()) if n.lower().startswith("cloud9") and t in total.index]}


def read_entry(out_dir: Path, key: str) -> Any:
    """Decode one entry from an export directory (used by tests and audits)."""
    index = json.loads((Path(out_dir) / "index.json").read_text(encoding="utf-8"))
    offset, length = index["entries"][key]
    pack = (Path(out_dir) / index["pack"]).read_bytes()
    return json.loads(pack[offset:offset + length].decode("utf-8"))


__all__ = [
    "LeagueSel",
    "Resolved",
    "Selection",
    "SnapshotError",
    "build_snapshot",
    "candidates",
    "encode",
    "ensure_outside_repo",
    "entry_key",
    "esc",
    "load_selection",
    "parse_selection",
    "read_entry",
    "request_path",
    "reset_api_caches",
    "resolve",
    "verify_snapshot",
]
