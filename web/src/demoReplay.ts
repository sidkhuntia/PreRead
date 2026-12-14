// SYNTHETIC demo game stats and 2D round replay for Lotus. Not from GRID.
import type {
  GameDetail,
  GameSummary,
  PlayerGameStat,
  ReplayEvent,
  ReplayFrame,
  ReplayPlayerFrame,
  ReplayPlayerMeta,
  RoundReplay,
  RoundSummary,
} from "./replay";

export const DEMO_SERIES_ID = "demo-series-1";
export const DEMO_GAME_ID = "demo-lotus-1";
export const DEMO_C9_ID = "demo";
export const DEMO_RIVALS_ID = "demo-opp";

/** Demo ids are never real GRID ids; judge builds refuse them. */
export const isDemoId = (id: string): boolean => id.startsWith("demo-");

/** Every synthetic game has the same 22 rounds, and its replay runs from the buy phase to the last event. */
export const DEMO_ROUND_COUNT = 22;
export const DEMO_REPLAY_MIN_MS = -8000;
export const DEMO_REPLAY_MAX_MS = 38000;
/** The round the walkthrough and the "open the example" route use. */
export const DEMO_EXAMPLE_ROUND = 3;

/**
 * One synthetic story across every screen: Cloud9 Demo plays Rivals Demo on Lotus for three games.
 * Cloud9 attacks rounds 1 to 12 and Rivals attacks rounds 13 to 22 in every game.
 */
const demoGameMeta: { n: number; startedAt: string; c9: number; opp: number }[] = [
  { n: 1, startedAt: "2026-04-12T20:19:00Z", c9: 13, opp: 9 },
  { n: 2, startedAt: "2026-04-12T21:08:00Z", c9: 11, opp: 13 },
  { n: 3, startedAt: "2026-04-12T22:01:00Z", c9: 13, opp: 7 },
];

export const demoGames: GameSummary[] = demoGameMeta.map((g) => ({
  synthetic: true,
  seriesId: `demo-series-${g.n}`,
  gameId: `demo-lotus-${g.n}`,
  map: "lotus",
  event: "Demo Split 1 2026 (synthetic)",
  startedAt: g.startedAt,
  rounds: 22,
  lowRate: false,
  teams: [
    { id: DEMO_C9_ID, name: "Cloud9 Demo (synthetic)", score: g.c9, won: g.c9 > g.opp },
    { id: DEMO_RIVALS_ID, name: "Rivals Demo (synthetic)", score: g.opp, won: g.opp > g.c9 },
  ],
})).reverse();

const demoScoreboardPlayers: PlayerGameStat[] = [
  { playerId: "dp1", name: "ViperDemo", teamId: "demo", agent: "viper", agentName: "Viper", kills: 21, deaths: 13, assists: 7, adr: 162.4, hsPct: 29.4, firstKills: 3, casts: 42 },
  { playerId: "dp2", name: "FadeDemo", teamId: "demo", agent: "fade", agentName: "Fade", kills: 18, deaths: 14, assists: 11, adr: 144.8, hsPct: 24.1, firstKills: 2, casts: 39 },
  { playerId: "dp3", name: "RazeDemo", teamId: "demo", agent: "raze", agentName: "Raze", kills: 20, deaths: 16, assists: 4, adr: 158.2, hsPct: 21.8, firstKills: 6, casts: 36 },
  { playerId: "dp4", name: "OmenDemo", teamId: "demo", agent: "omen", agentName: "Omen", kills: 14, deaths: 15, assists: 9, adr: 121.6, hsPct: 26.5, firstKills: 1, casts: 47 },
  { playerId: "dp5", name: "CypherDemo", teamId: "demo", agent: "cypher", agentName: "Cypher", kills: 13, deaths: 14, assists: 5, adr: 114.9, hsPct: 31.2, firstKills: 2, casts: 44 },
  { playerId: "dp6", name: "JettOpp", teamId: "demo-opp", agent: "jett", agentName: "Jett", kills: 19, deaths: 17, assists: 2, adr: 149.1, hsPct: 28.0, firstKills: 5, casts: 28 },
  { playerId: "dp7", name: "OmenOpp", teamId: "demo-opp", agent: "omen", agentName: "Omen", kills: 15, deaths: 17, assists: 8, adr: 126.3, hsPct: 25.4, firstKills: 1, casts: 43 },
  { playerId: "dp8", name: "SovaOpp", teamId: "demo-opp", agent: "sova", agentName: "Sova", kills: 14, deaths: 16, assists: 9, adr: 129.0, hsPct: 22.9, firstKills: 1, casts: 40 },
  { playerId: "dp9", name: "KilljoyOpp", teamId: "demo-opp", agent: "killjoy", agentName: "Killjoy", kills: 13, deaths: 18, assists: 4, adr: 118.5, hsPct: 27.1, firstKills: 1, casts: 37 },
  { playerId: "dp10", name: "ViperOpp", teamId: "demo-opp", agent: "viper", agentName: "Viper", kills: 11, deaths: 18, assists: 6, adr: 109.7, hsPct: 23.6, firstKills: 0, casts: 41 },
];

const demoRoundWinners: ("demo" | "demo-opp")[] = [
  "demo", "demo", "demo", "demo-opp", "demo", "demo-opp", "demo", "demo", "demo-opp", "demo-opp", "demo", "demo-opp",
  "demo", "demo-opp", "demo", "demo-opp", "demo-opp", "demo", "demo", "demo-opp", "demo", "demo",
];

const demoRoundsSummary: RoundSummary[] = demoRoundWinners.map((winner, idx) => {
  const roundNo = idx + 1;
  const firstHalf = roundNo <= 12;
  const attackerId = firstHalf ? "demo" : "demo-opp";
  const defenderId = firstHalf ? "demo-opp" : "demo";
  const winnerSide = winner === attackerId ? "attack" : "defense";
  const planted = roundNo % 2 === 1 || roundNo === 4 || roundNo === 14;
  const defused = planted && winnerSide === "defense" && roundNo % 4 === 0;
  const outcome: RoundSummary["outcome"] = defused
    ? "defuse"
    : planted && winnerSide === "attack" && roundNo % 3 === 0
      ? "detonation"
      : "elimination";
  return {
    roundNo,
    attackerId,
    defenderId,
    winnerId: winner,
    winnerSide,
    outcome,
    planted,
    defused,
    kills: 6 + (roundNo % 3),
    casts: 14 + (roundNo % 6),
    durationMs: 44_000 + (roundNo % 5) * 3_500,
  };
});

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
  return summary ? { synthetic: true, summary, players: demoScoreboardPlayers, rounds: demoRoundsSummary } : null;
}

function makeP(
  id: string,
  x: number,
  y: number,
  mx: number,
  my: number,
  opts: Partial<ReplayPlayerFrame> = {},
): ReplayPlayerFrame {
  return {
    id,
    x,
    y,
    mx,
    my,
    alive: true,
    hp: 100,
    armor: 50,
    weapon: "Vandal",
    hasSpike: false,
    ult: 4,
    abilities: [
      { id: "sig", name: "Signature", charges: 1, ready: true },
      { id: "util", name: "Utility", charges: 2, ready: true },
    ],
    ...opts,
  };
}

/**
 * Build a playable 10-player synthetic Lotus round replay aligned with real Lotus coordinates.
 * Returns null for a game or round the synthetic set does not have: it never clamps the round or swaps the game.
 */
export function getDemoReplay(roundNo = DEMO_EXAMPLE_ROUND, gameId = DEMO_GAME_ID): RoundReplay | null {
  const game = demoGames.find((g) => g.gameId === gameId);
  if (!game || demoReplayProblem(game.seriesId, gameId, roundNo)) return null;
  const safeRound = roundNo;
  const rSum = demoRoundsSummary[safeRound - 1];
  const demoAttacks = rSum.attackerId === "demo";

  let atkBefore = 0;
  let defBefore = 0;
  for (let i = 0; i < safeRound - 1; i++) {
    if (demoRoundWinners[i] === rSum.attackerId) atkBefore += 1;
    else defBefore += 1;
  }

  const players: ReplayPlayerMeta[] = demoScoreboardPlayers.map((p) => ({
    id: p.playerId,
    name: p.name,
    teamId: p.teamId,
    side: p.teamId === rSum.attackerId ? "attack" : "defense",
    agent: p.agent,
    agentName: p.agentName,
  }));

  // Map attackers to dp1..dp5 in first half, or swap roles in second half
  const atk = demoAttacks ? ["dp1", "dp2", "dp3", "dp4", "dp5"] : ["dp10", "dp8", "dp6", "dp7", "dp9"];
  const def = demoAttacks ? ["dp10", "dp8", "dp6", "dp7", "dp9"] : ["dp1", "dp2", "dp3", "dp4", "dp5"];

  const frames: ReplayFrame[] = [
    {
      tMs: -8000,
      players: [
        makeP(atk[0], 3200, -100, 44, 68, { weapon: "Vandal", hasSpike: true, abilities: [{ id: "toxic-screen", name: "Toxic Screen", charges: 1, ready: true }, { id: "snake-bite", name: "Snake Bite", charges: 1, ready: true }] }),
        makeP(atk[1], 3100, 4200, 74, 70, { weapon: "Phantom", abilities: [{ id: "haunt", name: "Haunt", charges: 1, ready: true }, { id: "prowler", name: "Prowler", charges: 2, ready: true }] }),
        makeP(atk[2], 3400, 1200, 54, 66, { weapon: "Vandal" }),
        makeP(atk[3], 3100, -1900, 31, 70, { weapon: "Phantom", abilities: [{ id: "dark-cover", name: "Dark Cover", charges: 2, ready: true }] }),
        makeP(atk[4], 2900, 2600, 62, 72, { weapon: "Vandal" }),
        makeP(def[0], 7800, -1400, 36, 36, { weapon: "Vandal" }),
        makeP(def[1], 7600, 4800, 78, 38, { weapon: "Phantom" }),
        makeP(def[2], 6900, 1100, 53, 43, { weapon: "Operator" }),
        makeP(def[3], 7100, -3400, 21, 41, { weapon: "Phantom" }),
        makeP(def[4], 6100, 2200, 61, 48, { weapon: "Vandal" }),
      ],
    },
    {
      tMs: 0,
      players: [
        makeP(atk[0], 4100, -60, 45, 62, { hasSpike: true }),
        makeP(atk[1], 3900, 4700, 78, 63, { weapon: "Phantom" }),
        makeP(atk[2], 4250, 400, 48, 61),
        makeP(atk[3], 3864, -1577, 34, 64, { weapon: "Phantom" }),
        makeP(atk[4], 4000, 2200, 60, 62),
        makeP(def[0], 7504, -1378, 36, 38),
        makeP(def[1], 7400, 4900, 79, 39, { weapon: "Phantom" }),
        makeP(def[2], 6600, 900, 52, 45, { weapon: "Operator" }),
        makeP(def[3], 6800, -3900, 18, 44, { weapon: "Phantom" }),
        makeP(def[4], 6011, 2088, 61, 48),
      ],
    },
    {
      tMs: 6000,
      players: [
        makeP(atk[0], 4877, -48, 45, 57, { hasSpike: true, abilities: [{ id: "toxic-screen", name: "Toxic Screen", charges: 0, ready: false }] }),
        makeP(atk[1], 4401, 4918, 81, 60, { weapon: "Phantom" }),
        makeP(atk[2], 5150, 220, 47, 54),
        makeP(atk[3], 4700, -900, 39, 58, { weapon: "Phantom" }),
        makeP(atk[4], 4900, 1400, 55, 56),
        makeP(def[0], 7200, -1000, 39, 40),
        makeP(def[1], 7300, 4300, 75, 40, { weapon: "Phantom" }),
        makeP(def[2], 6450, 750, 51, 46, { weapon: "Operator" }),
        makeP(def[3], 6900, -2900, 25, 43, { weapon: "Phantom" }),
        makeP(def[4], 6300, 1800, 58, 47),
      ],
    },
    {
      tMs: 12000,
      players: [
        makeP(atk[0], 5650, 320, 48, 51, { hasSpike: true }),
        makeP(atk[1], 4900, 4800, 79, 56, { weapon: "Phantom", abilities: [{ id: "haunt", name: "Haunt", charges: 0, ready: false }] }),
        makeP(atk[2], 5950, 520, 49, 49, { hp: 72, armor: 18 }),
        makeP(atk[3], 5400, -250, 44, 53, { weapon: "Phantom" }),
        makeP(atk[4], 5700, 1150, 53, 51),
        makeP(def[0], 7100, -350, 43, 41),
        makeP(def[1], 7100, 3200, 68, 41, { weapon: "Phantom" }),
        makeP(def[2], 6400, 650, 50, 46, { alive: false, hp: 0, armor: 0, weapon: "Operator" }),
        makeP(def[3], 6900, -1700, 34, 43, { weapon: "Phantom" }),
        makeP(def[4], 6550, 1550, 56, 45),
      ],
    },
    {
      tMs: 18000,
      players: [
        makeP(atk[0], 6368, 668, 50, 46, { hasSpike: false }),
        makeP(atk[1], 5900, 3200, 68, 49, { weapon: "Phantom" }),
        makeP(atk[2], 6600, 980, 52, 44, { alive: false, hp: 0, armor: 0 }),
        makeP(atk[3], 5850, 150, 47, 50, { weapon: "Phantom" }),
        makeP(atk[4], 6200, 1450, 56, 47),
        makeP(def[0], 7200, 150, 47, 40, { hp: 64, armor: 0 }),
        makeP(def[1], 7350, 2100, 60, 39, { weapon: "Phantom" }),
        makeP(def[2], 6400, 650, 50, 46, { alive: false, hp: 0, armor: 0, weapon: "Operator" }),
        makeP(def[3], 6800, -700, 41, 43, { weapon: "Phantom" }),
        makeP(def[4], 6900, 1300, 54, 43, { alive: false, hp: 0, armor: 0 }),
      ],
    },
    {
      tMs: 28000,
      players: [
        makeP(atk[0], 5750, 280, 48, 50, { hp: 82, armor: 20 }),
        makeP(atk[1], 6250, 1950, 59, 47, { weapon: "Phantom" }),
        makeP(atk[2], 6600, 980, 52, 44, { alive: false, hp: 0, armor: 0 }),
        makeP(atk[3], 5550, -180, 45, 52, { weapon: "Phantom" }),
        makeP(atk[4], 6050, 1100, 53, 48, { alive: false, hp: 0, armor: 0 }),
        makeP(def[0], 6800, 450, 49, 43, { alive: false, hp: 0, armor: 0 }),
        makeP(def[1], 6750, 1350, 55, 44, { weapon: "Phantom" }),
        makeP(def[2], 6400, 650, 50, 46, { alive: false, hp: 0, armor: 0, weapon: "Operator" }),
        makeP(def[3], 6500, 380, 49, 45, { weapon: "Phantom", hp: 55, armor: 0 }),
        makeP(def[4], 6900, 1300, 54, 43, { alive: false, hp: 0, armor: 0 }),
      ],
    },
    {
      tMs: 38000,
      players: [
        makeP(atk[0], 5920, 440, 49, 49, { hp: 82, armor: 20 }),
        makeP(atk[1], 6400, 1250, 54, 46, { weapon: "Phantom" }),
        makeP(atk[2], 6600, 980, 52, 44, { alive: false, hp: 0, armor: 0 }),
        makeP(atk[3], 5780, 50, 46, 50, { weapon: "Phantom" }),
        makeP(atk[4], 6050, 1100, 53, 48, { alive: false, hp: 0, armor: 0 }),
        makeP(def[0], 6800, 450, 49, 43, { alive: false, hp: 0, armor: 0 }),
        makeP(def[1], 6520, 820, 51, 45, { alive: rSum.defused, hp: rSum.defused ? 44 : 0, armor: 0, weapon: "Phantom" }),
        makeP(def[2], 6400, 650, 50, 46, { alive: false, hp: 0, armor: 0, weapon: "Operator" }),
        makeP(def[3], 6420, 590, 50, 46, { alive: false, hp: 0, armor: 0, weapon: "Phantom" }),
        makeP(def[4], 6900, 1300, 54, 43, { alive: false, hp: 0, armor: 0 }),
      ],
    },
  ];

  const events: ReplayEvent[] = [
    {
      type: "cast",
      tMs: -4000,
      playerId: def[4],
      teamId: rSum.defenderId,
      agent: demoAttacks ? "killjoy" : "cypher",
      ability: demoAttacks ? "alarmbot" : "trapwire",
      abilityName: demoAttacks ? "Alarmbot" : "Trapwire",
      x: 6011,
      y: 2088,
      mx: 61,
      my: 48,
      aim: [-0.4, 0.9, -0.1],
      inGrid: true,
    },
    {
      type: "cast",
      tMs: -3500,
      playerId: atk[3],
      teamId: rSum.attackerId,
      agent: demoAttacks ? "omen" : "omen",
      ability: "dark-cover",
      abilityName: "Dark Cover",
      x: 3864,
      y: -1577,
      mx: 34,
      my: 64,
      aim: [0.92, -0.25, 0.02],
      inGrid: true,
    },
    {
      type: "cast",
      tMs: 6000,
      playerId: atk[0],
      teamId: rSum.attackerId,
      agent: "viper",
      ability: "toxic-screen",
      abilityName: "Toxic Screen",
      x: 4877,
      y: -48,
      mx: 45,
      my: 57,
      aim: [0.85, -0.45, 0.04],
      inGrid: true,
    },
    {
      type: "cast",
      tMs: 11500,
      playerId: atk[1],
      teamId: rSum.attackerId,
      agent: demoAttacks ? "fade" : "sova",
      ability: demoAttacks ? "haunt" : "recon-bolt",
      abilityName: demoAttacks ? "Haunt" : "Recon Bolt",
      x: 4401,
      y: 4918,
      mx: 81,
      my: 60,
      aim: [0.76, 0.34, 0.55],
      inGrid: true,
    },
    {
      type: "damage",
      tMs: 11800,
      attackerId: atk[2],
      victimId: def[2],
      amount: 160,
      source: "Vandal",
    },
    {
      type: "kill",
      tMs: 12000,
      killerId: atk[2],
      victimId: def[2],
      killerTeamId: rSum.attackerId,
      victimTeamId: rSum.defenderId,
      weapon: "Vandal",
      kx: 5950,
      ky: 520,
      kmx: 49,
      kmy: 49,
      vx: 6400,
      vy: 650,
      vmx: 50,
      vmy: 46,
    },
    {
      type: "cast",
      tMs: 14500,
      playerId: def[0],
      teamId: rSum.defenderId,
      agent: "viper",
      ability: "snake-bite",
      abilityName: "Snake Bite",
      x: 7504,
      y: -1378,
      mx: 36,
      my: 38,
      aim: [-0.72, -0.35, 0.58],
      inGrid: true,
    },
    {
      type: "kill",
      tMs: 16500,
      killerId: def[4],
      victimId: atk[2],
      killerTeamId: rSum.defenderId,
      victimTeamId: rSum.attackerId,
      weapon: "Vandal",
      kx: 6900,
      ky: 1300,
      kmx: 54,
      kmy: 43,
      vx: 6600,
      vy: 980,
      vmx: 52,
      vmy: 44,
    },
    {
      type: "kill",
      tMs: 17400,
      killerId: atk[4],
      victimId: def[4],
      killerTeamId: rSum.attackerId,
      victimTeamId: rSum.defenderId,
      weapon: "Vandal",
      kx: 6200,
      ky: 1450,
      kmx: 56,
      kmy: 47,
      vx: 6900,
      vy: 1300,
      vmx: 54,
      vmy: 43,
    },
    {
      type: "plant",
      tMs: 18000,
      playerId: atk[0],
      teamId: rSum.attackerId,
      x: 6368,
      y: 668,
      mx: 50,
      my: 46,
    },
    {
      type: "kill",
      tMs: 26500,
      killerId: atk[0],
      victimId: def[0],
      killerTeamId: rSum.attackerId,
      victimTeamId: rSum.defenderId,
      weapon: "Vandal",
      kx: 5750,
      ky: 280,
      kmx: 48,
      kmy: 50,
      vx: 6800,
      vy: 450,
      vmx: 49,
      vmy: 43,
    },
    {
      type: "defuse_start",
      tMs: 31000,
      playerId: def[3],
      teamId: rSum.defenderId,
      x: 6368,
      y: 668,
      mx: 50,
      my: 46,
    },
    {
      type: "kill",
      tMs: 33500,
      killerId: atk[1],
      victimId: def[3],
      killerTeamId: rSum.attackerId,
      victimTeamId: rSum.defenderId,
      weapon: "Phantom",
      kx: 6400,
      ky: 1250,
      kmx: 54,
      kmy: 46,
      vx: 6420,
      vy: 590,
      vmx: 50,
      vmy: 46,
    },
    ...(rSum.defused
      ? [
          {
            type: "defuse_complete" as const,
            tMs: 37500,
            playerId: def[1],
            teamId: rSum.defenderId,
            x: 6368,
            y: 668,
            mx: 50,
            my: 46,
          },
        ]
      : [
          {
            type: "kill" as const,
            tMs: 36500,
            killerId: atk[0],
            victimId: def[1],
            killerTeamId: rSum.attackerId,
            victimTeamId: rSum.defenderId,
            weapon: "Vandal",
            kx: 5920,
            ky: 440,
            kmx: 49,
            kmy: 49,
            vx: 6520,
            vy: 820,
            vmx: 51,
            vmy: 45,
          },
        ]),
  ];

  return {
    synthetic: true,
    seriesId: game.seriesId,
    gameId: game.gameId,
    map: "lotus",
    roundNo: safeRound,
    lowRate: false,
    freezeStartMs: -8000,
    durationMs: 38000,
    attackerId: rSum.attackerId,
    defenderId: rSum.defenderId,
    winnerId: rSum.winnerId,
    scoreBefore: { attacker: atkBefore, defender: defBefore },
    players,
    frames,
    events,
  };
}
