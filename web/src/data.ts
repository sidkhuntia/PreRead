// SYNTHETIC demo data. Not from GRID. The real app reads aggregates from the local API.
import type { Interpret, MirrorTeam, Radar, WindowOpt } from "./api";
export type Reliability = "reliable" | "early signal" | "not enough";

export interface Placement {
  id: number;
  label: string;
  agent: string;
  ability: string;
  side: "Attack" | "Defense";
  x: number; // 0..100 on the map outline
  y: number;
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
  roundRefs: { game: string; round: number; clock: string }[];
}

export const demoPlacements: Placement[] = [
  {
    id: 1, label: "B main wall", agent: "Viper", ability: "Toxic Screen", side: "Attack", x: 68, y: 66,
    aim: [0.85, -0.45, 0.04],
    casts: 9, games: 4, rounds: 9, buyPhase: false, landing: "aim only", teamHits: 7, teamTrials: 9,
    leagueRate: 0.78, interval: [0.45, 0.94], distinctive: true, leadSeconds: 18, visibleFrom: "B site",
    roundRefs: [
      { game: "Game 1", round: 3, clock: "0:41" }, { game: "Game 1", round: 9, clock: "0:44" },
      { game: "Game 2", round: 5, clock: "0:39" }, { game: "Game 3", round: 2, clock: "0:46" },
    ],
  },
  {
    id: 4, label: "A rubble haunt", agent: "Fade", ability: "Haunt", side: "Attack", x: 30, y: 68,
    aim: [0.76, 0.34, 0.55],
    casts: 11, games: 5, rounds: 11, buyPhase: false, landing: "aim only", teamHits: 11, teamTrials: 24,
    leagueRate: 0.08, interval: [0.28, 0.65], distinctive: true, leadSeconds: 14, visibleFrom: "A main",
    roundRefs: [
      { game: "Game 1", round: 2, clock: "0:08" }, { game: "Game 1", round: 6, clock: "0:11" },
      { game: "Game 2", round: 4, clock: "0:09" }, { game: "Game 3", round: 7, clock: "0:10" },
    ],
  },
  {
    id: 5, label: "C mound smoke", agent: "Omen", ability: "Dark Cover", side: "Attack", x: 74, y: 58,
    aim: [0.92, 0.25, 0.02],
    casts: 8, games: 4, rounds: 8, buyPhase: true, landing: "aim only", teamHits: 8, teamTrials: 24,
    leagueRate: 0.29, interval: [0.18, 0.53], distinctive: false, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 1", round: 4, clock: "Buy phase" }, { game: "Game 2", round: 8, clock: "Buy phase" },
    ],
  },
  {
    id: 2, label: "A hall trapwire", agent: "Cypher", ability: "Trapwire", side: "Defense", x: 28, y: 48,
    aim: [-0.4, 0.9, -0.1],
    casts: 12, games: 5, rounds: 12, buyPhase: true, landing: "aim only", teamHits: 12, teamTrials: 22,
    leagueRate: 0.11, interval: [0.35, 0.73], distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 1", round: 14, clock: "Buy phase" }, { game: "Game 2", round: 16, clock: "Buy phase" },
      { game: "Game 3", round: 13, clock: "Buy phase" },
    ],
  },
  {
    id: 3, label: "Mid snake bite", agent: "Viper", ability: "Snake Bite", side: "Defense", x: 52, y: 42,
    aim: [-0.72, -0.35, 0.58],
    casts: 5, games: 2, rounds: 5, buyPhase: false, landing: "damage-confirmed", teamHits: 5, teamTrials: 22,
    leagueRate: 0.04, interval: [0.1, 0.43], distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [{ game: "Game 2", round: 18, clock: "0:12" }, { game: "Game 3", round: 19, clock: "0:15" }],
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
    { ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", status: "new", mx: 62, my: 70, aim: [0.85, -0.45, 0.05], ref: wc(0, 52), cur: wc(21, 61), thin: false },
    { ability: "trapwire", agent: "cypher", abilityName: "Trapwire", agentName: "Cypher", status: "dropped", mx: 30, my: 45, aim: [-0.3, 0.92, -0.15], ref: wc(17, 52), cur: wc(0, 61), thin: false },
    { ability: "dark-cover", agent: "omen", abilityName: "Dark Cover", agentName: "Omen", status: "kept", mx: 45, my: 55, aim: [0.9, 0.2, 0.0], ref: wc(10, 52), cur: wc(11, 61), thin: false },
  ],
};

export const demoMirror: MirrorTeam[] = [{ id: "demo", name: "Cloud9 Demo (synthetic)", games: 5, lowRate: true }];

export const demoInterpret: Interpret = {
  synthetic: true, map: "demo", status: "ok", rounds: 600, games: 40, windowFrom: 20, windowTo: 10, reliable: true,
  gain: { gainMap: 0.08, ciMap: [0.05, 0.11], gainTeam: 0.09, ciTeam: [0.06, 0.12] },
  sites: [{ site: 1, mx: 20, my: 38, rounds: 300 }, { site: 2, mx: 78, my: 36, rounds: 300 }],
  evidence: [
    { feature: "d|1|attacker", site: 1, ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", side: "attacker", mx: 30, my: 62,
      roundsAtSite: 300, withUtility: 90, rateAtSite: 0.3, roundsElsewhere: 300, withUtilityElsewhere: 15, rateElsewhere: 0.05, uplift: 0.25,
      team: { teamRounds: 20, teamWith: 8, teamRate: 0.4, interval: [0.22, 0.61], thin: false, games: 4 } },
    { feature: "e|2|attacker", site: 2, ability: "flashpoint", agent: "breach", abilityName: "Flashpoint", agentName: "Breach", side: "attacker", mx: 68, my: 56,
      roundsAtSite: 300, withUtility: 60, rateAtSite: 0.2, roundsElsewhere: 300, withUtilityElsewhere: 12, rateElsewhere: 0.04, uplift: 0.16,
      team: { teamRounds: 18, teamWith: 5, teamRate: 0.28, interval: [0.12, 0.51], thin: false, games: 4 } },
  ],
};
