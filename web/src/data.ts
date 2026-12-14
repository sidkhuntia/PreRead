// SYNTHETIC demo data. Not from GRID. The real app reads aggregates from the local API.
// One story across every screen: Cloud9 Demo vs Rivals Demo on Lotus, three games (see demoReplay.ts).
// Cloud9 attacks rounds 1-12 and defends 13-22; Rivals attacks 13-22 and defends 1-12.
import type { Interpret, League, MirrorTeam, Radar, Team, WindowOpt } from "./api";
import { DEMO_C9_ID, DEMO_RIVALS_ID } from "./demoReplay";
import { clockLabel } from "./format";
export type Reliability = "reliable" | "early signal" | "not enough";

export interface RoundRef {
  game: string;
  gameLabel?: string;
  seriesId?: string;
  gameId?: string;
  round: number;
  clock: string;
  clockMs?: number;
}

export interface Placement {
  id: number;
  label: string;
  agent: string;
  ability: string;
  agentSlug?: string;
  abilitySlug?: string;
  side: "Attack" | "Defense";
  x: number; // 0..100 on the map canvas
  y: number;
  gx?: number | null; // raw game-space x in cm (projected onto the official minimap)
  gy?: number | null; // raw game-space y in cm
  aim?: [number, number, number] | null;
  casts: number;
  games: number;
  rounds: number;
  buyPhase: boolean;
  landing: "damage-confirmed" | "estimated" | "aim only";
  teamHits: number;
  teamTrials: number;
  /** Other teams' rate over all their rounds on this map and side. Null when the backend has no rounds to count. */
  leagueRate: number | null;
  interval: [number, number] | null;
  distinctive: boolean;
  lowRate?: boolean;
  leadSeconds: number | null;
  visibleFrom: string | null;
  roundRefs: RoundRef[];
  /** Plain place name for synthetic demo rows; real rows resolve a callout from the map catalogue. */
  place?: string;
  /** Rate for peer teams (fraction) when the API provides it. */
  peerRate?: number | null;
  /** Rate among rounds where the setup was possible (fraction) when the API provides it. */
  eligibleRate?: number | null;
  /** Rounds behind each baseline rate (denominators). A null entry means that baseline could not be built. */
  baselineRounds?: BaselineRounds | null;
  /** Counts on the later games that were not used to find the spot. Null when there is no later game. */
  heldOut?: HeldOut | null;
  /** Local-only check using the setup defined on earlier games, independent of the all-game centre. */
  earlierSample?: HeldOut | null;
  earlierBenchmark?: number | null;
  /**
   * Aggregate summary of the later check, safe to travel in a snapshot: the highest earlier comparison rate, its
   * group, and the range of the later rate. Older data has only `earlierSample` and `earlierBenchmark`.
   */
  laterCheck?: LaterCheck | null;
  unobservedRounds?: number | null;
  /** Backend verdict on the later games: true, false, or null when it was not checked. The UI never recomputes it. */
  repeated?: boolean | null;
  /** The cast chain this spot belongs to and the site the spike was then planted on. */
  sequence?: SequenceEvidence | null;
}

export interface BaselineRounds {
  league: number | null;
  eligible: number | null;
  peer: number | null;
}

export interface HeldOut {
  hits: number;
  rounds: number;
  games: number;
}

export type ComparisonKey = "league" | "eligible" | "peer";

/**
 * The later check for one setup. The setup is fixed on the earlier games, counted on the later games, and the lower
 * end of the later 95% range is compared with `benchmark`: the highest comparison rate available under that same
 * earlier definition. `cohort` names the group that rate comes from. A null is "not available", never zero.
 */
export interface LaterCheck {
  benchmark: number | null;
  cohort: ComparisonKey | null;
  /** Rounds behind the benchmark group. */
  benchmarkRounds: number | null;
  /** 95% range of the later rate. The backend compares its lower end with `benchmark`. */
  laterInterval: [number, number] | null;
  /** The setup on the earlier games: rounds with it, the team's rounds there, and the games. */
  earlierSample: HeldOut | null;
}

/**
 * What the chain's later games were tested against: the earlier rate of the same site in planted rounds WITHOUT the
 * chain, smoothed as (hits + 1) / (rounds + 2). `hits` and `rounds` are the raw earlier counts behind it.
 */
export interface ChainBenchmark {
  rate: number | null;
  hits: number;
  rounds: number;
  smoothed: boolean;
}

/** Later-games support for a chain: planted rounds that had the chain, and how many of them were on `site`. */
export interface LaterSupport {
  hits: number;
  rounds: number;
  games: number;
}

/**
 * A bounded chain of rehearsed casts (a pair or triple, in cast order) and the site the spike was then planted on.
 * `rounds` counts planted rounds that had the chain before the plant, `hits` those planted on `site`. `teamRate`
 * is the team's baseline: its share of ALL planted rounds on `site`, not the chain's own rate.
 * `validated` is the backend's verdict on the later games: true, false, or null when too few later rounds had the chain.
 */
export interface SequenceEvidence {
  label: string;
  hits: number;
  rounds: number;
  site: number;
  teamRate: number | null;
  validated: boolean | null;
  adjustedP: number | null;
  later: LaterSupport | null;
  /** The earlier non-chain benchmark the later games were tested against. Absent in older data. */
  benchmark?: ChainBenchmark | null;
  /** Ids of the placements that make up the chain. The same chain is attached to each member. */
  members: number[];
  roundRefs: RoundRef[];
}


const SERIES = ["demo-series-1", "demo-series-2", "demo-series-3"];
const GAMES = ["demo-lotus-1", "demo-lotus-2", "demo-lotus-3"];

/** Build refs from "game:round" pairs, all with the same cast clock. */
function refs(pairs: [1 | 2 | 3, number][], clockMs: number): RoundRef[] {
  return pairs.map(([g, round]) => ({
    game: `Game ${g}`, gameLabel: `Game ${g}`, seriesId: SERIES[g - 1], gameId: GAMES[g - 1], round, clock: clockLabel(clockMs), clockMs,
  }));
}

type Base = Pick<Placement, "id" | "label" | "agent" | "ability" | "agentSlug" | "abilitySlug" | "side" | "place" | "x" | "y" | "gx" | "gy" | "aim" | "buyPhase" | "landing">;
/** 95% Wilson range, the same formula the backend uses. Demo data only: real ranges come from the API. */
function wilson(hits: number, rounds: number): [number, number] {
  const z = 1.96, p = hits / rounds, d = 1 + z * z / rounds;
  const c = (p + z * z / (2 * rounds)) / d, h = z * Math.sqrt(p * (1 - p) / rounds + z * z / (4 * rounds * rounds)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** The later check for a demo setup, from the same rule as the backend: the highest comparison rate, in its group. */
function demoLaterCheck(p: Placement): LaterCheck | null {
  if (!p.heldOut || !p.earlierSample) return null;
  const groups: [ComparisonKey, number | null | undefined, number | null | undefined][] = [
    ["peer", p.peerRate, p.baselineRounds?.peer], ["eligible", p.eligibleRate, p.baselineRounds?.eligible], ["league", p.leagueRate, p.baselineRounds?.league],
  ];
  let best: [ComparisonKey, number, number | null] | null = null;
  for (const [key, rate, rounds] of groups) {
    if (typeof rate === "number" && (best === null || rate > best[1])) best = [key, rate, rounds ?? null];
  }
  return {
    benchmark: best?.[1] ?? null, cohort: best?.[0] ?? null, benchmarkRounds: best?.[2] ?? null,
    laterInterval: wilson(p.heldOut.hits, p.heldOut.rounds), earlierSample: p.earlierSample,
  };
}

function make(
  b: Base, refList: RoundRef[], teamTrials: number, leagueRate: number, interval: [number, number] | null,
  extra: Partial<Placement> = {},
): Placement {
  const out: Placement = {
    ...b, casts: refList.length, games: new Set(refList.map((r) => r.gameId)).size, rounds: refList.length,
    teamHits: refList.length, teamTrials, leagueRate, interval, distinctive: true,
    leadSeconds: null, visibleFrom: null, roundRefs: refList,
    earlierSample: extra.heldOut ? {
      hits: refList.filter(r => r.gameId !== GAMES[2]).length, rounds: teamTrials - extra.heldOut.rounds, games: 2,
    } : null,
    ...extra,
  };
  if (!("laterCheck" in extra)) out.laterCheck = demoLaterCheck(out);
  return out;
}

const R1: [1 | 2 | 3, number][] = [[1, 13], [1, 15], [1, 18], [2, 14], [2, 17], [2, 20], [3, 13], [3, 14], [3, 16], [3, 18], [3, 19], [3, 21]];
const toxicRefs = refs(R1, 6000);
const reconRefs = refs(R1.slice(0, 9), 11500);
const coverRefs = refs(R1, -3500);
const alarmRefs = refs([[1, 2], [1, 5], [1, 8], [2, 1], [2, 4], [3, 3], [3, 5], [3, 6], [3, 9], [3, 10]], -4000);
const biteOppRefs = refs([[2, 3], [2, 7], [2, 12], [3, 2], [3, 9], [3, 11]], 14500);

/** Scouting story: Rivals Demo. */
export const demoOpponentPlacements: Placement[] = [
  make(
    { id: 1, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen", side: "Attack",
      place: "B main wall", x: 45, y: 57, gx: 4877, gy: -48, aim: [0.85, -0.45, 0.04], buyPhase: false, landing: "aim only" },
    toxicRefs, 30, 0.14, [0.25, 0.58],
    { peerRate: 0.2, eligibleRate: 0.18, baselineRounds: { league: 640, eligible: 410, peer: 220 },
      heldOut: { hits: 6, rounds: 10, games: 1 }, repeated: true, visibleFrom: "B site", leadSeconds: 14,
      sequence: { label: "Dark Cover then Toxic Screen", hits: 10, rounds: 12, site: 2, teamRate: 0.4, validated: true, adjustedP: 0.01,
        later: { hits: 5, rounds: 6, games: 1 }, benchmark: { rate: 5 / 18, hits: 4, rounds: 16, smoothed: true }, members: [5, 1], roundRefs: toxicRefs } },
  ),
  make(
    { id: 4, label: "Sova Recon Bolt", agent: "Sova", ability: "Recon Bolt", agentSlug: "sova", abilitySlug: "recon-bolt", side: "Attack",
      place: "A rubble", x: 81, y: 60, gx: 4401, gy: 4918, aim: [0.76, 0.34, 0.55], buyPhase: false, landing: "aim only" },
    reconRefs, 30, 0.06, [0.17, 0.48],
    { peerRate: 0.14, eligibleRate: 0.1, baselineRounds: { league: 640, eligible: 380, peer: 220 },
      heldOut: { hits: 3, rounds: 10, games: 1 }, repeated: false, visibleFrom: "A main", leadSeconds: 11,
      sequence: { label: "Toxic Screen then Recon Bolt", hits: 5, rounds: 9, site: 3, teamRate: 0.3, validated: false, adjustedP: 0.03,
        later: { hits: 1, rounds: 3, games: 1 }, benchmark: { rate: 4 / 17, hits: 3, rounds: 15, smoothed: true }, members: [1, 4], roundRefs: reconRefs } },
  ),
  make(
    { id: 5, label: "Omen Dark Cover", agent: "Omen", ability: "Dark Cover", agentSlug: "omen", abilitySlug: "dark-cover", side: "Attack",
      place: "C mound", x: 34, y: 64, gx: 3864, gy: -1577, aim: [0.92, -0.25, 0.02], buyPhase: true, landing: "aim only" },
    coverRefs, 30, 0.4, [0.25, 0.58],
    { distinctive: false, baselineRounds: { league: 640, eligible: 300, peer: 220 }, heldOut: { hits: 6, rounds: 10, games: 1 }, repeated: false,
      sequence: { label: "Dark Cover then Toxic Screen", hits: 10, rounds: 12, site: 2, teamRate: 0.4, validated: true, adjustedP: 0.01,
        later: { hits: 5, rounds: 6, games: 1 }, benchmark: { rate: 5 / 18, hits: 4, rounds: 16, smoothed: true }, members: [5, 1], roundRefs: toxicRefs } },
  ),
  make(
    { id: 2, label: "Killjoy Alarmbot", agent: "Killjoy", ability: "Alarmbot", agentSlug: "killjoy", abilitySlug: "alarmbot", side: "Defense",
      place: "A link", x: 61, y: 48, gx: 6011, gy: 2088, aim: [-0.4, 0.9, -0.1], buyPhase: true, landing: "aim only" },
    alarmRefs, 36, 0.04, [0.16, 0.43],
    { peerRate: 0.09, eligibleRate: 0.07, baselineRounds: { league: 700, eligible: 520, peer: 240 }, heldOut: { hits: 5, rounds: 12, games: 1 }, repeated: true },
  ),
  make(
    { id: 3, label: "Viper Snake Bite", agent: "Viper", ability: "Snake Bite", agentSlug: "viper", abilitySlug: "snake-bite", side: "Defense",
      place: "C link", x: 36, y: 38, gx: 7504, gy: -1378, aim: [-0.72, -0.35, 0.58], buyPhase: false, landing: "damage-confirmed" },
    biteOppRefs, 36, 0.03, [0.08, 0.31],
    { peerRate: null, eligibleRate: 0.05, baselineRounds: { league: 700, eligible: 330, peer: null }, heldOut: null, repeated: null },
  ),
];

const hauntRefs = refs([[1, 2], [1, 5], [1, 8], [1, 11], [2, 3], [2, 6], [2, 9], [2, 12], [3, 1]], 11500);
const c9ToxicRefs = refs([[1, 1], [1, 3], [1, 4], [1, 7], [1, 9], [1, 11], [2, 2], [2, 4], [2, 5], [2, 8], [2, 10], [2, 12], [3, 1], [3, 2], [3, 6], [3, 8], [3, 9], [3, 11]], 6000);
const c9CoverRefs = refs([[1, 4], [1, 7], [1, 10], [2, 1], [2, 8], [2, 11], [3, 3], [3, 5], [3, 9], [3, 12]], -3500);
const trapRefs = refs([[1, 14], [1, 16], [1, 19], [2, 13], [2, 15], [3, 14], [3, 15], [3, 17], [3, 18], [3, 20], [3, 21]], -4000);
const c9BiteRefs = refs([[2, 18], [2, 19], [3, 16], [3, 18], [3, 22]], 14500);

/** Mirror story: Cloud9 Demo as seen by an opponent. */
export const demoCloud9Placements: Placement[] = [
  make(
    { id: 11, label: "Fade Haunt", agent: "Fade", ability: "Haunt", agentSlug: "fade", abilitySlug: "haunt", side: "Attack",
      place: "A rubble", x: 81, y: 60, gx: 4401, gy: 4918, aim: [0.76, 0.34, 0.55], buyPhase: false, landing: "aim only" },
    hauntRefs, 36, 0.06, [0.14, 0.41],
    { peerRate: 0.1, eligibleRate: 0.08, baselineRounds: { league: 700, eligible: 450, peer: 240 },
      heldOut: { hits: 1, rounds: 12, games: 1 }, repeated: false },
  ),
  make(
    { id: 12, label: "Viper Toxic Screen", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen", side: "Attack",
      place: "B main wall", x: 45, y: 57, gx: 4877, gy: -48, aim: [0.85, -0.45, 0.04], buyPhase: false, landing: "aim only" },
    c9ToxicRefs, 36, 0.04, [0.345, 0.655],
    { peerRate: 0.1, eligibleRate: 0.075, baselineRounds: { league: 700, eligible: 480, peer: 240 },
      heldOut: { hits: 6, rounds: 12, games: 1 }, repeated: true },
  ),
  make(
    { id: 13, label: "Omen Dark Cover", agent: "Omen", ability: "Dark Cover", agentSlug: "omen", abilitySlug: "dark-cover", side: "Attack",
      place: "C mound", x: 34, y: 64, gx: 3864, gy: -1577, aim: [0.92, -0.25, 0.02], buyPhase: true, landing: "aim only" },
    c9CoverRefs, 36, 0.3, [0.16, 0.44],
    { distinctive: false, baselineRounds: { league: 700, eligible: 320, peer: 240 }, heldOut: null, repeated: null },
  ),
  make(
    { id: 14, label: "Cypher Trapwire", agent: "Cypher", ability: "Trapwire", agentSlug: "cypher", abilitySlug: "trapwire", side: "Defense",
      place: "A link", x: 61, y: 48, gx: 6011, gy: 2088, aim: [-0.4, 0.9, -0.1], buyPhase: true, landing: "aim only" },
    trapRefs, 30, 0.11, [0.22, 0.55],
    { peerRate: 0.22, eligibleRate: 0.18, baselineRounds: { league: 700, eligible: 410, peer: 240 }, heldOut: { hits: 6, rounds: 10, games: 1 }, repeated: true },
  ),
  make(
    { id: 15, label: "Viper Snake Bite", agent: "Viper", ability: "Snake Bite", agentSlug: "viper", abilitySlug: "snake-bite", side: "Defense",
      place: "C link", x: 36, y: 38, gx: 7504, gy: -1378, aim: [-0.72, -0.35, 0.58], buyPhase: false, landing: "damage-confirmed" },
    c9BiteRefs, 30, 0.04, [0.07, 0.34],
    { peerRate: 0.09, eligibleRate: 0.06, baselineRounds: { league: 700, eligible: 360, peer: 240 }, heldOut: null, repeated: null },
  ),
];

/** Every demo placement, for tests and tooling. */
export const demoPlacements: Placement[] = [...demoOpponentPlacements, ...demoCloud9Placements];

/** Synthetic placements for a demo team id; unknown ids get the opponent story. */
export function demoPlacementsFor(team: string, side: "attack" | "defense"): Placement[] {
  const set = team === DEMO_C9_ID ? demoCloud9Placements : demoOpponentPlacements;
  return set.filter((p) => p.side.toLowerCase() === side);
}

export const demoLeagues: League[] = [{ league: "Game Changers NA", years: ["2026"], teams: 2 }];
export const demoTeams: Team[] = [{ id: DEMO_RIVALS_ID, name: "Rivals Demo (synthetic)", games: 3 }];
export const demoMaps: string[] = ["lotus"];

const wc = (rounds: number, teamRounds: number) => ({
  rounds, games: Math.min(rounds, 3), casts: rounds, teamRounds, rate: teamRounds ? rounds / teamRounds : null,
  interval: teamRounds ? ([Math.max(0, rounds / teamRounds - 0.15), Math.min(1, rounds / teamRounds + 0.15)] as [number, number]) : null,
});

export const demoWindows: WindowOpt[] = [
  { id: "Demo Kickoff", games: 3, first: "2026-02-01" },
  { id: "Demo Split 1", games: 3, first: "2026-04-01" },
];

export const demoRadar: Radar = {
  synthetic: true, lowRate: false, tooThin: false,
  reference: { rounds: 30, games: 3, thin: false }, current: { rounds: 30, games: 3, thin: false },
  items: [
    { ability: "recon-bolt", agent: "sova", abilityName: "Recon Bolt", agentName: "Sova", status: "new", x: 4401, y: 4918, mx: 81, my: 60, aim: [0.76, 0.34, 0.55], ref: wc(0, 30), cur: wc(9, 30), thin: false },
    { ability: "nanoswarm", agent: "killjoy", abilityName: "Nanoswarm", agentName: "Killjoy", status: "dropped", x: 5311, y: -3148, mx: 23, my: 54, aim: [-0.3, 0.92, -0.15], ref: wc(8, 30), cur: wc(0, 30), thin: false },
    { ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", status: "kept", x: 4877, y: -48, mx: 45, my: 57, aim: [0.85, -0.45, 0.04], ref: wc(11, 30), cur: wc(12, 30), thin: false },
  ],
};

export const demoMirror: MirrorTeam[] = [{ id: DEMO_C9_ID, name: "Cloud9 Demo (synthetic)", games: 3, lowRate: false }];

/** Pre-site window for the Rivals Demo story: each setup lines up with a placement above. */
export const demoInterpret: Interpret = {
  synthetic: true, map: "lotus", status: "ok", rounds: 600, games: 40, windowFrom: 20, windowTo: 10, reliable: true,
  gain: { gainMap: 0.08, ciMap: [0.05, 0.11], gainTeam: 0.09, ciTeam: [0.06, 0.12] },
  sites: [
    { site: 1, x: 6677, y: -4266, mx: 15, my: 44, rounds: 200 },
    { site: 2, x: 6368, y: 668, mx: 50, my: 46, rounds: 180 },
    { site: 3, x: 7736, y: 5557, mx: 85, my: 36, rounds: 220 },
  ],
  evidence: [
    { feature: "d|1|attacker", site: 1, ability: "dark-cover", agent: "omen", abilityName: "Dark Cover", agentName: "Omen", side: "attacker", x: 3864, y: -1577, mx: 34, my: 64,
      roundsAtSite: 200, withUtility: 60, rateAtSite: 0.3, roundsElsewhere: 400, withUtilityElsewhere: 20, rateElsewhere: 0.05, uplift: 0.25,
      team: { teamRounds: 30, teamWith: 12, teamRate: 0.4, interval: [0.25, 0.58], thin: false, games: 3 } },
    { feature: "e|2|attacker", site: 2, ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", side: "attacker", x: 4877, y: -48, mx: 45, my: 57,
      roundsAtSite: 180, withUtility: 36, rateAtSite: 0.2, roundsElsewhere: 420, withUtilityElsewhere: 17, rateElsewhere: 0.04, uplift: 0.16,
      team: { teamRounds: 30, teamWith: 12, teamRate: 0.4, interval: [0.25, 0.58], thin: false, games: 3 } },
    { feature: "f|3|attacker", site: 3, ability: "recon-bolt", agent: "sova", abilityName: "Recon Bolt", agentName: "Sova", side: "attacker", x: 4401, y: 4918, mx: 81, my: 60,
      roundsAtSite: 220, withUtility: 55, rateAtSite: 0.25, roundsElsewhere: 380, withUtilityElsewhere: 19, rateElsewhere: 0.05, uplift: 0.2,
      team: { teamRounds: 30, teamWith: 9, teamRate: 0.3, interval: [0.17, 0.48], thin: false, games: 3 } },
  ],
};
