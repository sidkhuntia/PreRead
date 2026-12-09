"""Turn one GRID series feed plus its ability supplement into flat round, cast, damage and kill rows.

Only the event types the analysis needs are parsed; the large full-state lines are skipped
unless they mark the start of a round. Rows carry series, game and round ids so any number can
be traced back to rounds. Output is derived data and must stay in the cache, never in git.
"""
from __future__ import annotations

import math
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

import orjson
import zstandard

from preread.config import feed_path, supplement_path

NEEDED = (
    b'"type":"player-used-ability"',
    b'"type":"player-damaged-player"',
    b'"type":"player-killed-player"',
    b'"type":"player-completed-plantBomb"',
    b'"type":"player-completed-defuseBomb"',
    b'"type":"game-started-round"',
    b'"type":"round-started-freezetime"',
    b'"type":"round-ended-freezetime"',
    b'"type":"game-ended-round"',
    b'"type":"team-won-round"',
    b'"type":"series-!started-game"',
)


def parse_ts(s: str) -> int:
    """UTC ISO string to epoch milliseconds."""
    return int(datetime.fromisoformat(s).timestamp() * 1000)


def _lines(path: Path):
    with zstandard.open(path, "rb") as fh:
        buf = b""
        while True:
            chunk = fh.read(1 << 22)
            if not chunk:
                break
            buf += chunk
            parts = buf.split(b"\n")
            buf = parts.pop()
            yield from parts
        if buf:
            yield buf


def _pos(state: dict | None) -> tuple[float | None, float | None]:
    if not state:
        return None, None
    p = (state.get("game") or {}).get("position")
    if not p:
        return None, None
    return p.get("x"), p.get("y")


def extract_feed(series_id: str) -> dict[str, Any]:
    games: dict[str, dict] = {}
    rounds: dict[tuple[str, int], dict] = {}
    cur_game: str | None = None
    cur_round: dict[str, int] = {}
    rolled_back: set[str] = set()
    kills, damages = [], []
    players: dict[str, dict[str, dict]] = defaultdict(dict)  # game -> player -> info

    for raw in _lines(feed_path(series_id)):
        if not any(k in raw for k in NEEDED):
            continue
        env = orjson.loads(raw)
        ts = parse_ts(env["occurredAt"])
        for e in env["events"]:
            t = e["type"]
            delta = e.get("seriesStateDelta") or {}
            dg = delta.get("games") or []
            gid = dg[0]["id"] if dg else cur_game
            if t == "series-!started-game":
                if gid:
                    rolled_back.add(gid)
                continue
            if t == "game-started-round":
                st = e["actor"]["state"]
                gid = e["actor"]["id"]
                cur_game = gid
                seg = e["actor"]["stateDelta"]["segments"][0]
                rn = seg["sequenceNumber"]
                cur_round[gid] = rn
                g = games.setdefault(gid, {})
                g["map"] = (st.get("map") or {}).get("name")
                g["patch"] = (st.get("titleVersion") or {}).get("name")
                side = {}
                for tm in st.get("teams", []):
                    side[tm["id"]] = tm.get("side")
                    for p in tm.get("players", []):
                        players[gid][p["id"]] = {
                            "team": tm["id"],
                            "agent": (p.get("character") or {}).get("id"),
                        }
                rounds[(gid, rn)] = {
                    "game_id": gid, "round_no": rn, "start_ts": ts, "freeze_start_ts": None,
                    "freeze_end_ts": None, "end_ts": None, "side": side, "winner": None,
                    "plant": None, "defuse_ts": None,
                }
                continue
            if gid is None or gid not in cur_round:
                continue
            rn = cur_round[gid]
            r = rounds.get((gid, rn))
            if r is None:
                continue
            if t == "round-started-freezetime":
                r["freeze_start_ts"] = ts
            elif t == "round-ended-freezetime":
                r["freeze_end_ts"] = ts
            elif t == "game-ended-round":
                r["end_ts"] = ts
            elif t == "team-won-round":
                r["winner"] = e["actor"]["id"]
            elif t == "player-completed-plantBomb":
                x, y = _pos(e["actor"]["state"])
                r["plant"] = {"ts": ts, "player": e["actor"]["id"], "x": x, "y": y}
            elif t == "player-completed-defuseBomb":
                r["defuse_ts"] = ts
            elif t == "player-killed-player":
                ax, ay = _pos(e["actor"].get("state"))
                vx, vy = _pos(e["target"].get("state"))
                kills.append({
                    "game_id": gid, "round_no": rn, "ts": ts, "killer": e["actor"]["id"],
                    "victim": e["target"]["id"], "kx": ax, "ky": ay, "vx": vx, "vy": vy,
                    "killer_team": (e["actor"].get("state") or {}).get("teamId"),
                    "victim_team": (e["target"].get("state") or {}).get("teamId"),
                })
            elif t == "player-damaged-player":
                src = None
                amount = 0
                srcs = ((e["actor"].get("stateDelta") or {}).get("game") or {}).get("damageDealtSources") or []
                if srcs:
                    src = srcs[0]["source"]["name"]
                    amount = srcs[0].get("damageAmount", 0)
                ax, ay = _pos(e["actor"].get("state"))
                vx, vy = _pos(e["target"].get("state"))
                damages.append({
                    "game_id": gid, "round_no": rn, "ts": ts, "attacker": e["actor"]["id"],
                    "victim": e["target"]["id"], "source": src, "amount": amount,
                    "ax": ax, "ay": ay, "vx": vx, "vy": vy,
                    "attacker_team": (e["actor"].get("state") or {}).get("teamId"),
                    "victim_team": (e["target"].get("state") or {}).get("teamId"),
                })

    for gid in rolled_back:
        games.pop(gid, None)
    rounds = {k: v for k, v in rounds.items() if k[0] not in rolled_back}
    return {"games": games, "rounds": rounds, "players": players, "kills": kills, "damages": damages,
            "rolled_back": rolled_back}


def _frame_source(c: dict) -> tuple[dict | None, str]:
    """Pick the best caster state for a cast: interpolated if the frames are close, else the nearest frame."""
    q = c.get("quality")
    fb, fa = c.get("frame_before"), c.get("frame_after")
    interval = None
    if fb and fa:
        interval = fa["offset_ms"] - fb["offset_ms"]
    limit = 1200 if (interval and interval > 600) else 500
    if q in ("ok", "missing_after", "missing_before") and c.get("interpolated"):
        near = min((abs(f["offset_ms"]) for f in (fb, fa) if f), default=None)
        if near is not None and near <= limit:
            return c["interpolated"], "interp"
        return None, "far"
    if q == "gap_exceeded":
        cands = [f for f in (fb, fa) if f and abs(f["offset_ms"]) <= limit]
        if cands:
            return min(cands, key=lambda f: abs(f["offset_ms"])), "frame"
    return None, "none"


def extract_casts(series_id: str, feed: dict[str, Any]) -> list[dict]:
    sp = supplement_path(series_id)
    if not sp.exists():
        return []
    by_game: dict[str, list[tuple[int, int, dict]]] = defaultdict(list)
    for (gid, rn), r in feed["rounds"].items():
        by_game[gid].append((rn, r["start_ts"], r))
    for lst in by_game.values():
        lst.sort(key=lambda x: x[0])
    rows: list[dict] = []
    for raw in _lines(sp):
        c = orjson.loads(raw)
        gid = c["game_id"]
        if gid not in by_game or c.get("ability") is None:
            continue
        ts = parse_ts(c["occurred_at"])
        # the round a cast belongs to: the last round whose end is not before it, else the next one
        chosen = None
        rl = by_game[gid]
        for i, (rn, st, r) in enumerate(rl):
            nxt_start = rl[i + 1][1] if i + 1 < len(rl) else None
            if nxt_start is None or ts < nxt_start:
                chosen = r
                break
        if chosen is None:
            continue
        # casts between rounds (buy phase) belong to the upcoming round: check against round start
        src, how = _frame_source(c)
        if src is None:
            continue
        pos, view, vel = src["position"], src["view"], src.get("velocity") or {}
        pinfo = feed["players"].get(gid, {}).get(c["player_id"])
        if pinfo is None:
            continue
        team = pinfo["team"]
        fe = chosen["freeze_end_ts"] or chosen["start_ts"]
        rows.append({
            "series_id": series_id, "game_id": gid, "round_no": chosen["round_no"],
            "team_id": team, "player_id": c["player_id"], "agent": pinfo["agent"],
            "ability": c["ability"], "slot": c.get("slot"), "in_grid": bool(c["in_grid"]),
            "side": chosen["side"].get(team), "ts": ts, "t_ms": ts - fe,
            "x": pos["x"], "y": pos["y"], "z": pos.get("z"),
            "vx_view": view["x"], "vy_view": view["y"], "vz_view": view["z"],
            "speed": math.hypot(vel.get("x", 0.0), vel.get("y", 0.0)),
            "quality": c["quality"], "src": how,
            "lowrate": bool(c.get("frame_before") and c.get("frame_after")
                            and c["frame_after"]["offset_ms"] - c["frame_before"]["offset_ms"] > 600),
        })
    return rows


def extract_series(series_id: str) -> dict[str, list[dict]]:
    feed = extract_feed(series_id)
    casts = extract_casts(series_id, feed)
    rounds = []
    for (gid, rn), r in feed["rounds"].items():
        p = r["plant"] or {}
        rounds.append({
            "series_id": series_id, "game_id": gid, "round_no": rn,
            "map": feed["games"].get(gid, {}).get("map"), "patch": feed["games"].get(gid, {}).get("patch"),
            "start_ts": r["start_ts"], "freeze_start_ts": r["freeze_start_ts"],
            "freeze_end_ts": r["freeze_end_ts"], "end_ts": r["end_ts"], "winner": r["winner"],
            "teams": ",".join(sorted(r["side"])),
            "attacker": next((t for t, s in r["side"].items() if s == "attacker"), None),
            "defender": next((t for t, s in r["side"].items() if s == "defender"), None),
            "plant_ts": p.get("ts"), "plant_x": p.get("x"), "plant_y": p.get("y"),
            "plant_player": p.get("player"), "defuse_ts": r["defuse_ts"],
        })
    kills = [{"series_id": series_id, **k} for k in feed["kills"] if k["game_id"] not in feed["rolled_back"]]
    damages = [{"series_id": series_id, **k} for k in feed["damages"] if k["game_id"] not in feed["rolled_back"]]
    return {"rounds": rounds, "casts": casts, "kills": kills, "damages": damages}
