// SYNTHETIC demo data. Not from GRID. The real app reads aggregates from the local API.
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
    leagueRate: 0.78, interval: [0.45, 0.94], distinctive: false, leadSeconds: 18, visibleFrom: "B site",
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
