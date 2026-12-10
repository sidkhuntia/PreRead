import { demoPlacements, type Placement } from "./data";

export interface Team { id: string; name: string; games: number }

interface ApiRef { series: string; game: string; round: number; clockMs: number }
interface ApiPlacement {
  id: number; ability: string; agent: string; side: "attack" | "defense"; mx: number; my: number;
  casts: number; games: number; rounds: number; buyPhase: boolean; landing: Placement["landing"];
  teamRounds: number; leagueRate: number | null; rounds_refs: ApiRef[];
}

function clock(ms: number): string {
  if (ms < 0) return "Buy phase";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fromApi(a: ApiPlacement): Placement {
  const name = a.ability.replace(/-/g, " ");
  return {
    id: a.id, label: `${a.agent} ${name}`, agent: a.agent, ability: name,
    side: a.side === "attack" ? "Attack" : "Defense", x: a.mx, y: a.my,
    casts: a.casts, games: a.games, rounds: a.rounds, buyPhase: a.buyPhase, landing: a.landing,
    teamHits: a.rounds, teamTrials: a.teamRounds, leagueRate: a.leagueRate ?? 0,
    leadSeconds: null, visibleFrom: null,
    roundRefs: a.rounds_refs.map((r) => ({ game: `Game ${r.game.slice(-4)}`, round: r.round, clock: clock(r.clockMs) })),
  };
}

export async function loadTeams(map: string): Promise<Team[] | null> {
  try {
    const r = await fetch(`/api/teams?map=${encodeURIComponent(map)}`);
    return r.ok ? ((await r.json()) as Team[]) : null;
  } catch {
    return null;
  }
}

export async function loadMaps(): Promise<string[] | null> {
  try {
    const r = await fetch("/api/maps");
    return r.ok ? ((await r.json()) as string[]) : null;
  } catch {
    return null;
  }
}

/** Real placements from the local API, or the labelled synthetic demo when no cache is running. */
export async function loadPlacements(team: string, map: string, side: "attack" | "defense"):
  Promise<{ placements: Placement[]; synthetic: boolean }> {
  try {
    const r = await fetch(`/api/scout?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}&side=${side}`);
    if (r.ok) {
      const body = (await r.json()) as { placements: ApiPlacement[] };
      return { placements: body.placements.map(fromApi), synthetic: false };
    }
  } catch {
    /* fall through to demo */
  }
  return { placements: demoPlacements.filter((p) => p.side.toLowerCase() === side), synthetic: true };
}
