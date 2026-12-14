// SYNTHETIC demo game stats and 2D round replay for Lotus. Not from GRID.
// Every number here is read from the round model in demoRounds.ts: the scores, outcomes, plants, kills and casts of a
// round replay are the same ones the scouting screens link to.
import {
  DEMO_C9_ID,
  DEMO_CASTS,
  DEMO_RIVALS_ID,
  DEMO_ROSTER,
  DEMO_ROUND_COUNT,
  DEMO_SITES,
  demoGameId,
  demoGameScore,
  demoPlayerStats,
  demoRoundOf,
  demoRoundsOfGame,
  demoSeriesId,
  demoTeamPlayers,
  type DemoRound,
} from "./demoRounds";
import type {
  GameDetail,
  GameSummary,
  PlayerGameStat,
  ReplayEvent,
  ReplayFrame,
  ReplayPlayerAbility,
  ReplayPlayerFrame,
  ReplayPlayerMeta,
  RoundReplay,
  RoundSummary,
} from "./replay";

export { DEMO_C9_ID, DEMO_RIVALS_ID, DEMO_ROUND_COUNT };

export const DEMO_SERIES_ID = demoSeriesId(1);
export const DEMO_GAME_ID = demoGameId(1);

/** Demo ids are never real GRID ids; judge builds refuse them. */
export const isDemoId = (id: string): boolean => id.startsWith("demo-");

/** Every synthetic game has the same 22 rounds, and its replay runs from the buy phase to the last event. */
export const DEMO_REPLAY_MIN_MS = -8000;
export const DEMO_REPLAY_MAX_MS = 38000;
/** The round the walkthrough and the "open the example" route use. */
export const DEMO_EXAMPLE_ROUND = 3;

/**
 * One synthetic story across every screen: Cloud9 Demo plays Rivals Demo on Lotus for three games.
 * Cloud9 attacks rounds 1 to 12 and Rivals attacks rounds 13 to 22 in every game. The scores are the round tallies.
 */
const demoGameStarts = ["2026-04-12T20:19:00Z", "2026-04-12T21:08:00Z", "2026-04-12T22:01:00Z"];

export const demoGames: GameSummary[] = demoGameStarts.map((startedAt, i) => {
  const n = i + 1;
  const score = demoGameScore(n);
  const c9 = score[DEMO_C9_ID];
  const opp = score[DEMO_RIVALS_ID];
  return {
    synthetic: true,
    seriesId: demoSeriesId(n),
    gameId: demoGameId(n),
    map: "lotus",
    event: "Demo Split 1 2026 (synthetic)",
    startedAt,
    rounds: DEMO_ROUND_COUNT,
    lowRate: false,
    teams: [
      { id: DEMO_C9_ID, name: "Cloud9 Demo (synthetic)", score: c9, won: c9 > opp },
      { id: DEMO_RIVALS_ID, name: "Rivals Demo (synthetic)", score: opp, won: opp > c9 },
    ],
  };
}).reverse();

const gameNumberOf = (gameId: string): number => Number(gameId.replace("demo-lotus-", ""));

function scoreboardFor(gameNo: number): PlayerGameStat[] {
  const stats = demoPlayerStats(gameNo);
  return DEMO_ROSTER.map((p) => ({
    playerId: p.id, name: p.name, teamId: p.teamId, agent: p.agent, agentName: p.agentName,
    ...stats[p.id], assists: p.assists, adr: p.adr, hsPct: p.hsPct,
  }));
}

function summaryOf(r: DemoRound): RoundSummary {
  return {
    roundNo: r.roundNo, attackerId: r.attackerId, defenderId: r.defenderId, winnerId: r.winnerId, winnerSide: r.winnerSide,
    outcome: r.outcome, planted: r.planted, defused: r.defused, kills: r.kills.length, casts: r.casts.length, durationMs: r.endMs,
  };
}

/** Why a (series, game, round) request cannot be served from the synthetic games, or null when it can. Never clamps or swaps. */
export function demoReplayProblem(seriesId: string, gameId: string, roundNo: number): string | null {
  const game = demoGames.find((g) => g.gameId === gameId);
  if (!game) {
    return isDemoId(gameId)
      ? `"${gameId}" is not one of the synthetic example games.`
      : `This build only has the synthetic example games, and "${gameId}" is not one of them.`;
  }
  if (game.seriesId !== seriesId) return `Series "${seriesId}" does not belong to game "${gameId}" in the synthetic examples.`;
  if (!Number.isInteger(roundNo) || roundNo < 1 || roundNo > game.rounds) {
    return `The synthetic example games have rounds 1 to ${game.rounds}, not ${Number.isFinite(roundNo) ? roundNo : "that value"}.`;
  }
  return null;
}

/** The scoreboard of one synthetic game, or null when the id is not a synthetic game. Never falls back to another game. */
export function demoGameDetailFor(gameId: string): GameDetail | null {
  const summary = demoGames.find((g) => g.gameId === gameId);
  if (!summary) return null;
  const n = gameNumberOf(gameId);
  return { synthetic: true, summary, players: scoreboardFor(n), rounds: demoRoundsOfGame(n).map(summaryOf) };
}

type Pos = [x: number, y: number, mx: number, my: number];

const FRAME_TIMES = [-8000, 0, 6000, 12000, 18000, 28000, 38000];

/** Where each slot stands at each frame time, in game space and on the map canvas. Slot k is the same player on both sides. */
const ATTACK_POS: Pos[][] = [
  [[3200, -100, 44, 68], [4100, -60, 45, 62], [4877, -48, 45, 57], [5650, 320, 48, 51], [6368, 668, 50, 46], [5750, 280, 48, 50], [5920, 440, 49, 49]],
  [[3100, 4200, 74, 70], [3900, 4700, 78, 63], [4401, 4918, 81, 60], [4900, 4800, 79, 56], [5900, 3200, 68, 49], [6250, 1950, 59, 47], [6400, 1250, 54, 46]],
  [[3400, 1200, 54, 66], [4250, 400, 48, 61], [5150, 220, 47, 54], [5950, 520, 49, 49], [6600, 980, 52, 44], [6600, 980, 52, 44], [6600, 980, 52, 44]],
  [[3100, -1900, 31, 70], [3864, -1577, 34, 64], [4700, -900, 39, 58], [5400, -250, 44, 53], [5850, 150, 47, 50], [5550, -180, 45, 52], [5780, 50, 46, 50]],
  [[2900, 2600, 62, 72], [4000, 2200, 60, 62], [4900, 1400, 55, 56], [5700, 1150, 53, 51], [6200, 1450, 56, 47], [6050, 1100, 53, 48], [6050, 1100, 53, 48]],
];
const DEFENSE_POS: Pos[][] = [
  [[7800, -1400, 36, 36], [7504, -1378, 36, 38], [7200, -1000, 39, 40], [7100, -350, 43, 41], [7200, 150, 47, 40], [6800, 450, 49, 43], [6800, 450, 49, 43]],
  [[7600, 4800, 78, 38], [7400, 4900, 79, 39], [7300, 4300, 75, 40], [7100, 3200, 68, 41], [7350, 2100, 60, 39], [6750, 1350, 55, 44], [6520, 820, 51, 45]],
  [[6900, 1100, 53, 43], [6600, 900, 52, 45], [6450, 750, 51, 46], [6400, 650, 50, 46], [6400, 650, 50, 46], [6400, 650, 50, 46], [6400, 650, 50, 46]],
  [[7100, -3400, 21, 41], [6800, -3900, 18, 44], [6900, -2900, 25, 43], [6900, -1700, 34, 43], [6800, -700, 41, 43], [6500, 380, 49, 45], [6420, 590, 50, 46]],
  [[6100, 2200, 61, 48], [6011, 2088, 61, 48], [6300, 1800, 58, 47], [6550, 1550, 56, 45], [6900, 1300, 54, 43], [6900, 1300, 54, 43], [6900, 1300, 54, 43]],
];

const ATTACK_WEAPONS = ["Vandal", "Phantom", "Vandal", "Phantom", "Vandal"];
const DEFENSE_WEAPONS = ["Vandal", "Phantom", "Operator", "Phantom", "Vandal"];

function templatePos(table: Pos[][], slot: number, tMs: number): Pos {
  const frames = table[slot];
  if (tMs <= FRAME_TIMES[0]) return frames[0];
  for (let i = 1; i < FRAME_TIMES.length; i++) {
    if (tMs <= FRAME_TIMES[i]) {
      const f = (tMs - FRAME_TIMES[i - 1]) / (FRAME_TIMES[i] - FRAME_TIMES[i - 1]);
      const a = frames[i - 1], b = frames[i];
      return [0, 1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * f)) as Pos;
    }
  }
  return frames[frames.length - 1];
}

/** What a player carries into the round. A setup the player did not cast this round stays loaded and uncast. */
const KIT: Record<string, { id: string; name: string; charges: number }[]> = {
  viper: [{ id: "toxic-screen", name: "Toxic Screen", charges: 1 }, { id: "snake-bite", name: "Snake Bite", charges: 1 }],
  fade: [{ id: "haunt", name: "Haunt", charges: 1 }, { id: "prowler", name: "Prowler", charges: 2 }],
  omen: [{ id: "dark-cover", name: "Dark Cover", charges: 2 }],
  sova: [{ id: "recon-bolt", name: "Recon Bolt", charges: 1 }],
  killjoy: [{ id: "alarmbot", name: "Alarmbot", charges: 1 }],
  cypher: [{ id: "trapwire", name: "Trapwire", charges: 1 }],
};
const DEFAULT_KIT = [{ id: "sig", name: "Signature", charges: 1 }, { id: "util", name: "Utility", charges: 2 }];

/**
 * Build a playable 10-player synthetic Lotus round replay aligned with real Lotus coordinates, from the round model.
 * Returns null for a game or round the synthetic set does not have: it never clamps the round or swaps the game.
 */
export function getDemoReplay(roundNo = DEMO_EXAMPLE_ROUND, gameId = DEMO_GAME_ID): RoundReplay | null {
  const game = demoGames.find((g) => g.gameId === gameId);
  if (!game || demoReplayProblem(game.seriesId, gameId, roundNo)) return null;
  const round = demoRoundOf(gameId, roundNo);
  if (!round) return null;

  const attackers = demoTeamPlayers(round.attackerId);
  const defenders = demoTeamPlayers(round.defenderId);
  const sideOf = new Map<string, { table: Pos[][]; slot: number; weapon: string }>();
  attackers.forEach((p) => sideOf.set(p.id, { table: ATTACK_POS, slot: p.slot, weapon: ATTACK_WEAPONS[p.slot] }));
  defenders.forEach((p) => sideOf.set(p.id, { table: DEFENSE_POS, slot: p.slot, weapon: DEFENSE_WEAPONS[p.slot] }));
  const diesAt = new Map(round.kills.map((k) => [k.victimId, k.tMs]));
  const site = round.site ? DEMO_SITES[round.site] : null;

  /** Where a player stands: the keyframe path, except the planter, who is on the site from the plant on. */
  const posAt = (id: string, tMs: number): Pos => {
    const s = sideOf.get(id)!;
    const t = Math.min(tMs, diesAt.get(id) ?? Infinity);
    if (site && round.plantMs !== null && id === round.planterId && t >= round.plantMs) return [site.x, site.y, site.mx, site.my];
    return templatePos(s.table, s.slot, t);
  };

  const players: ReplayPlayerMeta[] = DEMO_ROSTER.map((p) => ({
    id: p.id, name: p.name, teamId: p.teamId, side: p.teamId === round.attackerId ? "attack" : "defense", agent: p.agent, agentName: p.agentName,
  }));

  const framePlayer = (id: string, tMs: number): ReplayPlayerFrame => {
    const meta = DEMO_ROSTER.find((p) => p.id === id)!;
    const alive = (diesAt.get(id) ?? Infinity) > tMs;
    const [x, y, mx, my] = posAt(id, tMs);
    const abilities: ReplayPlayerAbility[] = (KIT[meta.agent] ?? DEFAULT_KIT).map((a) => {
      const used = round.casts.filter((c) => c.playerId === id && DEMO_CASTS[c.placementId].abilitySlug === a.id && c.tMs <= tMs).length;
      const charges = Math.max(0, a.charges - used);
      return { id: a.id, name: a.name, charges, ready: charges > 0 };
    });
    return {
      id, x, y, mx, my, alive, hp: alive ? 100 : 0, armor: alive ? 50 : 0, weapon: sideOf.get(id)!.weapon,
      hasSpike: id === attackers[0].id && alive && (round.plantMs === null || tMs < round.plantMs), ult: 4, abilities,
    };
  };

  const order = [...attackers, ...defenders].map((p) => p.id);
  const frames: ReplayFrame[] = FRAME_TIMES.map((tMs) => ({ tMs, players: order.map((id) => framePlayer(id, tMs)) }));

  const events: ReplayEvent[] = [];
  for (const c of round.casts) {
    const spec = DEMO_CASTS[c.placementId];
    events.push({
      type: "cast", tMs: c.tMs, playerId: c.playerId, teamId: c.teamId, agent: spec.agentSlug, ability: spec.abilitySlug,
      abilityName: spec.ability, x: spec.gx, y: spec.gy, mx: spec.x, my: spec.y, aim: spec.aim, inGrid: true,
    });
  }
  for (const k of round.kills) {
    const [kx, ky, kmx, kmy] = posAt(k.killerId, k.tMs);
    const [vx, vy, vmx, vmy] = posAt(k.victimId, k.tMs);
    events.push({ type: "damage", tMs: k.tMs - 300, attackerId: k.killerId, victimId: k.victimId, amount: 150, source: k.weapon });
    events.push({
      type: "kill", tMs: k.tMs, killerId: k.killerId, victimId: k.victimId, killerTeamId: k.killerTeamId, victimTeamId: k.victimTeamId,
      weapon: k.weapon, kx, ky, kmx, kmy, vx, vy, vmx, vmy,
    });
  }
  if (site && round.plantMs !== null && round.planterId) {
    events.push({ type: "plant", tMs: round.plantMs, playerId: round.planterId, teamId: round.attackerId, x: site.x, y: site.y, mx: site.mx, my: site.my });
  }
  if (site && round.defuse) {
    const base = { playerId: round.defuse.playerId, teamId: round.defenderId, x: site.x, y: site.y, mx: site.mx, my: site.my };
    events.push({ type: "defuse_start", tMs: round.defuse.startMs, ...base });
    events.push({ type: "defuse_complete", tMs: round.defuse.completeMs, ...base });
  }
  events.sort((a, b) => a.tMs - b.tMs);

  return {
    synthetic: true,
    seriesId: game.seriesId,
    gameId: game.gameId,
    map: "lotus",
    roundNo,
    lowRate: false,
    freezeStartMs: DEMO_REPLAY_MIN_MS,
    durationMs: DEMO_REPLAY_MAX_MS,
    attackerId: round.attackerId,
    defenderId: round.defenderId,
    winnerId: round.winnerId,
    scoreBefore: { attacker: round.scoreBefore[round.attackerId], defender: round.scoreBefore[round.defenderId] },
    players,
    frames,
    events,
  };
}
