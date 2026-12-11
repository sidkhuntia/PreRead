"""Stream one GRID series feed and its ability supplement into per-round 2D replay payloads.

Reads zstd-compressed feeds line-by-line (never loading raw files into memory) and builds
compact 10-player keyframe timelines plus discrete combat, utility, and spike events for a
single game_id. Output stays strictly inside PREREAD_CACHE, never in git.
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable
from typing import Any

import orjson
import zstandard

from preread.config import feed_path, supplement_path
from preread.ingest.series import _frame_source, parse_ts
from preread.service.names import display_name

ProjectFn = Callable[[float, float], tuple[float, float]]

_WEAPON_PRIORITY: dict[str, int] = {
    # Sniper / Heavy / Rifle
    "operator": 100, "outlaw": 95, "marshal": 90,
    "vandal": 88, "phantom": 88, "guardian": 82, "bulldog": 78,
    "odin": 80, "ares": 72,
    # SMG / Shotgun
    "spectre": 66, "stinger": 60, "judge": 64, "bucky": 58,
    # Sidearms
    "sheriff": 50, "ghost": 45, "frenzy": 42, "shorty": 38, "classic": 30,
    # Fallback
    "melee": 10,
}

_NON_WEAPONS = frozenset({"spike", "lightshield", "heavyshield", "regenshield", "shield"})

_SPIKE_EVENTS = {
    "player-completed-plantBomb": "plant",
    "player-completed-beginDefuseBomb": "defuse_start",
    "player-completed-stopDefuseBomb": "defuse_stop",
    "player-completed-defuseBomb": "defuse_complete",
    "player-completed-explodeBomb": "explode",
}


def _default_project(_x: float, _y: float) -> tuple[float, float]:
    return 50.0, 50.0


def _parse_inventory(inv: dict[str, Any] | None) -> tuple[str | None, bool]:
    """Return (primary_weapon_name, has_spike) from a GRID player inventory block."""
    if not inv:
        return None, False
    items = inv.get("items") or []
    has_spike = False
    best_weapon: str | None = None
    best_prio = -1
    for item in items:
        iid = str(item.get("id") or "").lower()
        name = str(item.get("name") or item.get("id") or "")
        if iid == "spike" or name.lower() == "spike":
            has_spike = True
            continue
        if iid in _NON_WEAPONS or iid.endswith("shield"):
            continue
        prio = _WEAPON_PRIORITY.get(iid, 55)
        if prio > best_prio:
            best_prio = prio
            best_weapon = name or display_name(iid)
    return best_weapon, has_spike


def _parse_abilities(abilities: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    if not abilities:
        return []
    out: list[dict[str, Any]] = []
    for ab in abilities:
        aid = str(ab.get("id") or ab.get("name") or "")
        if not aid:
            continue
        charges = ab.get("charges")
        out.append({
            "id": aid,
            "name": display_name(aid),
            "charges": int(charges) if charges is not None else (1 if ab.get("ready") else 0),
            "ready": bool(ab.get("ready")),
        })
    return out


def _player_pos(obj: dict[str, Any] | None) -> tuple[float | None, float | None]:
    if not obj:
        return None, None
    pos = obj.get("position")
    if not pos:
        g = obj.get("game")
        if isinstance(g, dict):
            pos = g.get("position")
    if not pos or pos.get("x") is None or pos.get("y") is None:
        return None, None
    return float(pos["x"]), float(pos["y"])


def _merge_player_fields(dst: dict[str, Any], src: dict[str, Any] | None) -> None:
    if not isinstance(src, dict):
        return
    pos = src.get("position")
    if isinstance(pos, dict) and pos.get("x") is not None and pos.get("y") is not None:
        dst["x"] = float(pos["x"])
        dst["y"] = float(pos["y"])
    if src.get("alive") is not None:
        dst["alive"] = bool(src["alive"])
    if src.get("currentHealth") is not None:
        dst["hp"] = int(src["currentHealth"])
    if src.get("currentArmor") is not None:
        dst["armor"] = int(src["currentArmor"])
    if src.get("ultimatePoints") is not None:
        dst["ult"] = int(src["ultimatePoints"])
    if src.get("inventory") is not None:
        weapon, has_spike = _parse_inventory(src.get("inventory"))
        if weapon is not None:
            dst["weapon"] = weapon
        dst["hasSpike"] = has_spike
    if src.get("abilities") is not None:
        dst["abilities"] = _parse_abilities(src.get("abilities"))


def _snapshot_players(pstates: dict[str, dict[str, Any]], project: ProjectFn) -> list[dict[str, Any]]:
    snap: list[dict[str, Any]] = []
    for pid in sorted(pstates):
        st = pstates[pid]
        x, y = st.get("x"), st.get("y")
        mx, my = project(x, y) if (x is not None and y is not None) else (50.0, 50.0)
        snap.append({
            "id": pid,
            "x": round(x, 1) if x is not None else None,
            "y": round(y, 1) if y is not None else None,
            "mx": round(mx, 2),
            "my": round(my, 2),
            "alive": bool(st.get("alive", True)),
            "hp": int(st.get("hp", 100 if st.get("alive", True) else 0)),
            "armor": int(st.get("armor", 0)),
            "weapon": st.get("weapon") or "Classic",
            "hasSpike": bool(st.get("hasSpike", False)),
            "ult": int(st.get("ult", 0)),
            "abilities": st.get("abilities") or [],
        })
    return snap


def _frame_signature(players_snap: list[dict[str, Any]]) -> tuple:
    return tuple(
        (
            p["id"],
            p["x"],
            p["y"],
            p["alive"],
            p["hp"],
            p["armor"],
            p["weapon"],
            p["hasSpike"],
            p["ult"],
            tuple((a["id"], a["charges"], a["ready"]) for a in p["abilities"]),
        )
        for p in players_snap
    )


def _load_supplement(series_id: str, game_id: str) -> tuple[dict[str, dict], dict[tuple[str, str], list[dict]], list[dict], bool]:
    """Stream ability supplement records for one game_id."""
    sp = supplement_path(series_id)
    if not sp.exists():
        return {}, {}, [], False
    by_eid: dict[str, dict] = {}
    by_pa: dict[tuple[str, str], list[dict]] = defaultdict(list)
    all_recs: list[dict] = []
    low_hits = 0
    with zstandard.open(sp, "rt", encoding="utf-8") as fh:
        for line in fh:
            if game_id not in line:
                continue
            rec = orjson.loads(line)
            if str(rec.get("game_id")) != game_id or not rec.get("ability"):
                continue
            src, _ = _frame_source(rec)
            ts = parse_ts(rec["occurred_at"])
            fb, fa = rec.get("frame_before"), rec.get("frame_after")
            is_low = bool(fb and fa and (fa["offset_ms"] - fb["offset_ms"] > 600))
            if is_low:
                low_hits += 1
            parsed = {
                "grid_event_id": rec.get("grid_event_id"),
                "player_id": str(rec["player_id"]),
                "ability": str(rec["ability"]),
                "ts": ts,
                "in_grid": bool(rec.get("in_grid", True)),
                "x": float(src["position"]["x"]) if src and src.get("position") else None,
                "y": float(src["position"]["y"]) if src and src.get("position") else None,
                "aim": (
                    [
                        round(float(src["view"]["x"]), 4),
                        round(float(src["view"]["y"]), 4),
                        round(float(src["view"]["z"]), 4),
                    ]
                    if src and src.get("view")
                    else None
                ),
                "matched": False,
            }
            all_recs.append(parsed)
            if parsed["grid_event_id"]:
                by_eid[str(parsed["grid_event_id"])] = parsed
            by_pa[(parsed["player_id"], parsed["ability"])].append(parsed)
    low_rate = bool(all_recs and (low_hits * 2 >= len(all_recs)))
    return by_eid, by_pa, all_recs, low_rate


def _match_supplement(
    event_id: str | None,
    player_id: str,
    ability: str,
    ts: int,
    by_eid: dict[str, dict],
    by_pa: dict[tuple[str, str], list[dict]],
) -> dict | None:
    if event_id and event_id in by_eid:
        rec = by_eid[event_id]
        rec["matched"] = True
        return rec
    cands = [r for r in by_pa.get((player_id, ability), []) if not r["matched"] and abs(r["ts"] - ts) <= 250]
    if not cands:
        return None
    best = min(cands, key=lambda r: abs(r["ts"] - ts))
    best["matched"] = True
    return best


def extract_game_replay(
    series_id: str,
    game_id: str,
    project: ProjectFn | None = None,
) -> dict[str, Any] | None:
    """Stream feed + ability supplement for one (series_id, game_id) into a compact replay bundle."""
    fp = feed_path(series_id)
    if not fp.exists():
        return None

    proj = project or _default_project
    series_id = str(series_id)
    game_id = str(game_id)

    by_eid, by_pa, supp_recs, low_rate = _load_supplement(series_id, game_id)

    rolled_back: set[str] = set()
    map_name = ""
    cur_game: str | None = None
    cur_round: int | None = None
    saw_feed_reset = False

    # round_no -> mutable round builder
    rounds_raw: dict[int, dict[str, Any]] = {}
    pstates: dict[str, dict[str, Any]] = {}
    pmeta: dict[str, dict[str, Any]] = {}

    def record_frame(rb: dict[str, Any], ts: int, force: bool = False) -> None:
        if not pstates:
            return
        snap = _snapshot_players(pstates, proj)
        sig = _frame_signature(snap)
        frames = rb["frames"]
        if frames and frames[-1]["_ts"] == ts:
            frames[-1] = {"_ts": ts, "players": snap, "_sig": sig}
            return
        if not force and frames and frames[-1]["_sig"] == sig:
            return
        frames.append({"_ts": ts, "players": snap, "_sig": sig})

    with zstandard.open(fp, "rt", encoding="utf-8") as fh:
        for line in fh:
            if cur_game != game_id and game_id not in line and "grid-started-feed" not in line and "invalidated" not in line and "!started-game" not in line:
                continue
            env = orjson.loads(line)
            ts = parse_ts(env["occurredAt"])
            for e in env.get("events") or []:
                t = e["type"]
                delta = e.get("seriesStateDelta") or {}
                dg = delta.get("games") or []
                ev_gid = str(dg[0]["id"]) if dg else cur_game

                if t == "grid-started-feed":
                    if rounds_raw:
                        saw_feed_reset = True
                    cur_game = None
                    cur_round = None
                    continue

                if t in ("series-!started-game", "grid-invalidated-game"):
                    inv_gid = str(dg[0]["id"]) if dg else str((e.get("actor") or {}).get("id") or cur_game or "")
                    if inv_gid:
                        rolled_back.add(inv_gid)
                        if inv_gid == game_id:
                            rounds_raw.clear()
                            cur_round = None
                    continue

                if t == "game-started-round":
                    st = e["actor"]["state"]
                    gid = str(e["actor"]["id"])
                    cur_game = gid
                    if gid != game_id:
                        continue
                    if gid in rolled_back:
                        continue
                    seg = (e["actor"].get("stateDelta") or {}).get("segments") or [{}]
                    rn = int(seg[0].get("sequenceNumber", len(rounds_raw) + 1))
                    if saw_feed_reset and rn == 1:
                        rounds_raw.clear()
                        saw_feed_reset = False
                    cur_round = rn
                    if (st.get("map") or {}).get("name"):
                        map_name = str(st["map"]["name"])

                    pstates = {}
                    pmeta = {}
                    attacker_id = ""
                    defender_id = ""
                    score_before = {"attacker": 0, "defender": 0}
                    for tm in st.get("teams") or []:
                        tid = str(tm["id"])
                        raw_side = str(tm.get("side") or "")
                        side = "attack" if raw_side == "attacker" else "defense"
                        if side == "attack":
                            attacker_id = tid
                            score_before["attacker"] = int(tm.get("score") or 0)
                        else:
                            defender_id = tid
                            score_before["defender"] = int(tm.get("score") or 0)
                        for p in tm.get("players") or []:
                            pid = str(p["id"])
                            agent = str((p.get("character") or {}).get("id") or "")
                            pmeta[pid] = {
                                "id": pid,
                                "name": str(p.get("name") or pid),
                                "teamId": tid,
                                "side": side,
                                "agent": agent,
                                "agentName": display_name(agent) if agent else "Unknown",
                            }
                            pstates[pid] = {
                                "x": None,
                                "y": None,
                                "alive": True,
                                "hp": 100,
                                "armor": 0,
                                "weapon": "Classic",
                                "hasSpike": False,
                                "ult": 0,
                                "abilities": [],
                            }
                            _merge_player_fields(pstates[pid], p)

                    rounds_raw[rn] = {
                        "roundNo": rn,
                        "start_ts": ts,
                        "freeze_start_ts": None,
                        "freeze_end_ts": None,
                        "end_ts": None,
                        "attackerId": attacker_id,
                        "defenderId": defender_id,
                        "winnerId": None,
                        "scoreBefore": score_before,
                        "players": [pmeta[pid] for pid in sorted(pmeta, key=lambda k: (pmeta[k]["side"], pmeta[k]["name"]))],
                        "frames": [],
                        "events": [],
                        "last_plant_pos": None,
                    }
                    record_frame(rounds_raw[rn], ts, force=True)
                    continue

                if ev_gid != game_id or game_id in rolled_back or cur_round is None or cur_round not in rounds_raw:
                    continue

                rb = rounds_raw[cur_round]

                # 1. Merge seriesState positions & fields for target game
                ss = e.get("seriesState") or {}
                for sg in ss.get("games") or []:
                    if str(sg.get("id")) != game_id:
                        continue
                    for tm in sg.get("teams") or []:
                        for pl in tm.get("players") or []:
                            pid = str(pl["id"])
                            if pid in pstates:
                                _merge_player_fields(pstates[pid], pl)

                # 2. Merge actor.state.game and target.state.game when actor/target are players
                for role in ("actor", "target"):
                    node = e.get(role) or {}
                    nid = str(node.get("id") or "")
                    if nid in pstates:
                        st_node = node.get("state") or {}
                        g_state = st_node.get("game")
                        if isinstance(g_state, dict):
                            _merge_player_fields(pstates[nid], g_state)

                # 3. Handle discrete round and combat events
                force_frame = False
                if t == "round-started-freezetime":
                    rb["freeze_start_ts"] = ts
                    force_frame = True
                elif t == "round-ended-freezetime":
                    rb["freeze_end_ts"] = ts
                    force_frame = True
                elif t == "team-won-round":
                    rb["winnerId"] = str((e.get("actor") or {}).get("id") or "")
                elif t == "game-ended-round":
                    rb["end_ts"] = ts
                    st = (e.get("actor") or {}).get("state")
                    if isinstance(st, dict):
                        for tm in st.get("teams") or []:
                            for pl in tm.get("players") or []:
                                pid = str(pl["id"])
                                if pid in pstates:
                                    _merge_player_fields(pstates[pid], pl)
                    force_frame = True
                elif t == "player-used-ability":
                    pid = str((e.get("actor") or {}).get("id") or "")
                    ability = str((e.get("target") or {}).get("id") or "")
                    if pid and ability:
                        pm = pmeta.get(pid, {})
                        supp = _match_supplement(e.get("id"), pid, ability, ts, by_eid, by_pa)
                        cx = supp["x"] if (supp and supp["x"] is not None) else pstates.get(pid, {}).get("x")
                        cy = supp["y"] if (supp and supp["y"] is not None) else pstates.get(pid, {}).get("y")
                        mx, my = proj(cx, cy) if (cx is not None and cy is not None) else (50.0, 50.0)
                        rb["events"].append({
                            "type": "cast",
                            "_ts": ts,
                            "playerId": pid,
                            "teamId": pm.get("teamId", ""),
                            "agent": pm.get("agent", ""),
                            "ability": ability,
                            "abilityName": display_name(ability),
                            "x": round(cx, 1) if cx is not None else None,
                            "y": round(cy, 1) if cy is not None else None,
                            "mx": round(mx, 2),
                            "my": round(my, 2),
                            "aim": supp["aim"] if supp else None,
                            "inGrid": True,
                        })
                        force_frame = True
                elif t in ("player-killed-player", "player-selfkilled-player"):
                    killer_id = str((e.get("actor") or {}).get("id") or "")
                    victim_id = str((e.get("target") or {}).get("id") or "")
                    if victim_id in pstates:
                        pstates[victim_id]["alive"] = False
                        pstates[victim_id]["hp"] = 0
                        pstates[victim_id]["armor"] = 0
                        pstates[victim_id]["hasSpike"] = False
                    kx, ky = _player_pos((e.get("actor") or {}).get("state"))
                    vx, vy = _player_pos((e.get("target") or {}).get("state"))
                    if kx is None and killer_id in pstates:
                        kx, ky = pstates[killer_id].get("x"), pstates[killer_id].get("y")
                    if vx is None and victim_id in pstates:
                        vx, vy = pstates[victim_id].get("x"), pstates[victim_id].get("y")
                    if vx is not None and victim_id in pstates:
                        pstates[victim_id]["x"] = vx
                        pstates[victim_id]["y"] = vy
                    kmx, kmy = proj(kx, ky) if (kx is not None and ky is not None) else (50.0, 50.0)
                    vmx, vmy = proj(vx, vy) if (vx is not None and vy is not None) else (50.0, 50.0)
                    w_kills = (((e.get("actor") or {}).get("stateDelta") or {}).get("game") or {}).get("weaponKills") or {}
                    weapon = next(iter(w_kills.keys()), None) if isinstance(w_kills, dict) else None
                    if not weapon and killer_id in pstates:
                        weapon = pstates[killer_id].get("weapon")
                    rb["events"].append({
                        "type": "kill",
                        "_ts": ts,
                        "killerId": killer_id,
                        "victimId": victim_id,
                        "killerTeamId": pmeta.get(killer_id, {}).get("teamId", ""),
                        "victimTeamId": pmeta.get(victim_id, {}).get("teamId", ""),
                        "weapon": display_name(weapon) if weapon else "",
                        "kx": round(kx, 1) if kx is not None else None,
                        "ky": round(ky, 1) if ky is not None else None,
                        "kmx": round(kmx, 2),
                        "kmy": round(kmy, 2),
                        "vx": round(vx, 1) if vx is not None else None,
                        "vy": round(vy, 1) if vy is not None else None,
                        "vmx": round(vmx, 2),
                        "vmy": round(vmy, 2),
                    })
                    force_frame = True
                elif t == "player-damaged-player":
                    att_id = str((e.get("actor") or {}).get("id") or "")
                    vic_id = str((e.get("target") or {}).get("id") or "")
                    srcs = (((e.get("actor") or {}).get("stateDelta") or {}).get("game") or {}).get("damageDealtSources") or []
                    src_name = srcs[0]["source"]["name"] if srcs else ""
                    amount = int(srcs[0].get("damageAmount", 0)) if srcs else 0
                    if amount > 0:
                        rb["events"].append({
                            "type": "damage",
                            "_ts": ts,
                            "attackerId": att_id,
                            "victimId": vic_id,
                            "amount": amount,
                            "source": display_name(src_name) if src_name else "",
                        })
                elif t in _SPIKE_EVENTS:
                    ev_type = _SPIKE_EVENTS[t]
                    pid = str((e.get("actor") or {}).get("id") or "")
                    px, py = _player_pos((e.get("actor") or {}).get("state"))
                    if px is None and pid in pstates:
                        px, py = pstates[pid].get("x"), pstates[pid].get("y")
                    if ev_type == "plant":
                        if pid in pstates:
                            pstates[pid]["hasSpike"] = False
                        if px is not None and py is not None:
                            rb["last_plant_pos"] = (px, py)
                    elif ev_type == "explode" and rb["last_plant_pos"] is not None:
                        px, py = rb["last_plant_pos"]
                    mx, my = proj(px, py) if (px is not None and py is not None) else (50.0, 50.0)
                    rb["events"].append({
                        "type": ev_type,
                        "_ts": ts,
                        "playerId": pid,
                        "teamId": pmeta.get(pid, {}).get("teamId", ""),
                        "x": round(px, 1) if px is not None else None,
                        "y": round(py, 1) if py is not None else None,
                        "mx": round(mx, 2),
                        "my": round(my, 2),
                    })
                    force_frame = True

                record_frame(rb, ts, force=force_frame)

    if game_id in rolled_back or not rounds_raw:
        return None

    # Attach any unmatched supplement casts (e.g. in_grid=False) to their owning round.
    ordered_rns = sorted(rounds_raw)
    for rec in supp_recs:
        if rec["matched"]:
            continue
        ts = rec["ts"]
        chosen_rn: int | None = None
        for i, rn in enumerate(ordered_rns):
            nxt_start = rounds_raw[ordered_rns[i + 1]]["start_ts"] if i + 1 < len(ordered_rns) else None
            if nxt_start is None or ts < nxt_start:
                chosen_rn = rn
                break
        if chosen_rn is None:
            continue
        rb = rounds_raw[chosen_rn]
        pid = rec["player_id"]
        p_lookup = {p["id"]: p for p in rb["players"]}
        pm = p_lookup.get(pid)
        if pm is None:
            continue
        cx, cy = rec["x"], rec["y"]
        mx, my = proj(cx, cy) if (cx is not None and cy is not None) else (50.0, 50.0)
        rb["events"].append({
            "type": "cast",
            "_ts": ts,
            "playerId": pid,
            "teamId": pm["teamId"],
            "agent": pm["agent"],
            "ability": rec["ability"],
            "abilityName": display_name(rec["ability"]),
            "x": round(cx, 1) if cx is not None else None,
            "y": round(cy, 1) if cy is not None else None,
            "mx": round(mx, 2),
            "my": round(my, 2),
            "aim": rec["aim"],
            "inGrid": bool(rec["in_grid"]),
        })

    # Normalize timestamps relative to freeze_end_ts (negative = buy phase, 0 = live round start).
    rounds_out: dict[str, dict[str, Any]] = {}
    for rn in ordered_rns:
        rb = rounds_raw[rn]
        base_ts = rb["freeze_end_ts"] or rb["start_ts"]
        freeze_ts = rb["freeze_start_ts"] or rb["start_ts"]
        last_frame_ts = rb["frames"][-1]["_ts"] if rb["frames"] else base_ts
        end_ts = rb["end_ts"] or last_frame_ts

        norm_frames = [
            {"tMs": int(f["_ts"] - base_ts), "players": f["players"]}
            for f in sorted(rb["frames"], key=lambda item: item["_ts"])
        ]
        norm_events = []
        for ev in sorted(rb["events"], key=lambda item: item["_ts"]):
            ev_copy = {k: v for k, v in ev.items() if k != "_ts"}
            ev_copy["tMs"] = int(ev["_ts"] - base_ts)
            norm_events.append(ev_copy)

        min_t = min((f["tMs"] for f in norm_frames), default=0)
        min_ev = min((ev["tMs"] for ev in norm_events), default=0)
        freeze_start_ms = min(0, int(freeze_ts - base_ts), min_t, min_ev)
        max_t = max((f["tMs"] for f in norm_frames), default=0)
        max_ev = max((ev["tMs"] for ev in norm_events), default=0)
        duration_ms = max(0, int(end_ts - base_ts), max_t, max_ev)

        rounds_out[str(rn)] = {
            "seriesId": series_id,
            "gameId": game_id,
            "map": map_name,
            "roundNo": rn,
            "lowRate": bool(low_rate),
            "freezeStartMs": freeze_start_ms,
            "durationMs": duration_ms,
            "attackerId": rb["attackerId"],
            "defenderId": rb["defenderId"],
            "winnerId": rb["winnerId"],
            "scoreBefore": rb["scoreBefore"],
            "players": rb["players"],
            "frames": norm_frames,
            "events": norm_events,
        }

    return {
        "seriesId": series_id,
        "gameId": game_id,
        "map": map_name,
        "lowRate": bool(low_rate),
        "rounds": rounds_out,
    }
