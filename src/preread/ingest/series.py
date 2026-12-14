"""Turn one GRID series feed plus its ability supplement into flat round, cast, damage and kill rows.

Only the event types the analysis needs are parsed; the large full-state lines are skipped
unless they mark the start of a round. Rows carry series, game and round ids so any number can
be traced back to rounds. Output is derived data and must stay in the cache, never in git.
"""
from __future__ import annotations

import math
from collections import Counter, defaultdict
from datetime import UTC, datetime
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
    b'"type":"team-won-game"',
    b'"type":"series-ended-game"',
    b'"type":"series-!started-game"',
    b'"type":"grid-invalidated-game"',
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


def _iso_utc(ms: int | None) -> str | None:
    if ms is None:
        return None
    return datetime.fromtimestamp(ms / 1000, tz=UTC).isoformat().replace("+00:00", "Z")


def _merge_game_state(
    gid: str,
    st: dict[str, Any],
    games: dict[str, dict],
    game_teams: dict[str, dict[str, dict]],
    players: dict[str, dict[str, dict]],
) -> None:
    g = games.setdefault(gid, {})
    if (st.get("map") or {}).get("name"):
        g["map"] = st["map"]["name"]
    if (st.get("titleVersion") or {}).get("name"):
        g["patch"] = st["titleVersion"]["name"]
    if st.get("startedAt") and not g.get("started_at"):
        g["started_at"] = st["startedAt"]

    for tm in st.get("teams") or []:
        tid = str(tm["id"])
        tinfo = game_teams[gid].setdefault(tid, {"name": None, "score": None, "won": None})
        if tm.get("name"):
            tinfo["name"] = tm["name"]
        if tm.get("score") is not None:
            tinfo["score"] = int(tm["score"])
        if tm.get("won") is not None:
            tinfo["won"] = bool(tm["won"]) or bool(tinfo["won"])
        for p in tm.get("players") or []:
            pid = str(p["id"])
            pinfo = players[gid].setdefault(pid, {"team": tid, "agent": None, "name": None})
            pinfo["team"] = tid
            if p.get("name"):
                pinfo["name"] = p["name"]
            char_id = (p.get("character") or {}).get("id")
            if char_id:
                pinfo["agent"] = char_id
            for src_key, dst_key in (
                ("kills", "kills"),
                ("deaths", "deaths"),
                ("killAssistsGiven", "assists"),
                ("damageDealt", "damage_dealt"),
                ("headshots", "headshots"),
            ):
                if p.get(src_key) is not None:
                    pinfo[dst_key] = int(p[src_key])


def extract_feed(series_id: str) -> dict[str, Any]:
    games: dict[str, dict] = {}
    game_teams: dict[str, dict[str, dict]] = defaultdict(dict)
    game_winner: dict[str, str] = {}
    rounds: dict[tuple[str, int], dict] = {}
    cur_game: str | None = None
    cur_round: dict[str, int] = {}
    rolled_back: set[str] = set()
    kills, damages = [], []
    players: dict[str, dict[str, dict]] = defaultdict(dict)  # game -> player -> info
    ability_casts: Counter[tuple[str, str]] = Counter()
    first_kills: Counter[tuple[str, str]] = Counter()
    first_kill_round: set[tuple[str, int]] = set()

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
            if t in ("series-!started-game", "grid-invalidated-game"):
                inv_gid = dg[0]["id"] if dg else (e.get("actor") or {}).get("id") or cur_game
                if inv_gid:
                    rolled_back.add(str(inv_gid))
                continue
            if t == "team-won-game":
                wgid = dg[0]["id"] if dg else (e.get("target") or {}).get("id") or cur_game
                if wgid:
                    game_winner[str(wgid)] = str(e["actor"]["id"])
                continue
            if t == "series-ended-game":
                ss = e.get("seriesState") or {}
                for sg in ss.get("games") or []:
                    sgid = sg.get("id")
                    if sgid and sgid in games:
                        _merge_game_state(str(sgid), sg, games, game_teams, players)
                target_st = (e.get("target") or {}).get("state")
                if isinstance(target_st, dict) and target_st.get("teams"):
                    tgid = str(target_st.get("id") or gid or "")
                    if tgid:
                        _merge_game_state(tgid, target_st, games, game_teams, players)
                continue
            if t == "game-started-round":
                st = e["actor"]["state"]
                gid = str(e["actor"]["id"])
                cur_game = gid
                seg = e["actor"]["stateDelta"]["segments"][0]
                rn = seg["sequenceNumber"]
                cur_round[gid] = rn
                _merge_game_state(gid, st, games, game_teams, players)
                side = {str(tm["id"]): tm.get("side") for tm in st.get("teams", [])}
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
                st = (e.get("actor") or {}).get("state")
                if isinstance(st, dict) and st.get("teams"):
                    _merge_game_state(gid, st, games, game_teams, players)
            elif t == "team-won-round":
                r["winner"] = str(e["actor"]["id"])
            elif t == "player-used-ability":
                pid = (e.get("actor") or {}).get("id")
                if pid is not None:
                    ability_casts[(gid, str(pid))] += 1
            elif t == "player-completed-plantBomb":
                x, y = _pos(e["actor"]["state"])
                r["plant"] = {"ts": ts, "player": str(e["actor"]["id"]), "x": x, "y": y}
            elif t == "player-completed-defuseBomb":
                r["defuse_ts"] = ts
            elif t == "player-killed-player":
                killer_id = str(e["actor"]["id"])
                victim_id = str(e["target"]["id"])
                if (gid, rn) not in first_kill_round:
                    first_kill_round.add((gid, rn))
                    first_kills[(gid, killer_id)] += 1
                ax, ay = _pos(e["actor"].get("state"))
                vx, vy = _pos(e["target"].get("state"))
                kills.append({
                    "game_id": gid, "round_no": rn, "ts": ts, "killer": killer_id,
                    "victim": victim_id, "kx": ax, "ky": ay, "vx": vx, "vy": vy,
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
                    "game_id": gid, "round_no": rn, "ts": ts, "attacker": str(e["actor"]["id"]),
                    "victim": str(e["target"]["id"]), "source": src, "amount": amount,
                    "ax": ax, "ay": ay, "vx": vx, "vy": vy,
                    "attacker_team": (e["actor"].get("state") or {}).get("teamId"),
                    "victim_team": (e["target"].get("state") or {}).get("teamId"),
                })

    for gid in rolled_back:
        games.pop(gid, None)
        game_teams.pop(gid, None)
        game_winner.pop(gid, None)
        players.pop(gid, None)
    rounds = {k: v for k, v in rounds.items() if k[0] not in rolled_back}
    return {
        "games": games,
        "game_teams": game_teams,
        "game_winner": game_winner,
        "rounds": rounds,
        "players": players,
        "kills": kills,
        "damages": damages,
        "ability_casts": ability_casts,
        "first_kills": first_kills,
        "rolled_back": rolled_back,
    }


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
    return _extract_casts(series_id, feed)[0]


def _extract_casts(series_id: str, feed: dict[str, Any]) -> tuple[list[dict], set[str] | None]:
    """Cast rows and the games the supplement covers. Coverage is None when the series has no supplement.

    A game is covered when the supplement holds any ability record for it, whether or not that record
    produced a usable cast row. Only covered games can say that nobody cast an ability.
    """
    sp = supplement_path(series_id)
    if not sp.exists():
        return [], None
    covered: set[str] = set()
    by_game: dict[str, list[tuple[int, int, dict]]] = defaultdict(list)
    for (gid, rn), r in feed["rounds"].items():
        by_game[gid].append((rn, r["start_ts"], r))
    for lst in by_game.values():
        lst.sort(key=lambda x: x[0])
    rows: list[dict] = []
    for raw in _lines(sp):
        c = orjson.loads(raw)
        gid = c["game_id"]
        if c.get("ability") is not None:
            covered.add(str(gid))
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
        pinfo = feed["players"].get(gid, {}).get(str(c["player_id"]))
        if pinfo is None:
            continue
        team = pinfo["team"]
        fe = chosen["freeze_end_ts"] or chosen["start_ts"]
        rows.append({
            "series_id": series_id, "game_id": gid, "round_no": chosen["round_no"],
            "team_id": team, "player_id": str(c["player_id"]), "agent": pinfo["agent"],
            "ability": c["ability"], "slot": c.get("slot"), "in_grid": bool(c["in_grid"]),
            "side": chosen["side"].get(team), "ts": ts, "t_ms": ts - fe,
            "x": pos["x"], "y": pos["y"], "z": pos.get("z"),
            "vx_view": view["x"], "vy_view": view["y"], "vz_view": view["z"],
            "speed": math.hypot(vel.get("x", 0.0), vel.get("y", 0.0)),
            "quality": c["quality"], "src": how,
            "lowrate": bool(c.get("frame_before") and c.get("frame_after")
                            and c["frame_after"]["offset_ms"] - c["frame_before"]["offset_ms"] > 600),
        })
    return rows, covered


def _build_player_games(
    series_id: str,
    event: str | None,
    feed: dict[str, Any],
    casts: list[dict],
    kills: list[dict],
    damages: list[dict],
) -> list[dict]:
    rounds_by_game: dict[str, list[dict]] = defaultdict(list)
    for (gid, _), r in feed["rounds"].items():
        rounds_by_game[gid].append(r)

    fb_kills: Counter[tuple[str, str]] = Counter()
    fb_deaths: Counter[tuple[str, str]] = Counter()
    for k in kills:
        fb_kills[(k["game_id"], str(k["killer"]))] += 1
        fb_deaths[(k["game_id"], str(k["victim"]))] += 1

    fb_damage: Counter[tuple[str, str]] = Counter()
    for d in damages:
        if d.get("attacker_team") is None or d.get("attacker_team") != d.get("victim_team"):
            fb_damage[(d["game_id"], str(d["attacker"]))] += int(d.get("amount") or 0)

    supp_casts: Counter[tuple[str, str]] = Counter()
    for c in casts:
        supp_casts[(c["game_id"], str(c["player_id"]))] += 1

    rows: list[dict] = []
    for gid, g_rounds in rounds_by_game.items():
        g_meta = feed["games"].get(gid, {})
        g_players = feed["players"].get(gid, {})
        if not g_players:
            continue
        rounds_played = len(g_rounds)
        min_start = min((r["start_ts"] for r in g_rounds if r.get("start_ts") is not None), default=None)
        started_at = g_meta.get("started_at") or _iso_utc(min_start)

        round_wins: Counter[str] = Counter(str(r["winner"]) for r in g_rounds if r.get("winner"))
        team_ids = sorted(
            {str(p["team"]) for p in g_players.values() if p.get("team")}
            | set(feed["game_teams"].get(gid, {}).keys())
        )
        team_scores: dict[str, int] = {}
        team_names: dict[str, str] = {}
        for tid in team_ids:
            tinfo = feed["game_teams"].get(gid, {}).get(tid, {})
            score = tinfo.get("score")
            team_scores[tid] = int(score) if score is not None else int(round_wins.get(tid, 0))
            team_names[tid] = str(tinfo.get("name") or tid)

        explicit_winner = feed["game_winner"].get(gid)
        if explicit_winner is None:
            for tid in team_ids:
                if feed["game_teams"].get(gid, {}).get(tid, {}).get("won"):
                    explicit_winner = tid
                    break

        for pid, pinfo in sorted(g_players.items()):
            tid = str(pinfo.get("team") or "")
            opp_ids = [t for t in team_ids if t != tid]
            opp_score = team_scores[opp_ids[0]] if opp_ids else 0
            my_score = team_scores.get(tid, 0)
            won = (tid == explicit_winner) if explicit_winner is not None else (my_score > opp_score)
            cast_count = feed["ability_casts"].get((gid, pid), 0) or supp_casts.get((gid, pid), 0)
            rows.append({
                "series_id": str(series_id),
                "game_id": str(gid),
                "map": g_meta.get("map"),
                "event": event,
                "started_at": started_at,
                "team_id": tid,
                "team_name": team_names.get(tid, tid),
                "team_score": my_score,
                "opponent_score": opp_score,
                "won": bool(won),
                "player_id": pid,
                "player_name": str(pinfo.get("name") or pid),
                "agent": str(pinfo.get("agent") or ""),
                "kills": int(pinfo["kills"]) if pinfo.get("kills") is not None else int(fb_kills[(gid, pid)]),
                "deaths": int(pinfo["deaths"]) if pinfo.get("deaths") is not None else int(fb_deaths[(gid, pid)]),
                "assists": int(pinfo["assists"]) if pinfo.get("assists") is not None else 0,
                "damage_dealt": (
                    int(pinfo["damage_dealt"]) if pinfo.get("damage_dealt") is not None else int(fb_damage[(gid, pid)])
                ),
                "headshots": int(pinfo["headshots"]) if pinfo.get("headshots") is not None else 0,
                "first_kills": int(feed["first_kills"].get((gid, pid), 0)),
                "casts": int(cast_count),
                "rounds_played": int(rounds_played),
            })
    return rows


def extract_series(series_id: str, event: str | None = None) -> dict[str, list[dict]]:
    feed = extract_feed(series_id)
    casts, covered = _extract_casts(series_id, feed)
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
            # False: no supplement, or it does not cover this game. Such a round has unknown casts, not zero casts.
            "ability_data": covered is not None and gid in covered,
        })
    kills = [{"series_id": series_id, **k} for k in feed["kills"] if k["game_id"] not in feed["rolled_back"]]
    damages = [{"series_id": series_id, **k} for k in feed["damages"] if k["game_id"] not in feed["rolled_back"]]
    player_games = _build_player_games(series_id, event, feed, casts, kills, damages)
    return {"rounds": rounds, "casts": casts, "kills": kills, "damages": damages, "player_games": player_games}
