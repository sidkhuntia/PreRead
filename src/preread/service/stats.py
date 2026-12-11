"""Match list, scoreboard, and round-by-round summary queries over derived Parquet tables.

Prefers player_games.parquet when available (full K/D/A, ADR, HS%, first kills, team names),
and degrades gracefully to rounds, casts, kills, and damages when player_games.parquet has not
yet been regenerated.
"""
from __future__ import annotations

from collections import Counter
from datetime import UTC, datetime
from typing import Any

import pandas as pd

from preread.service.names import display_name


def _iso_utc(ms: Any) -> str:
    if ms is None or pd.isna(ms):
        return ""
    return datetime.fromtimestamp(float(ms) / 1000.0, tz=UTC).isoformat().replace("+00:00", "Z")


def _clean_str(val: Any) -> str | None:
    if val is None or pd.isna(val):
        return None
    s = str(val).strip()
    return s if s else None


def _low_rate_by_game(casts: pd.DataFrame) -> dict[str, bool]:
    if casts.empty or "lowrate" not in casts.columns:
        return {}
    shares = casts.groupby("game_id")["lowrate"].mean()
    return {str(gid): bool(share >= 0.5) for gid, share in shares.items()}


def _team_name_map(team_meta: pd.DataFrame | None) -> dict[str, str]:
    if team_meta is None or team_meta.empty:
        return {}
    return {
        str(tid): str(name)
        for tid, name in zip(team_meta["team_id"], team_meta["name"], strict=False)
        if _clean_str(name)
    }


def _series_event_map(series_events: pd.DataFrame | None) -> tuple[dict[str, str], dict[str, str]]:
    if series_events is None or series_events.empty:
        return {}, {}
    ev_map: dict[str, str] = {}
    st_map: dict[str, str] = {}
    for row in series_events.itertuples(index=False):
        sid = str(row.series_id)
        if _clean_str(getattr(row, "event", None)):
            ev_map[sid] = str(row.event)
        if _clean_str(getattr(row, "start", None)):
            st_map[sid] = str(row.start)
    return ev_map, st_map


def _summary_from_tables(
    gid: str,
    r_game: pd.DataFrame,
    pg_game: pd.DataFrame | None,
    low_rate: bool,
    team_names: dict[str, str],
    event_map: dict[str, str],
    start_map: dict[str, str],
    focus_team: str | None = None,
) -> dict[str, Any]:
    series_id = str(r_game["series_id"].iloc[0])
    map_name = _clean_str(r_game["map"].iloc[0]) or ""
    round_count = int(r_game["round_no"].nunique())

    event: str | None = None
    started_at: str = ""
    teams_out: list[dict[str, Any]] = []

    if pg_game is not None and not pg_game.empty:
        event = _clean_str(pg_game["event"].dropna().iloc[0]) if "event" in pg_game and pg_game["event"].notna().any() else None
        started_at = (
            _clean_str(pg_game["started_at"].dropna().iloc[0])
            if "started_at" in pg_game and pg_game["started_at"].notna().any()
            else ""
        ) or ""
        seen: dict[str, dict[str, Any]] = {}
        for row in pg_game.itertuples(index=False):
            tid = str(row.team_id)
            if tid not in seen:
                tname = _clean_str(getattr(row, "team_name", None)) or team_names.get(tid, tid)
                seen[tid] = {
                    "id": tid,
                    "name": tname,
                    "score": int(row.team_score) if pd.notna(row.team_score) else 0,
                    "won": bool(row.won) if pd.notna(row.won) else False,
                }
        teams_out = list(seen.values())
    else:
        tids: list[str] = []
        for col in ("attacker", "defender"):
            if col in r_game.columns:
                for val in r_game[col].dropna().unique():
                    s = str(val)
                    if s not in tids:
                        tids.append(s)
        wins = Counter(str(w) for w in r_game["winner"].dropna()) if "winner" in r_game.columns else Counter()
        scores = {tid: int(wins.get(tid, 0)) for tid in tids}
        max_score = max(scores.values(), default=0)
        for tid in tids:
            sc = scores[tid]
            opp_scores = [v for k, v in scores.items() if k != tid]
            won = sc > (opp_scores[0] if opp_scores else -1) and sc == max_score and sc > 0
            teams_out.append({
                "id": tid,
                "name": team_names.get(tid, tid),
                "score": sc,
                "won": bool(won),
            })

    if not event:
        event = event_map.get(series_id)
    if not started_at:
        if "start_ts" in r_game.columns and r_game["start_ts"].notna().any():
            started_at = _iso_utc(r_game["start_ts"].min())
        else:
            started_at = start_map.get(series_id, "")

    if focus_team:
        teams_out.sort(key=lambda t: (0 if t["id"] == focus_team else 1, -t["score"], t["name"]))
    else:
        teams_out.sort(key=lambda t: (-int(t["won"]), -t["score"], t["name"]))

    return {
        "seriesId": series_id,
        "gameId": str(gid),
        "map": map_name,
        "event": event or "",
        "startedAt": started_at,
        "rounds": round_count,
        "lowRate": bool(low_rate),
        "teams": teams_out,
    }


def list_games(
    rounds: pd.DataFrame,
    casts: pd.DataFrame,
    player_games: pd.DataFrame | None = None,
    team_meta: pd.DataFrame | None = None,
    series_events: pd.DataFrame | None = None,
    *,
    map_name: str | None = None,
    team_id: str | None = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """List games matching optional map and team filters, newest first."""
    if rounds.empty:
        return []
    r = rounds
    if map_name:
        r = r[r["map"] == map_name]
    if team_id:
        mask = (r["attacker"].astype(str) == team_id) | (r["defender"].astype(str) == team_id)
        game_ids = set(r.loc[mask, "game_id"].astype(str).unique())
        r = r[r["game_id"].astype(str).isin(game_ids)]
    if r.empty:
        return []

    low_map = _low_rate_by_game(casts)
    t_names = _team_name_map(team_meta)
    ev_map, st_map = _series_event_map(series_events)

    pg_by_game: dict[str, pd.DataFrame] = {}
    if player_games is not None and not player_games.empty:
        target_ids = set(r["game_id"].astype(str).unique())
        sub_pg = player_games[player_games["game_id"].astype(str).isin(target_ids)]
        for gid, grp in sub_pg.groupby("game_id"):
            pg_by_game[str(gid)] = grp

    out: list[dict[str, Any]] = []
    for gid, grp in r.groupby("game_id"):
        sgid = str(gid)
        out.append(
            _summary_from_tables(
                sgid,
                grp,
                pg_by_game.get(sgid),
                low_map.get(sgid, False),
                t_names,
                ev_map,
                st_map,
                focus_team=team_id,
            )
        )
    out.sort(key=lambda g: (g["startedAt"], g["seriesId"], g["gameId"]), reverse=True)
    return out[: max(1, limit)]


def _round_outcome(
    winner: str | None,
    attacker: str | None,
    defender: str | None,
    planted: bool,
    defused: bool,
    victim_team_kills: Counter[str],
) -> str:
    if defused:
        return "defuse"
    if planted and winner and winner == attacker:
        if defender and victim_team_kills.get(defender, 0) >= 5:
            return "elimination"
        return "detonation"
    if winner and winner == defender and attacker and victim_team_kills.get(attacker, 0) < 5:
        return "time"
    return "elimination"


def game_detail(
    game_id: str,
    rounds: pd.DataFrame,
    casts: pd.DataFrame,
    kills: pd.DataFrame | None = None,
    damages: pd.DataFrame | None = None,
    player_games: pd.DataFrame | None = None,
    team_meta: pd.DataFrame | None = None,
    series_events: pd.DataFrame | None = None,
) -> dict[str, Any] | None:
    """Return match summary, 10-player scoreboard, and round-by-round strip for one game."""
    r_game = rounds[rounds["game_id"].astype(str) == str(game_id)].copy()
    if r_game.empty:
        return None
    r_game = r_game.sort_values("round_no")

    c_game = casts[casts["game_id"].astype(str) == str(game_id)] if not casts.empty else pd.DataFrame()
    k_game = (
        kills[kills["game_id"].astype(str) == str(game_id)]
        if kills is not None and not kills.empty
        else pd.DataFrame()
    )
    d_game = (
        damages[damages["game_id"].astype(str) == str(game_id)]
        if damages is not None and not damages.empty
        else pd.DataFrame()
    )
    pg_game = (
        player_games[player_games["game_id"].astype(str) == str(game_id)]
        if player_games is not None and not player_games.empty
        else None
    )
    if pg_game is not None and pg_game.empty:
        pg_game = None

    low_rate = bool(c_game["lowrate"].mean() >= 0.5) if (not c_game.empty and "lowrate" in c_game.columns) else False
    t_names = _team_name_map(team_meta)
    ev_map, st_map = _series_event_map(series_events)
    summary = _summary_from_tables(str(game_id), r_game, pg_game, low_rate, t_names, ev_map, st_map)

    round_count = int(r_game["round_no"].nunique())
    team_order = {t["id"]: i for i, t in enumerate(summary["teams"])}

    # Count weapon/combat damage events per player for authentic VALORANT HS% (headshot hits / damage hits).
    dmg_hits: Counter[str] = Counter()
    if not d_game.empty and "attacker" in d_game.columns:
        valid_d = d_game
        if "attacker_team" in d_game.columns and "victim_team" in d_game.columns:
            valid_d = d_game[d_game["attacker_team"].isna() | (d_game["attacker_team"] != d_game["victim_team"])]
        for pid in valid_d["attacker"].dropna():
            dmg_hits[str(pid)] += 1

    players_out: list[dict[str, Any]] = []
    if pg_game is not None:
        for row in pg_game.itertuples(index=False):
            pid = str(row.player_id)
            tid = str(row.team_id)
            agent = _clean_str(getattr(row, "agent", None)) or ""
            kills_n = int(row.kills) if pd.notna(row.kills) else 0
            deaths_n = int(row.deaths) if pd.notna(row.deaths) else 0
            assists_n = int(row.assists) if pd.notna(row.assists) else 0
            dmg_total = int(row.damage_dealt) if pd.notna(row.damage_dealt) else 0
            hs_n = int(row.headshots) if pd.notna(row.headshots) else 0
            fk_n = int(row.first_kills) if pd.notna(row.first_kills) else 0
            casts_n = int(row.casts) if pd.notna(row.casts) else 0
            rp = int(row.rounds_played) if (hasattr(row, "rounds_played") and pd.notna(row.rounds_played) and int(row.rounds_played) > 0) else round_count
            adr = round(dmg_total / rp, 1) if rp > 0 else 0.0
            hits = dmg_hits.get(pid, 0)
            if hits >= hs_n and hits > 0:
                hs_pct: float | None = round(100.0 * hs_n / hits, 1)
            elif kills_n > 0 and hs_n > 0:
                hs_pct = round(min(100.0, 100.0 * hs_n / kills_n), 1)
            else:
                hs_pct = 0.0
            players_out.append({
                "playerId": pid,
                "name": _clean_str(getattr(row, "player_name", None)) or pid,
                "teamId": tid,
                "agent": agent,
                "agentName": display_name(agent) if agent else "Unknown",
                "kills": kills_n,
                "deaths": deaths_n,
                "assists": assists_n,
                "adr": adr,
                "hsPct": hs_pct,
                "firstKills": fk_n,
                "casts": casts_n,
            })
    else:
        # Fallback aggregation when player_games.parquet is absent.
        p_team: dict[str, str] = {}
        p_agent: dict[str, str] = {}
        p_kills: Counter[str] = Counter()
        p_deaths: Counter[str] = Counter()
        p_fk: Counter[str] = Counter()
        p_dmg: Counter[str] = Counter()
        p_casts: Counter[str] = Counter()

        if not c_game.empty:
            for row in c_game.itertuples(index=False):
                pid = str(row.player_id)
                p_casts[pid] += 1
                if _clean_str(getattr(row, "team_id", None)):
                    p_team[pid] = str(row.team_id)
                if _clean_str(getattr(row, "agent", None)):
                    p_agent[pid] = str(row.agent)

        if not k_game.empty:
            k_sorted = k_game.sort_values(["round_no", "ts"]) if "ts" in k_game.columns else k_game
            seen_fk: set[int] = set()
            for row in k_sorted.itertuples(index=False):
                killer = str(row.killer)
                victim = str(row.victim)
                rn = int(row.round_no)
                p_kills[killer] += 1
                p_deaths[victim] += 1
                if rn not in seen_fk:
                    seen_fk.add(rn)
                    p_fk[killer] += 1
                if _clean_str(getattr(row, "killer_team", None)):
                    p_team.setdefault(killer, str(row.killer_team))
                if _clean_str(getattr(row, "victim_team", None)):
                    p_team.setdefault(victim, str(row.victim_team))

        if not d_game.empty:
            for row in d_game.itertuples(index=False):
                att = str(row.attacker)
                att_t = _clean_str(getattr(row, "attacker_team", None))
                vic_t = _clean_str(getattr(row, "victim_team", None))
                if att_t:
                    p_team.setdefault(att, att_t)
                if att_t is None or att_t != vic_t:
                    p_dmg[att] += int(getattr(row, "amount", 0) or 0)

        all_pids = sorted(set(p_team) | set(p_kills) | set(p_deaths) | set(p_dmg) | set(p_casts))
        for pid in all_pids:
            agent = p_agent.get(pid, "")
            players_out.append({
                "playerId": pid,
                "name": pid,
                "teamId": p_team.get(pid, ""),
                "agent": agent,
                "agentName": display_name(agent) if agent else "Unknown",
                "kills": int(p_kills[pid]),
                "deaths": int(p_deaths[pid]),
                "assists": None,
                "adr": round(p_dmg[pid] / round_count, 1) if round_count > 0 else 0.0,
                "hsPct": None,
                "firstKills": int(p_fk[pid]),
                "casts": int(p_casts[pid]),
            })

    players_out.sort(key=lambda p: (team_order.get(p["teamId"], 99), -p["kills"], -p["adr"], p["name"]))

    kills_by_round: dict[int, int] = {}
    victim_team_by_round: dict[int, Counter[str]] = {}
    if not k_game.empty:
        for rn, grp in k_game.groupby("round_no"):
            rni = int(rn)
            kills_by_round[rni] = len(grp)
            if "victim_team" in grp.columns:
                victim_team_by_round[rni] = Counter(str(t) for t in grp["victim_team"].dropna())

    casts_by_round: dict[int, int] = {}
    if not c_game.empty:
        for rn, grp in c_game.groupby("round_no"):
            casts_by_round[int(rn)] = len(grp)

    rounds_out: list[dict[str, Any]] = []
    for row in r_game.itertuples(index=False):
        rn = int(row.round_no)
        attacker = _clean_str(getattr(row, "attacker", None))
        defender = _clean_str(getattr(row, "defender", None))
        winner = _clean_str(getattr(row, "winner", None))
        planted = hasattr(row, "plant_ts") and pd.notna(row.plant_ts)
        defused = hasattr(row, "defuse_ts") and pd.notna(row.defuse_ts)
        winner_side = (
            "attack" if (winner and winner == attacker)
            else "defense" if (winner and winner == defender)
            else None
        )
        end_ts = getattr(row, "end_ts", None)
        freeze_end = getattr(row, "freeze_end_ts", None)
        start_ts = getattr(row, "start_ts", None)
        if end_ts is not None and pd.notna(end_ts):
            base = freeze_end if (freeze_end is not None and pd.notna(freeze_end)) else start_ts
            duration_ms = max(0, int(float(end_ts) - float(base))) if (base is not None and pd.notna(base)) else 0
        else:
            duration_ms = 0

        rounds_out.append({
            "roundNo": rn,
            "attackerId": attacker or "",
            "defenderId": defender or "",
            "winnerId": winner,
            "winnerSide": winner_side,
            "outcome": _round_outcome(
                winner,
                attacker,
                defender,
                planted,
                defused,
                victim_team_by_round.get(rn, Counter()),
            ),
            "planted": bool(planted),
            "defused": bool(defused),
            "kills": int(kills_by_round.get(rn, 0)),
            "casts": int(casts_by_round.get(rn, 0)),
            "durationMs": duration_ms,
        })

    return {"summary": summary, "players": players_out, "rounds": rounds_out}
