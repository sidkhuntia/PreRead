import { demoInterpret, demoMirror, demoPlacements, demoRadar, demoWindows, type Placement } from "./data";
import { DEMO_GAME_ID, DEMO_SERIES_ID, demoGameDetail, demoGames, getDemoReplay } from "./demoReplay";
import type { GameDetail, GameSummary, RoundReplay } from "./replay";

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
    id: a.id, label: `${agent} ${ability}`, agent, ability, agentSlug: a.agent, abilitySlug: a.ability,
    side: a.side === "attack" ? "Attack" : "Defense", x: a.mx, y: a.my, gx: a.x ?? null, gy: a.y ?? null, aim: a.aim ?? null,
    casts: a.casts, games: a.games, rounds: a.rounds, buyPhase: a.buyPhase, landing: a.landing,
    teamHits: a.rounds, teamTrials: a.teamRounds, leagueRate: a.leagueRate ?? 0,
    interval: a.interval ?? null, distinctive: a.distinctive ?? true, lowRate: a.lowRateSource ?? false,
    leadSeconds: null, visibleFrom: null,
    roundRefs: a.rounds_refs.map((r) => {
      const gameLabel = `Game ${r.game.slice(-4)}`;
      return {
        game: gameLabel,
        gameLabel,
        seriesId: r.series,
        gameId: r.game,
        round: r.round,
        clockMs: r.clockMs,
        clock: clock(r.clockMs),
      };
    }),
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

export async function loadGames(opts: { map?: string; team?: string; limit?: number } = {}): Promise<{
  games: GameSummary[];
  synthetic: boolean;
}> {
  const q = new URLSearchParams();
  if (opts.map) q.set("map", opts.map);
  if (opts.team && opts.team !== "demo") q.set("team", opts.team);
  if (opts.limit) q.set("limit", String(opts.limit));
  const qs = q.toString();
  const data = await getJson<GameSummary[]>(`/api/games${qs ? `?${qs}` : ""}`);
  if (data) return { games: data, synthetic: false };
  return { games: demoGames, synthetic: true };
}

export async function loadGameDetail(gameId: string): Promise<{
  detail: GameDetail | null;
  synthetic: boolean;
}> {
  if (FORCE_DEMO || gameId === DEMO_GAME_ID) {
    return { detail: demoGameDetail, synthetic: true };
  }
  const data = await getJson<GameDetail>(`/api/games/${encodeURIComponent(gameId)}`);
  if (data) return { detail: data, synthetic: false };
  return { detail: demoGameDetail, synthetic: true };
}

export interface ReplayLoadResult {
  replay: RoundReplay | null;
  synthetic: boolean;
  unavailableCode?: string;
  unavailableMessage?: string;
}

export async function loadReplay(
  seriesId: string,
  gameId: string,
  roundNo: number,
): Promise<ReplayLoadResult> {
  if (FORCE_DEMO || seriesId === DEMO_SERIES_ID || gameId === DEMO_GAME_ID) {
    return { replay: getDemoReplay(roundNo), synthetic: true };
  }
  try {
    const url = `/api/replay/${encodeURIComponent(seriesId)}/${encodeURIComponent(gameId)}/${encodeURIComponent(String(roundNo))}`;
    const res = await fetch(url);
    if (res.ok) {
      return { replay: (await res.json()) as RoundReplay, synthetic: false };
    }
    if (res.status === 404) {
      let code = "replay_unavailable";
      let message = "2D replay data is not available for this round.";
      try {
        const body = (await res.json()) as { detail?: { code?: string; message?: string } | string };
        if (typeof body.detail === "string") {
          message = body.detail;
        } else if (body.detail && typeof body.detail === "object") {
          code = body.detail.code ?? code;
          message = body.detail.message ?? message;
        }
      } catch {
        // Ignore malformed error JSON.
      }
      return { replay: null, synthetic: false, unavailableCode: code, unavailableMessage: message };
    }
    return { replay: getDemoReplay(roundNo), synthetic: true };
  } catch {
    return { replay: getDemoReplay(roundNo), synthetic: true };
  }
}
