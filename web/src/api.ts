import { demoInterpret, demoMirror, demoPlacements, demoRadar, demoWindows, type Placement } from "./data";

export interface Team { id: string; name: string; games: number }
export interface League { league: string; years: string[]; teams: number }

interface ApiRef { series: string; game: string; round: number; clockMs: number }
export interface ApiPlacement {
  id: number; ability: string; agent: string; abilityName?: string; agentName?: string; side: "attack" | "defense";
  x?: number; y?: number; mx: number; my: number; aim?: [number, number, number] | null; casts: number; games: number; rounds: number; buyPhase: boolean; landing: Placement["landing"];
  teamRounds: number; leagueRate: number | null; teamRate?: number | null; interval?: [number, number] | null;
  distinctive?: boolean; lowRateSource?: boolean; rounds_refs: ApiRef[];
}

function clock(ms: number): string {
  if (ms < 0) return "Buy phase";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fromApi(a: ApiPlacement): Placement {
  const ability = a.abilityName ?? a.ability.replace(/-/g, " ");
  const agent = a.agentName ?? a.agent;
  return {
    id: a.id, label: `${agent} ${ability}`, agent, ability,
    side: a.side === "attack" ? "Attack" : "Defense", x: a.mx, y: a.my, gx: a.x ?? null, gy: a.y ?? null, aim: a.aim ?? null,
    casts: a.casts, games: a.games, rounds: a.rounds, buyPhase: a.buyPhase, landing: a.landing,
    teamHits: a.rounds, teamTrials: a.teamRounds, leagueRate: a.leagueRate ?? 0,
    interval: a.interval ?? null, distinctive: a.distinctive ?? true, lowRate: a.lowRateSource ?? false,
    leadSeconds: null, visibleFrom: null,
    roundRefs: a.rounds_refs.map((r) => ({ game: `Game ${r.game.slice(-4)}`, round: r.round, clock: clock(r.clockMs) })),
  };
}

/** Set VITE_DEMO=1 (npm run demo) to skip the API and show the labelled synthetic data. */
export const FORCE_DEMO = import.meta.env.VITE_DEMO === "1";

async function getJson<T>(url: string): Promise<T | null> {
  if (FORCE_DEMO) return null;
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export const loadTeams = (map: string, league?: string, year?: string) => {
  const q = new URLSearchParams({ map });
  if (league) q.set("league", league);
  if (year) q.set("year", year);
  return getJson<Team[]>(`/api/teams?${q}`);
};
export const loadLeagues = () => getJson<League[]>("/api/leagues");
export const loadMaps = () => getJson<string[]>("/api/maps");

/** Real placements from the local API, or the labelled synthetic demo when no cache is running. */
export async function loadPlacements(team: string, map: string, side: "attack" | "defense"):
  Promise<{ placements: Placement[]; synthetic: boolean }> {
  const body = await getJson<{ placements: ApiPlacement[] }>(
    `/api/scout?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}&side=${side}`);
  if (body) return { placements: body.placements.map(fromApi), synthetic: false };
  return { placements: demoPlacements.filter((p) => p.side.toLowerCase() === side), synthetic: true };
}

export interface TeamEvidence { teamRounds: number; teamWith: number; teamRate: number | null; interval: [number, number] | null; thin: boolean; games: number }
export interface TellItem {
  feature: string; site: number; ability: string; agent: string; abilityName: string; agentName: string; side: string;
  x?: number; y?: number; mx: number; my: number; roundsAtSite: number; withUtility: number; rateAtSite: number;
  roundsElsewhere: number; withUtilityElsewhere: number; rateElsewhere: number; uplift: number; team?: TeamEvidence;
}
export interface Gain { gainMap: number; ciMap: [number, number]; gainTeam: number; ciTeam: [number, number] }
export interface InterpretSite { site: number; x?: number; y?: number; mx: number; my: number; rounds: number }
export interface Interpret {
  synthetic?: boolean; map: string; status: string; rounds: number; games?: number; windowFrom?: number; windowTo?: number;
  sites?: InterpretSite[]; evidence?: TellItem[]; gain?: Gain | null; reliable?: boolean;
}
export const loadInterpret = async (map: string, team?: string) =>
  (await getInterpret(map, team)) ?? demoInterpret;
const getInterpret = (map: string, team?: string) =>
  getJson<Interpret>(`/api/interpret?map=${encodeURIComponent(map)}${team && team !== "demo" ? `&team=${encodeURIComponent(team)}` : ""}`);

export interface WindowOpt { id: string; games: number; first: string }
export interface WindowCount { rounds: number; games: number; casts: number; teamRounds: number; rate: number | null; interval: [number, number] | null }
export interface RadarItem {
  ability: string; agent: string; abilityName: string; agentName: string; status: "new" | "dropped" | "more" | "less" | "kept";
  x?: number; y?: number; mx: number; my: number; aim?: [number, number, number] | null; ref: WindowCount; cur: WindowCount; thin: boolean;
}
export interface WindowInfo { rounds: number; games: number; thin: boolean }
export interface Radar { synthetic?: boolean; lowRate?: boolean; reference: WindowInfo; current: WindowInfo; tooThin: boolean; items: RadarItem[]; reason?: string }
export const loadWindows = async (team: string, map: string) =>
  (await getJson<WindowOpt[]>(`/api/windows?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}`)) ?? demoWindows;
export const loadRadar = async (team: string, map: string, side: string, ref: string, cur: string) =>
  (await getJson<Radar>(`/api/radar?${new URLSearchParams({ team, map, side, ref, cur })}`)) ?? demoRadar;

export interface MirrorTeam { id: string; name: string; games: number; lowRate: boolean }
export const loadMirror = async () => (await getJson<MirrorTeam[]>("/api/mirror")) ?? demoMirror;
