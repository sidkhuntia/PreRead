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
    id: 1, label: "B main wall", agent: "Viper", ability: "Toxic Screen", side: "Attack", x: 68, y: 30,
    casts: 9, games: 4, rounds: 9, buyPhase: false, landing: "aim only", teamHits: 7, teamTrials: 9,
    leagueRate: 0.78, interval: [0.45, 0.94], distinctive: true, leadSeconds: 18, visibleFrom: "B site",
    roundRefs: [
      { game: "Game 1", round: 3, clock: "0:41" }, { game: "Game 1", round: 9, clock: "0:44" },
      { game: "Game 2", round: 5, clock: "0:39" }, { game: "Game 3", round: 2, clock: "0:46" },
    ],
  },
  {
    id: 2, label: "A hall trapwire", agent: "Cypher", ability: "Trapwire", side: "Defense", x: 28, y: 52,
    casts: 12, games: 5, rounds: 12, buyPhase: true, landing: "aim only", teamHits: 0, teamTrials: 0,
    leagueRate: 0, interval: null, distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [
      { game: "Game 1", round: 14, clock: "Buy phase" }, { game: "Game 2", round: 16, clock: "Buy phase" },
    ],
  },
  {
    id: 3, label: "Mid snake bite", agent: "Viper", ability: "Snake Bite", side: "Defense", x: 48, y: 62,
    casts: 5, games: 2, rounds: 5, buyPhase: false, landing: "damage-confirmed", teamHits: 0, teamTrials: 0,
    leagueRate: 0, interval: null, distinctive: true, leadSeconds: null, visibleFrom: null,
    roundRefs: [{ game: "Game 2", round: 18, clock: "0:12" }],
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
    { ability: "demo-wall", agent: "demo", abilityName: "Demo Wall", agentName: "Viper", status: "new", mx: 62, my: 70, ref: wc(0, 52), cur: wc(21, 61), thin: false },
    { ability: "demo-trap", agent: "demo", abilityName: "Demo Trap", agentName: "Cypher", status: "dropped", mx: 30, my: 45, ref: wc(17, 52), cur: wc(0, 61), thin: false },
    { ability: "demo-smoke", agent: "demo", abilityName: "Demo Smoke", agentName: "Omen", status: "kept", mx: 45, my: 55, ref: wc(10, 52), cur: wc(11, 61), thin: false },
  ],
};

export const demoMirror: MirrorTeam[] = [{ id: "demo", name: "Demo team (synthetic)", games: 1, lowRate: true }];

export const demoInterpret: Interpret = {
  synthetic: true, map: "demo", status: "ok", rounds: 600, games: 40, windowFrom: 20, windowTo: 10, reliable: true,
  gain: { gainMap: 0.08, ciMap: [0.05, 0.11], gainTeam: 0.09, ciTeam: [0.06, 0.12] },
  sites: [{ site: 1, mx: 15, my: 45, rounds: 300 }, { site: 2, mx: 80, my: 40, rounds: 300 }],
  evidence: [
    { feature: "d|1|attacker", site: 1, ability: "demo-wall", agent: "demo", abilityName: "Demo Wall", agentName: "Viper", side: "attacker", mx: 30, my: 60,
      roundsAtSite: 300, withUtility: 90, rateAtSite: 0.3, roundsElsewhere: 300, withUtilityElsewhere: 15, rateElsewhere: 0.05, uplift: 0.25,
      team: { teamRounds: 20, teamWith: 8, teamRate: 0.4, interval: [0.22, 0.61], thin: false, games: 4 } },
    { feature: "e|2|attacker", site: 2, ability: "demo-flash", agent: "demo", abilityName: "Demo Flash", agentName: "Breach", side: "attacker", mx: 70, my: 55,
      roundsAtSite: 300, withUtility: 60, rateAtSite: 0.2, roundsElsewhere: 300, withUtilityElsewhere: 12, rateElsewhere: 0.04, uplift: 0.16 },
  ],
};
