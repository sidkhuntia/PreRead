import { demoPlacements, type Placement } from "./data";

export interface Team { id: string; name: string; games: number }
export interface League { league: string; years: string[]; teams: number }

interface ApiRef { series: string; game: string; round: number; clockMs: number }
export interface ApiPlacement {
  id: number; ability: string; agent: string; abilityName?: string; agentName?: string; side: "attack" | "defense";
  mx: number; my: number; casts: number; games: number; rounds: number; buyPhase: boolean; landing: Placement["landing"];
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
    side: a.side === "attack" ? "Attack" : "Defense", x: a.mx, y: a.my,
    casts: a.casts, games: a.games, rounds: a.rounds, buyPhase: a.buyPhase, landing: a.landing,
    teamHits: a.rounds, teamTrials: a.teamRounds, leagueRate: a.leagueRate ?? 0,
    interval: a.interval ?? null, distinctive: a.distinctive ?? true,
    leadSeconds: null, visibleFrom: null,
    roundRefs: a.rounds_refs.map((r) => ({ game: `Game ${r.game.slice(-4)}`, round: r.round, clock: clock(r.clockMs) })),
  };
}

async function getJson<T>(url: string): Promise<T | null> {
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
export const loadMapShape = async (map: string) => (await getJson<{ path: string }>(`/api/mapshape?map=${encodeURIComponent(map)}`))?.path ?? null;

/** Real placements from the local API, or the labelled synthetic demo when no cache is running. */
export async function loadPlacements(team: string, map: string, side: "attack" | "defense"):
  Promise<{ placements: Placement[]; synthetic: boolean }> {
  const body = await getJson<{ placements: ApiPlacement[] }>(
    `/api/scout?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}&side=${side}`);
  if (body) return { placements: body.placements.map(fromApi), synthetic: false };
  return { placements: demoPlacements.filter((p) => p.side.toLowerCase() === side), synthetic: true };
}
