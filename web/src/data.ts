// SYNTHETIC demo data. Not from GRID. The real app reads aggregates from the local API.
import type { Interpret, MirrorTeam, Radar, WindowOpt } from "./api";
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
  leagueRate: number;
  interval: [number, number] | null;
  distinctive: boolean;
  lowRate?: boolean;
  leadSeconds: number | null;
  visibleFrom: string | null;
  roundRefs: RoundRef[];
}

export const demoPlacements: Placement[] = [
  {
    id: 1, label: "B main wall", agent: "Viper", ability: "Toxic Screen", agentSlug: "viper", abilitySlug: "toxic-screen", side: "Attack", x: 45, y: 57, gx: 4877, gy: -48,
    aim: [0.85, -0.45, 0.04],
    casts: 9, games: 4, rounds: 9, buyPhase: false, landing: "aim only", teamHits: 7, teamTrials: 9,
    leagueRate: 0.78, interval: [0.45, 0.94], distinctive: true, leadSeconds: 18, visibleFrom: "B site",
    roundRefs: [
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 3, clock: "0:06", clockMs: 6000 },
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 9, clock: "0:08", clockMs: 8000 },
      { game: "Game 2", gameLabel: "Game 2", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 5, clock: "0:07", clockMs: 7000 },
      { game: "Game 3", gameLabel: "Game 3", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 2, clock: "0:09", clockMs: 9000 },
    ],
  },
  {
    id: 4, label: "A rubble haunt", agent: "Fade", ability: "Haunt", agentSlug: "fade", abilitySlug: "haunt", side: "Attack", x: 81, y: 60, gx: 4401, gy: 4918,
    aim: [0.76, 0.34, 0.55],
    casts: 11, games: 5, rounds: 11, buyPhase: false, landing: "aim only", teamHits: 11, teamTrials: 24,
    leagueRate: 0.08, interval: [0.28, 0.65], distinctive: true, leadSeconds: 14, visibleFrom: "A main",
    roundRefs: [
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 2, clock: "0:12", clockMs: 12000 },
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 6, clock: "0:11", clockMs: 11000 },
      { game: "Game 2", gameLabel: "Game 2", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 4, clock: "0:10", clockMs: 10000 },
      { game: "Game 3", gameLabel: "Game 3", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 7, clock: "0:12", clockMs: 12000 },
    ],
  },
  {
    id: 5, label: "C mound smoke", agent: "Omen", ability: "Dark Cover", agentSlug: "omen", abilitySlug: "dark-cover", side: "Attack", x: 34, y: 64, gx: 3864, gy: -1577,
    aim: [0.92, -0.25, 0.02],
    casts: 8, games: 4, rounds: 8, buyPhase: true, landing: "aim only", teamHits: 8, teamTrials: 24,
    leagueRate: 0.29, interval: [0.18, 0.53], distinctive: false, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 4, clock: "Buy phase", clockMs: -3500 },
      { game: "Game 2", gameLabel: "Game 2", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 8, clock: "Buy phase", clockMs: -3500 },
    ],
  },
  {
    id: 2, label: "A link trapwire", agent: "Cypher", ability: "Trapwire", agentSlug: "cypher", abilitySlug: "trapwire", side: "Defense", x: 61, y: 48, gx: 6011, gy: 2088,
    aim: [-0.4, 0.9, -0.1],
    casts: 12, games: 5, rounds: 12, buyPhase: true, landing: "aim only", teamHits: 12, teamTrials: 22,
    leagueRate: 0.11, interval: [0.35, 0.73], distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 1", gameLabel: "Game 1", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 14, clock: "Buy phase", clockMs: -4000 },
      { game: "Game 2", gameLabel: "Game 2", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 16, clock: "Buy phase", clockMs: -4000 },
      { game: "Game 3", gameLabel: "Game 3", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 13, clock: "Buy phase", clockMs: -4000 },
    ],
  },
  {
    id: 3, label: "C link snake bite", agent: "Viper", ability: "Snake Bite", agentSlug: "viper", abilitySlug: "snake-bite", side: "Defense", x: 36, y: 38, gx: 7504, gy: -1378,
    aim: [-0.72, -0.35, 0.58],
    casts: 5, games: 2, rounds: 5, buyPhase: false, landing: "damage-confirmed", teamHits: 5, teamTrials: 22,
    leagueRate: 0.04, interval: [0.1, 0.43], distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 2", gameLabel: "Game 2", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 18, clock: "0:14", clockMs: 14000 },
      { game: "Game 3", gameLabel: "Game 3", seriesId: "demo-series-1", gameId: "demo-lotus-1", round: 19, clock: "0:15", clockMs: 15000 },
    ],
  },
];

const wc = (rounds: number, teamRounds: number) => ({
  rounds, games: Math.min(rounds, 4), casts: rounds, teamRounds, rate: teamRounds ? rounds / teamRounds : null,
  interval: teamRounds ? ([Math.max(0, rounds / teamRounds - 0.15), Math.min(1, rounds / teamRounds + 0.15)] as [number, number]) : null,
});

export const demoWindows: WindowOpt[] = [
  { id: "Demo Kickoff", games: 4, first: "2026-02-01" },
  { id: "Demo Split 1", games: 5, first: "2026-04-01" },
];

export const demoRadar: Radar = {
  synthetic: true, lowRate: false, tooThin: false,
  reference: { rounds: 52, games: 4, thin: false }, current: { rounds: 61, games: 5, thin: false },
  items: [
    { ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", status: "new", x: 5288, y: 4160, mx: 75, my: 54, aim: [0.85, -0.45, 0.05], ref: wc(0, 52), cur: wc(21, 61), thin: false },
    { ability: "trapwire", agent: "cypher", abilityName: "Trapwire", agentName: "Cypher", status: "dropped", x: 5311, y: -3148, mx: 23, my: 54, aim: [-0.3, 0.92, -0.15], ref: wc(17, 52), cur: wc(0, 61), thin: false },
    { ability: "dark-cover", agent: "omen", abilityName: "Dark Cover", agentName: "Omen", status: "kept", x: 4877, y: -48, mx: 45, my: 57, aim: [0.9, 0.2, 0.0], ref: wc(10, 52), cur: wc(11, 61), thin: false },
  ],
};

export const demoMirror: MirrorTeam[] = [{ id: "demo", name: "Cloud9 Demo (synthetic)", games: 5, lowRate: true }];

export const demoInterpret: Interpret = {
  synthetic: true, map: "lotus", status: "ok", rounds: 600, games: 40, windowFrom: 20, windowTo: 10, reliable: true,
  gain: { gainMap: 0.08, ciMap: [0.05, 0.11], gainTeam: 0.09, ciTeam: [0.06, 0.12] },
  sites: [
    { site: 1, x: 6677, y: -4266, mx: 15, my: 44, rounds: 200 },
    { site: 2, x: 6368, y: 668, mx: 50, my: 46, rounds: 180 },
    { site: 3, x: 7736, y: 5557, mx: 85, my: 36, rounds: 220 },
  ],
  evidence: [
    { feature: "d|1|attacker", site: 1, ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", side: "attacker", x: 3864, y: -1577, mx: 34, my: 64,
      roundsAtSite: 200, withUtility: 60, rateAtSite: 0.3, roundsElsewhere: 400, withUtilityElsewhere: 20, rateElsewhere: 0.05, uplift: 0.25,
      team: { teamRounds: 20, teamWith: 8, teamRate: 0.4, interval: [0.22, 0.61], thin: false, games: 4 } },
    { feature: "e|2|attacker", site: 2, ability: "flashpoint", agent: "breach", abilityName: "Flashpoint", agentName: "Breach", side: "attacker", x: 4877, y: -48, mx: 45, my: 57,
      roundsAtSite: 180, withUtility: 36, rateAtSite: 0.2, roundsElsewhere: 420, withUtilityElsewhere: 17, rateElsewhere: 0.04, uplift: 0.16,
      team: { teamRounds: 18, teamWith: 5, teamRate: 0.28, interval: [0.12, 0.51], thin: false, games: 4 } },
    { feature: "f|3|attacker", site: 3, ability: "haunt", agent: "fade", abilityName: "Haunt", agentName: "Fade", side: "attacker", x: 5288, y: 4160, mx: 75, my: 54,
      roundsAtSite: 220, withUtility: 55, rateAtSite: 0.25, roundsElsewhere: 380, withUtilityElsewhere: 19, rateElsewhere: 0.05, uplift: 0.2,
      team: { teamRounds: 22, teamWith: 7, teamRate: 0.32, interval: [0.16, 0.53], thin: false, games: 4 } },
  ],
};
