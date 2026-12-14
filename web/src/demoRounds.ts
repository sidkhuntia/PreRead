// SYNTHETIC. Not from GRID. The one authoritative round model behind every synthetic example.
//
// Cloud9 Demo plays Rivals Demo on Lotus for three games of 22 rounds. Cloud9 attacks rounds 1 to 12 and defends 13 to 22
// in every game, so Rivals attacks rounds 13 to 22. Each round below is authored once (winner, plant site, casts).
// Everything else is derived from these rows: outcomes, kills, plant times, scores, scoreboard counts, the round links
// behind every placement and cast chain, and the replay events (see demoReplay.ts and data.ts).
//
// This module imports nothing at runtime, so data.ts and demoReplay.ts can both depend on it without a cycle.

export const DEMO_C9_ID = "demo";
export const DEMO_RIVALS_ID = "demo-opp";
export const DEMO_GAME_COUNT = 3;
export const DEMO_ROUND_COUNT = 22;
export const DEMO_HALF_ROUNDS = 12;
/** The last game is the one held back when a setup is checked on later games. */
export const DEMO_LATER_GAME = 3;

export const demoSeriesId = (gameNo: number): string => `demo-series-${gameNo}`;
export const demoGameId = (gameNo: number): string => `demo-lotus-${gameNo}`;

export type DemoSite = 1 | 2 | 3;
export type DemoSide = "Attack" | "Defense";

/** Lotus bomb sites in raw game space (x, y) and on the 0..100 map canvas (mx, my). Site 1 is C, 2 is B, 3 is A. */
export const DEMO_SITES: Record<DemoSite, { x: number; y: number; mx: number; my: number }> = {
  1: { x: 6677, y: -4266, mx: 15, my: 44 },
  2: { x: 6368, y: 668, mx: 50, my: 46 },
  3: { x: 7736, y: 5557, mx: 85, my: 36 },
};

export interface DemoPlayer {
  id: string;
  name: string;
  teamId: string;
  agent: string;
  agentName: string;
  /** Position in the team's five. The same slot is used on attack and on defense. */
  slot: number;
  /** Illustrative: the demo has no assist, damage or headshot events, so these are not derived from rounds. */
  assists: number;
  adr: number;
  hsPct: number;
}

/** Scoreboard order. */
export const DEMO_ROSTER: readonly DemoPlayer[] = [
  { id: "dp1", name: "ViperDemo", teamId: DEMO_C9_ID, agent: "viper", agentName: "Viper", slot: 0, assists: 7, adr: 162.4, hsPct: 29.4 },
  { id: "dp2", name: "FadeDemo", teamId: DEMO_C9_ID, agent: "fade", agentName: "Fade", slot: 1, assists: 11, adr: 144.8, hsPct: 24.1 },
  { id: "dp3", name: "RazeDemo", teamId: DEMO_C9_ID, agent: "raze", agentName: "Raze", slot: 2, assists: 4, adr: 158.2, hsPct: 21.8 },
  { id: "dp4", name: "OmenDemo", teamId: DEMO_C9_ID, agent: "omen", agentName: "Omen", slot: 3, assists: 9, adr: 121.6, hsPct: 26.5 },
  { id: "dp5", name: "CypherDemo", teamId: DEMO_C9_ID, agent: "cypher", agentName: "Cypher", slot: 4, assists: 5, adr: 114.9, hsPct: 31.2 },
  { id: "dp6", name: "JettOpp", teamId: DEMO_RIVALS_ID, agent: "jett", agentName: "Jett", slot: 2, assists: 2, adr: 149.1, hsPct: 28.0 },
  { id: "dp7", name: "OmenOpp", teamId: DEMO_RIVALS_ID, agent: "omen", agentName: "Omen", slot: 3, assists: 8, adr: 126.3, hsPct: 25.4 },
  { id: "dp8", name: "SovaOpp", teamId: DEMO_RIVALS_ID, agent: "sova", agentName: "Sova", slot: 1, assists: 9, adr: 129.0, hsPct: 22.9 },
  { id: "dp9", name: "KilljoyOpp", teamId: DEMO_RIVALS_ID, agent: "killjoy", agentName: "Killjoy", slot: 4, assists: 4, adr: 118.5, hsPct: 27.1 },
  { id: "dp10", name: "ViperOpp", teamId: DEMO_RIVALS_ID, agent: "viper", agentName: "Viper", slot: 0, assists: 6, adr: 109.7, hsPct: 23.6 },
];

/** The five players of a team in slot order. */
export function demoTeamPlayers(teamId: string): DemoPlayer[] {
  return DEMO_ROSTER.filter((p) => p.teamId === teamId).sort((a, b) => a.slot - b.slot);
}

/** One rehearsed setup: who throws it, on which side, where it lands and when in the round it is cast. */
export interface DemoCastSpec {
  /** The placement id the scouting screens use. */
  id: number;
  teamId: string;
  slot: number;
  label: string;
  agent: string;
  ability: string;
  agentSlug: string;
  abilitySlug: string;
  side: DemoSide;
  place: string;
  /** 0..100 on the map canvas. */
  x: number;
  y: number;
  /** Raw game space in cm. */
  gx: number;
  gy: number;
  aim: [number, number, number];
  buyPhase: boolean;
  landing: "damage-confirmed" | "estimated" | "aim only";
  /** Clock time of the cast, in ms from the end of the buy phase. Negative is the buy phase. */
  clockMs: number;
}

const spec = (s: DemoCastSpec): [number, DemoCastSpec] => [s.id, s];

export const DEMO_CASTS: Readonly<Record<number, DemoCastSpec>> = Object.fromEntries([
  spec({ id: 5, teamId: DEMO_RIVALS_ID, slot: 3, label: "Omen Dark Cover", agent: "Omen", ability: "Dark Cover", agentSlug: "omen", abilitySlug: "dark-cover", side: "Attack",
    place: "C mound", x: 34, y: 64, gx: 3864, gy: -1577, aim: [0.92, -0.25, 0.02], buyPhase: true, landing: "aim only", clockMs: -3500 }),
  spec({ id: 1, teamId: DEMO_RIVALS_ID, slot: 0, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen", side: "Attack",
    place: "B main wall", x: 45, y: 57, gx: 4877, gy: -48, aim: [0.85, -0.45, 0.04], buyPhase: false, landing: "aim only", clockMs: 6000 }),
  spec({ id: 4, teamId: DEMO_RIVALS_ID, slot: 1, label: "Sova Recon Bolt", agent: "Sova", ability: "Recon Bolt", agentSlug: "sova", abilitySlug: "recon-bolt", side: "Attack",
    place: "A rubble", x: 81, y: 60, gx: 4401, gy: 4918, aim: [0.76, 0.34, 0.55], buyPhase: false, landing: "aim only", clockMs: 11500 }),
  spec({ id: 2, teamId: DEMO_RIVALS_ID, slot: 4, label: "Killjoy Alarmbot", agent: "Killjoy", ability: "Alarmbot", agentSlug: "killjoy", abilitySlug: "alarmbot", side: "Defense",
    place: "A link", x: 61, y: 48, gx: 6011, gy: 2088, aim: [-0.4, 0.9, -0.1], buyPhase: true, landing: "aim only", clockMs: -4000 }),
  spec({ id: 3, teamId: DEMO_RIVALS_ID, slot: 0, label: "Viper Snake Bite", agent: "Viper", ability: "Snake Bite", agentSlug: "viper", abilitySlug: "snake-bite", side: "Defense",
    place: "C link", x: 36, y: 38, gx: 7504, gy: -1378, aim: [-0.72, -0.35, 0.58], buyPhase: false, landing: "damage-confirmed", clockMs: 14500 }),
  spec({ id: 11, teamId: DEMO_C9_ID, slot: 1, label: "Fade Haunt", agent: "Fade", ability: "Haunt", agentSlug: "fade", abilitySlug: "haunt", side: "Attack",
    place: "A rubble", x: 81, y: 60, gx: 4401, gy: 4918, aim: [0.76, 0.34, 0.55], buyPhase: false, landing: "aim only", clockMs: 11500 }),
  spec({ id: 12, teamId: DEMO_C9_ID, slot: 0, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen", side: "Attack",
    place: "B main wall", x: 45, y: 57, gx: 4877, gy: -48, aim: [0.85, -0.45, 0.04], buyPhase: false, landing: "aim only", clockMs: 6000 }),
  spec({ id: 13, teamId: DEMO_C9_ID, slot: 3, label: "Omen Dark Cover", agent: "Omen", ability: "Dark Cover", agentSlug: "omen", abilitySlug: "dark-cover", side: "Attack",
    place: "C mound", x: 34, y: 64, gx: 3864, gy: -1577, aim: [0.92, -0.25, 0.02], buyPhase: true, landing: "aim only", clockMs: -3500 }),
  spec({ id: 14, teamId: DEMO_C9_ID, slot: 4, label: "Cypher Trapwire", agent: "Cypher", ability: "Trapwire", agentSlug: "cypher", abilitySlug: "trapwire", side: "Defense",
    place: "A link", x: 61, y: 48, gx: 6011, gy: 2088, aim: [-0.4, 0.9, -0.1], buyPhase: true, landing: "aim only", clockMs: -4000 }),
  spec({ id: 15, teamId: DEMO_C9_ID, slot: 0, label: "Viper Snake Bite", agent: "Viper", ability: "Snake Bite", agentSlug: "viper", abilitySlug: "snake-bite", side: "Defense",
    place: "C link", x: 36, y: 38, gx: 7504, gy: -1378, aim: [-0.72, -0.35, 0.58], buyPhase: false, landing: "damage-confirmed", clockMs: 14500 }),
]);

export interface DemoCast {
  placementId: number;
  playerId: string;
  teamId: string;
  tMs: number;
}

export interface DemoKill {
  tMs: number;
  killerId: string;
  victimId: string;
  killerTeamId: string;
  victimTeamId: string;
  weapon: string;
}

export interface DemoRound {
  gameNo: number;
  gameId: string;
  seriesId: string;
  roundNo: number;
  attackerId: string;
  defenderId: string;
  winnerId: string;
  winnerSide: "attack" | "defense";
  outcome: "elimination" | "defuse";
  planted: boolean;
  defused: boolean;
  /** Where the spike was planted, or null when it was not. */
  site: DemoSite | null;
  plantMs: number | null;
  planterId: string | null;
  defuse: { playerId: string; startMs: number; completeMs: number } | null;
  /** In cast order. Every cast belongs to a placement in DEMO_CASTS and to a player on the side that cast it. */
  casts: DemoCast[];
  kills: DemoKill[];
  /** When the round ends: the last kill, or the defuse. */
  endMs: number;
  /** Rounds each team had won before this round. */
  scoreBefore: Record<string, number>;
}

type Winner = "c" | "r";
type Row = readonly [Winner, 0 | 1 | 2 | 3, readonly number[]];

/**
 * The authored rows, [winner, plant site (0 = not planted), placements cast]. "c" is Cloud9 Demo, "r" is Rivals Demo.
 * Rivals plants in every round it attacks. Cloud9's three chains of casts live in the Rivals rows 13 to 22.
 */
const ROWS: Readonly<Record<number, readonly Row[]>> = {
  1: [
    ["c", 2, [12]], ["c", 3, [2, 11]], ["c", 2, [12]], ["r", 0, [12, 13]], ["c", 1, [2, 11]], ["r", 0, []],
    ["c", 2, [12, 13]], ["c", 3, [2, 11]], ["r", 0, [12]], ["r", 1, [13]], ["c", 2, [11, 12]], ["r", 0, []],
    ["c", 2, [1, 4, 5]], ["r", 3, [14]], ["c", 2, [1, 4, 5]], ["r", 1, [14]], ["r", 2, []], ["c", 2, [1, 4, 5]],
    ["c", 3, [14]], ["r", 1, []], ["c", 1, []], ["c", 3, []],
  ],
  2: [
    ["c", 3, [2, 13]], ["c", 2, [12]], ["c", 1, [3, 11]], ["r", 0, [2, 12]], ["r", 0, [12]], ["r", 2, [11]],
    ["c", 3, [3]], ["r", 0, [12, 13]], ["r", 1, [11]], ["r", 0, [12]], ["c", 2, [13]], ["r", 0, [3, 11, 12]],
    ["c", 1, [14]], ["r", 2, [1, 4, 5]], ["c", 3, [14]], ["r", 1, []], ["r", 2, [1, 4, 5]], ["c", 1, [15]],
    ["r", 2, [15]], ["r", 3, [1, 4, 5]], ["c", 3, []], ["r", 1, []],
  ],
  3: [
    ["c", 2, [11, 12]], ["r", 0, [3, 12]], ["c", 3, [2, 13]], ["c", 2, []], ["r", 1, [2, 13]], ["c", 3, [2, 12]],
    ["c", 2, []], ["r", 0, [12]], ["c", 1, [2, 3, 12, 13]], ["r", 0, [2]], ["c", 3, [3, 12]], ["c", 2, [13]],
    ["r", 2, [1, 4, 5]], ["c", 2, [1, 4, 5, 14]], ["c", 3, [14]], ["r", 3, [1, 4, 5, 15]], ["c", 1, [14]], ["c", 2, [1, 5, 14, 15]],
    ["r", 2, [1, 5]], ["c", 1, [14]], ["r", 2, [1, 5, 14]], ["r", 3, [15]],
  ],
};

/** Slots of the dying side, in the order they die. The planter (attack slot 0) and the defuser (defense slot 1) die last. */
const ATTACK_DEATH_ORDER = [2, 4, 3, 1, 0];
const DEFENSE_DEATH_ORDER = [2, 3, 4, 0, 1];
const ATTACK_WEAPONS = ["Vandal", "Phantom", "Vandal", "Phantom", "Vandal"];
const DEFENSE_WEAPONS = ["Vandal", "Phantom", "Operator", "Phantom", "Vandal"];
/** Kills start after the last cast of the round (14.5 s) and are spaced evenly. */
const FIRST_KILL_MS = 15000;
const KILL_SPACING_MS = 1800;
const DEFUSE_START_MS = 30500;
const DEFUSE_DURATION_MS = 7000;

function buildRound(gameNo: number, roundNo: number, row: Row, scoreBefore: Record<string, number>): DemoRound {
  const [w, siteCode, castIds] = row;
  const attackerId = roundNo <= DEMO_HALF_ROUNDS ? DEMO_C9_ID : DEMO_RIVALS_ID;
  const defenderId = attackerId === DEMO_C9_ID ? DEMO_RIVALS_ID : DEMO_C9_ID;
  const winnerId = w === "c" ? DEMO_C9_ID : DEMO_RIVALS_ID;
  const winnerSide = winnerId === attackerId ? "attack" : "defense";
  const planted = siteCode !== 0;
  const site = planted ? (siteCode as DemoSite) : null;
  const defused = planted && winnerSide === "defense";
  const attackers = demoTeamPlayers(attackerId);
  const defenders = demoTeamPlayers(defenderId);

  const casts: DemoCast[] = castIds.map((id) => {
    const c = DEMO_CASTS[id];
    if (!c) throw new Error(`demo game ${gameNo} round ${roundNo}: unknown placement ${id}`);
    const side: DemoSide = c.teamId === attackerId ? "Attack" : "Defense";
    if (c.teamId !== attackerId && c.teamId !== defenderId) throw new Error(`placement ${id} belongs to neither team`);
    if (c.side !== side) throw new Error(`demo game ${gameNo} round ${roundNo}: placement ${id} is a ${c.side} setup but its team ${side === "Attack" ? "attacks" : "defends"} here`);
    const player = (side === "Attack" ? attackers : defenders)[c.slot];
    return { placementId: id, playerId: player.id, teamId: c.teamId, tMs: c.clockMs };
  }).sort((a, b) => a.tMs - b.tMs || a.placementId - b.placementId);

  // Deaths. The winner of an attack round wipes the defense; a defense win without a defuse wipes the attack, and a
  // defuse needs the whole attack dead (or too far away) and the defuser alive.
  const k = gameNo * 7 + roundNo * 3;
  const attackDeaths = winnerSide === "attack" ? k % 5 : 5;
  const defenseDeaths = winnerSide === "attack" ? 5 : defused ? k % 4 : k % 5;
  const order: ("atk" | "def")[] = [];
  let a = 0, d = 0;
  while (a < attackDeaths || d < defenseDeaths) {
    if (d < defenseDeaths && (a >= attackDeaths || d * attackDeaths <= a * defenseDeaths)) { order.push("def"); d += 1; } else { order.push("atk"); a += 1; }
  }
  const aliveA = new Set(attackers.map((p) => p.slot));
  const aliveD = new Set(defenders.map((p) => p.slot));
  let nextA = 0, nextD = 0;
  const kills: DemoKill[] = order.map((who, i) => {
    const tMs = FIRST_KILL_MS + KILL_SPACING_MS * i;
    const victimSlot = who === "atk" ? ATTACK_DEATH_ORDER[nextA++] : DEFENSE_DEATH_ORDER[nextD++];
    const killers = [...(who === "atk" ? aliveD : aliveA)].sort((x, y) => x - y);
    const killerSlot = killers[(k + i) % killers.length];
    (who === "atk" ? aliveA : aliveD).delete(victimSlot);
    const victim = (who === "atk" ? attackers : defenders)[victimSlot];
    const killer = (who === "atk" ? defenders : attackers)[killerSlot];
    return {
      tMs, killerId: killer.id, victimId: victim.id, killerTeamId: killer.teamId, victimTeamId: victim.teamId,
      weapon: (who === "atk" ? DEFENSE_WEAPONS : ATTACK_WEAPONS)[killerSlot],
    };
  });

  const plantMs = planted ? 16000 + 500 * ((gameNo + roundNo) % 5) : null;
  const defuse = defused ? { playerId: defenders[1].id, startMs: DEFUSE_START_MS, completeMs: DEFUSE_START_MS + DEFUSE_DURATION_MS } : null;
  const endMs = defuse ? defuse.completeMs : kills[kills.length - 1].tMs;

  return {
    gameNo, gameId: demoGameId(gameNo), seriesId: demoSeriesId(gameNo), roundNo, attackerId, defenderId, winnerId, winnerSide,
    outcome: defused ? "defuse" : "elimination", planted, defused, site, plantMs, planterId: planted ? attackers[0].id : null,
    defuse, casts, kills, endMs, scoreBefore: { ...scoreBefore },
  };
}

/** Every round of every game, in game then round order. */
export const demoRounds: readonly DemoRound[] = (() => {
  const out: DemoRound[] = [];
  for (let gameNo = 1; gameNo <= DEMO_GAME_COUNT; gameNo++) {
    const rows = ROWS[gameNo];
    if (rows.length !== DEMO_ROUND_COUNT) throw new Error(`demo game ${gameNo} has ${rows.length} rounds, not ${DEMO_ROUND_COUNT}`);
    const score: Record<string, number> = { [DEMO_C9_ID]: 0, [DEMO_RIVALS_ID]: 0 };
    rows.forEach((row, i) => {
      const round = buildRound(gameNo, i + 1, row, score);
      out.push(round);
      score[round.winnerId] += 1;
    });
  }
  return out;
})();

export function demoRoundsOfGame(gameNo: number): DemoRound[] {
  return demoRounds.filter((r) => r.gameNo === gameNo);
}

export function demoRoundOf(gameId: string, roundNo: number): DemoRound | null {
  return demoRounds.find((r) => r.gameId === gameId && r.roundNo === roundNo) ?? null;
}

/** Final round score of one game, by team id. */
export function demoGameScore(gameNo: number): Record<string, number> {
  const score: Record<string, number> = { [DEMO_C9_ID]: 0, [DEMO_RIVALS_ID]: 0 };
  for (const r of demoRoundsOfGame(gameNo)) score[r.winnerId] += 1;
  return score;
}

/** The rounds where a placement was cast, with the cast itself. */
export function castRounds(placementId: number): { round: DemoRound; cast: DemoCast }[] {
  const out: { round: DemoRound; cast: DemoCast }[] = [];
  for (const round of demoRounds) {
    for (const cast of round.casts) if (cast.placementId === placementId) out.push({ round, cast });
  }
  return out;
}

/** How many rounds a team played on one side, over every game or over the listed games. */
export function sideRoundCount(teamId: string, side: DemoSide, games?: readonly number[]): number {
  return demoRounds.filter((r) => (games ? games.includes(r.gameNo) : true) && (side === "Attack" ? r.attackerId : r.defenderId) === teamId).length;
}

/**
 * Planted rounds in which every member of a chain was cast, in that order, before the spike was planted. A cast after the
 * plant, a different order, or a missing member means the round does not have the chain.
 */
export function chainRounds(memberIds: readonly number[], rounds: readonly DemoRound[] = demoRounds): DemoRound[] {
  return rounds.filter((round) => {
    if (!round.planted || round.plantMs === null) return false;
    let last = -Infinity;
    for (const id of memberIds) {
      const cast = round.casts.find((c) => c.placementId === id);
      if (!cast || cast.tMs <= last || cast.tMs >= round.plantMs) return false;
      last = cast.tMs;
    }
    return true;
  });
}

export interface DemoPlayerStat {
  kills: number;
  deaths: number;
  firstKills: number;
  casts: number;
}

/** Counts from the round model for each player of one game. Assists, damage and headshots are not modelled. */
export function demoPlayerStats(gameNo: number): Record<string, DemoPlayerStat> {
  const out: Record<string, DemoPlayerStat> = Object.fromEntries(DEMO_ROSTER.map((p) => [p.id, { kills: 0, deaths: 0, firstKills: 0, casts: 0 }]));
  for (const r of demoRoundsOfGame(gameNo)) {
    r.kills.forEach((kill, i) => {
      out[kill.killerId].kills += 1;
      out[kill.victimId].deaths += 1;
      if (i === 0) out[kill.killerId].firstKills += 1;
    });
    for (const cast of r.casts) out[cast.playerId].casts += 1;
  }
  return out;
}
