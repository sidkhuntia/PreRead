import {
  demoInterpret, demoLeagues, demoMaps, demoMirror, demoPlacementsFor, demoRadar, demoTeams, demoWindows,
  type BaselineRounds, type HeldOut, type LaterSupport, type Placement, type RoundRef, type SequenceEvidence,
} from "./data";
import { demoGameDetailFor, demoGames, demoReplayProblem, getDemoReplay, isDemoId } from "./demoReplay";
import { clockLabel } from "./format";
import type { GameDetail, GameSummary, RoundReplay } from "./replay";

export interface Team { id: string; name: string; games: number }
export interface League { league: string; years: string[]; teams: number }

interface ApiRef { series: string; game: string; round: number; clockMs: number }
interface ApiHeldOut { hits: number; rounds: number; games: number }
interface ApiSequence {
  label: string; hits: number; rounds: number; site: number; teamRate?: number | null; validated?: boolean | null;
  adjustedP?: number | null; later?: ApiHeldOut | null; members?: number[];
  benchmark?: SequenceEvidence["benchmark"];
  roundRefs?: ApiRef[]; rounds_refs?: ApiRef[];
}
export interface ApiPlacement {
  id: number; ability: string; agent: string; abilityName?: string; agentName?: string; side: "attack" | "defense";
  x?: number; y?: number; mx: number; my: number; aim?: [number, number, number] | null; casts: number; games: number; rounds: number; buyPhase: boolean; landing: Placement["landing"];
  teamRounds: number; leagueRate: number | null; teamRate?: number | null; interval?: [number, number] | null;
  distinctive?: boolean; lowRateSource?: boolean; rounds_refs: ApiRef[];
  /** Optional evidence fields; older snapshots do not carry them. */
  peerRate?: number | null; eligibleRate?: number | null; heldOut?: ApiHeldOut | null; sequence?: ApiSequence | ApiSequence[] | null;
  baselineRounds?: { league?: number | null; eligible?: number | null; peer?: number | null } | null;
  laterCheck?: Placement["laterCheck"];
  repeated?: boolean | null;
  unobservedRounds?: number;
  earlier?: { rounds: number; teamRounds: number; sampleGames: number; strictestRate?: number | null } | null;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** A fraction in 0..1, else null. Anything else is treated as "not provided". */
export const fraction = (v: unknown): number | null => (isNum(v) && v >= 0 && v <= 1 ? v : null);
const count = (v: unknown): number | null => (isNum(v) && v >= 0 ? Math.round(v) : null);

function mapRefs(list: ApiRef[] | undefined | null): RoundRef[] {
  return (Array.isArray(list) ? list : []).map((r) => {
    const gameLabel = `Game ${String(r.game).slice(-4)}`;
    return { game: gameLabel, gameLabel, seriesId: r.series, gameId: r.game, round: r.round, clockMs: r.clockMs, clock: clockLabel(r.clockMs) };
  });
}

export function parseHeldOut(v: unknown): HeldOut | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const hits = count(o.hits), rounds = count(o.rounds), games = count(o.games);
  if (hits === null || rounds === null || games === null || hits > rounds) return null;
  return { hits, rounds, games };
}

/** Later-games support of a chain has the same shape as the held-out counts of a setup. */
export const parseLater = (v: unknown): LaterSupport | null => parseHeldOut(v);

/** Rounds behind each baseline. A missing or malformed entry stays null; it is never replaced by zero. */
export function parseBaselineRounds(v: unknown): BaselineRounds | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return { league: count(o.league), eligible: count(o.eligible), peer: count(o.peer) };
}

/** The backend's verdict: true or false as sent, anything else (null, missing, odd types) means not checked. */
export const parseVerdict = (v: unknown): boolean | null => (v === true ? true : v === false ? false : null);

const verdictRank = (v: boolean | null): number => (v === true ? 2 : v === null ? 1 : 0);

/** One sequence object (an array is accepted too; the best supported entry wins). */
export function parseSequence(v: unknown): SequenceEvidence | null {
  const list = Array.isArray(v) ? v : v ? [v] : [];
  const out: SequenceEvidence[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Partial<ApiSequence>;
    const hits = count(o.hits), rounds = count(o.rounds);
    if (typeof o.label !== "string" || !o.label || hits === null || rounds === null || rounds === 0 || hits > rounds || !isNum(o.site)) continue;
    const b = o.benchmark;
    const restHits = count(b?.hits), restRounds = count(b?.rounds);
    out.push({
      benchmark: b && restHits !== null && restRounds !== null && restHits <= restRounds && b.smoothed === true
        ? { rate: fraction(b.rate), hits: restHits, rounds: restRounds, smoothed: true } : null,
      label: o.label, hits, rounds, site: o.site, teamRate: fraction(o.teamRate), validated: parseVerdict(o.validated),
      adjustedP: fraction(o.adjustedP), later: parseLater(o.later),
      members: (Array.isArray(o.members) ? o.members : []).filter((m): m is number => isNum(m)),
      roundRefs: mapRefs(o.roundRefs ?? o.rounds_refs),
    });
  }
  out.sort((a, b) => verdictRank(b.validated) - verdictRank(a.validated) || b.hits / b.rounds - a.hits / a.rounds || b.rounds - a.rounds);
  return out[0] ?? null;
}

function parseLaterCheck(check: ApiPlacement["laterCheck"]): Placement["laterCheck"] {
  if (!check || typeof check !== "object") return null;
  const { cohort, laterInterval } = check;
  const [low, high] = Array.isArray(laterInterval) && laterInterval.length === 2 ? laterInterval.map(fraction) : [];
  return {
    cohort: cohort === "league" || cohort === "eligible" || cohort === "peer" ? cohort : null,
    benchmark: fraction(check.benchmark),
    benchmarkRounds: count(check.benchmarkRounds),
    laterInterval: low != null && high != null && low <= high ? [low, high] : null,
    earlierSample: parseHeldOut(check.earlierSample),
  };
}

export function fromApi(a: ApiPlacement): Placement {
  const ability = a.abilityName ?? a.ability.replace(/-/g, " ");
  const agent = a.agentName ?? a.agent;
  return {
    id: a.id, label: `${agent} ${ability}`, agent, ability, agentSlug: a.agent, abilitySlug: a.ability,
    side: a.side === "attack" ? "Attack" : "Defense", x: a.mx, y: a.my, gx: a.x ?? null, gy: a.y ?? null, aim: a.aim ?? null,
    casts: a.casts, games: a.games, rounds: a.rounds, buyPhase: a.buyPhase, landing: a.landing,
    teamHits: a.rounds, teamTrials: a.teamRounds, leagueRate: fraction(a.leagueRate),
    interval: a.interval ?? null, distinctive: a.distinctive ?? true, lowRate: a.lowRateSource ?? false,
    leadSeconds: null, visibleFrom: null,
    roundRefs: mapRefs(a.rounds_refs),
    peerRate: fraction(a.peerRate), eligibleRate: fraction(a.eligibleRate),
    baselineRounds: parseBaselineRounds(a.baselineRounds), heldOut: parseHeldOut(a.heldOut), repeated: parseVerdict(a.repeated),
    earlierSample: a.earlier ? parseHeldOut({
      hits: a.earlier.rounds, rounds: a.earlier.teamRounds, games: a.earlier.sampleGames,
    }) : null,
    laterCheck: parseLaterCheck(a.laterCheck),
    earlierBenchmark: fraction(a.earlier?.strictestRate),
    unobservedRounds: count(a.unobservedRounds),
    sequence: parseSequence(a.sequence),
  };
}

/**
 * Build modes (read at call time so tests can switch them):
 * - VITE_DEMO=1: no API, labelled synthetic data everywhere.
 * - VITE_JUDGE=1: judges' build. Real snapshots only. Any missing, unreachable, malformed or synthetic
 *   response throws a SnapshotError that the UI shows. There is no synthetic fallback, replay included.
 *   It wins over VITE_DEMO so a mixed-up build can never show invented numbers to judges.
 */
export const isJudge = (): boolean => import.meta.env.VITE_JUDGE === "1";
// A local data session keeps replays enabled but must never substitute demo matches.
const realOnly = (): boolean => isJudge() || import.meta.env.VITE_REAL_ONLY === "1";
export const forceDemo = (): boolean => !realOnly() && import.meta.env.VITE_DEMO === "1";
/** The judges' snapshot has scoreboards and round results but no replay frames, so nothing may link to or request one. */
export const replaysAvailable = (): boolean => !isJudge();

export type SnapshotFailure = "network" | "missing" | "auth" | "server" | "invalid" | "synthetic" | "demo-id";

/** A snapshot the judge build could not get. `what` is plain language, `url` the request that failed. */
export class SnapshotError extends Error {
  readonly what: string;
  readonly url: string;
  readonly failure: SnapshotFailure;
  readonly status: number | null;
  constructor(what: string, url: string, failure: SnapshotFailure, status: number | null = null) {
    super(snapshotMessage(what, failure, status));
    this.name = "SnapshotError";
    this.what = what;
    this.url = url;
    this.failure = failure;
    this.status = status;
  }
}

function snapshotMessage(what: string, failure: SnapshotFailure, status: number | null): string {
  if (!isJudge() && realOnly()) return `${what} could not be loaded from the local match service. No demo data was substituted.`;
  switch (failure) {
    case "missing":
      return `${what}: no snapshot was exported for this selection (HTTP ${status ?? 404}). Nothing is generated or substituted in the judges' build.`;
    case "network":
      return `${what}: the snapshot server could not be reached. Check the connection and try again.`;
    case "auth":
      return `${what}: access was refused (HTTP ${status}). Reload the page and sign in with the judge credentials.`;
    case "server":
      return `${what}: the snapshot server failed (HTTP ${status}). Try again in a moment.`;
    case "synthetic":
      return `${what}: the response is marked synthetic, which the judges' build refuses to show.`;
    case "demo-id":
      return `${what}: this link points to synthetic demo data, which the judges' build does not serve.`;
    default:
      return `${what}: the response was not valid snapshot JSON, so it is treated as missing.`;
  }
}

export const isSnapshotError = (e: unknown): e is SnapshotError => e instanceof SnapshotError;

async function fetchSnapshot<T>(url: string, what: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new SnapshotError(what, url, "network");
  }
  if (!res.ok) {
    const failure = res.status === 404 ? "missing" : res.status === 401 || res.status === 403 ? "auth" : res.status >= 500 ? "server" : "invalid";
    throw new SnapshotError(what, url, failure, res.status);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new SnapshotError(what, url, "invalid", res.status);
  }
  if (body === null || typeof body !== "object") throw new SnapshotError(what, url, "invalid", res.status);
  if ((body as { synthetic?: unknown }).synthetic === true) throw new SnapshotError(what, url, "synthetic", res.status);
  return body as T;
}

/** Best-effort JSON for the local and demo builds; judge builds throw instead of returning null. */
async function getJson<T>(url: string, what = "Data"): Promise<T | null> {
  if (realOnly()) return fetchSnapshot<T>(url, what);
  if (forceDemo()) return null;
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export const loadTeams = async (map: string, league?: string, year?: string): Promise<Team[]> => {
  const q = new URLSearchParams({ map });
  if (league) q.set("league", league);
  if (year) q.set("year", year);
  return (await getJson<Team[]>(`/api/teams?${q}`, "Team list")) ?? demoTeams;
};
export const loadLeagues = async (): Promise<League[]> => (await getJson<League[]>("/api/leagues", "League list")) ?? demoLeagues;
export const loadMaps = async (): Promise<string[]> => (await getJson<string[]>("/api/maps", "Map list")) ?? demoMaps;

/** Real placements from the API, or the labelled synthetic demo when no cache is running (never in judge builds). */
export async function loadPlacements(team: string, map: string, side: "attack" | "defense"):
  Promise<{ placements: Placement[]; synthetic: boolean }> {
  const url = `/api/scout?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}&side=${side}`;
  const body = await getJson<{ placements: ApiPlacement[] }>(url, "Placements");
  if (body) {
    if (!Array.isArray(body.placements)) {
      if (realOnly()) throw new SnapshotError("Placements", url, "invalid");
    } else {
      try {
        return { placements: body.placements.map(fromApi), synthetic: false };
      } catch {
        if (realOnly()) throw new SnapshotError("Placements", url, "invalid");
      }
    }
  }
  return { placements: demoPlacementsFor(team, side), synthetic: true };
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
  getJson<Interpret>(`/api/interpret?map=${encodeURIComponent(map)}${team && !isDemoId(team) && team !== "demo" ? `&team=${encodeURIComponent(team)}` : ""}`, "Pre-site window");

export interface WindowOpt { id: string; games: number; first: string }
export interface WindowCount { rounds: number; games: number; casts: number; teamRounds: number; rate: number | null; interval: [number, number] | null }
export interface RadarItem {
  ability: string; agent: string; abilityName: string; agentName: string; status: "new" | "dropped" | "more" | "less" | "kept";
  x?: number; y?: number; mx: number; my: number; aim?: [number, number, number] | null; ref: WindowCount; cur: WindowCount; thin: boolean;
}
export interface WindowInfo { rounds: number; games: number; thin: boolean }
export interface Radar { synthetic?: boolean; lowRate?: boolean; reference: WindowInfo; current: WindowInfo; tooThin: boolean; items: RadarItem[]; reason?: string }
export const loadWindows = async (team: string, map: string) =>
  (await getJson<WindowOpt[]>(`/api/windows?team=${encodeURIComponent(team)}&map=${encodeURIComponent(map)}`, "Split list")) ?? demoWindows;
export const loadRadar = async (team: string, map: string, side: string, ref: string, cur: string) =>
  (await getJson<Radar>(`/api/radar?${new URLSearchParams({ team, map, side, ref, cur })}`, "Change radar")) ?? demoRadar;

export interface MirrorTeam { id: string; name: string; games: number; lowRate: boolean }
export const loadMirror = async () => (await getJson<MirrorTeam[]>("/api/mirror", "Cloud9 roster list")) ?? demoMirror;

export async function loadGames(opts: { map?: string; team?: string; limit?: number } = {}): Promise<{
  games: GameSummary[];
  synthetic: boolean;
}> {
  const q = new URLSearchParams();
  if (opts.map) q.set("map", opts.map);
  if (opts.team && opts.team !== "demo") q.set("team", opts.team);
  if (opts.limit) q.set("limit", String(opts.limit));
  const qs = q.toString();
  const data = await getJson<GameSummary[]>(`/api/games${qs ? `?${qs}` : ""}`, "Game list");
  if (data) {
    if (!Array.isArray(data)) throw new SnapshotError("Game list", "/api/games", "invalid");
    return { games: data, synthetic: false };
  }
  return { games: demoGames, synthetic: true };
}

export async function loadGameDetail(gameId: string): Promise<{
  detail: GameDetail | null;
  synthetic: boolean;
}> {
  const url = `/api/games/${encodeURIComponent(gameId)}`;
  if (realOnly() && isDemoId(gameId)) throw new SnapshotError("Game scoreboard", url, "demo-id");
  if (forceDemo() || isDemoId(gameId)) {
    return { detail: demoGameDetailFor(gameId), synthetic: true };
  }
  const data = await getJson<GameDetail>(url, "Game scoreboard");
  if (data) return { detail: data, synthetic: false };
  // The service is not running and the id is not a synthetic game: there is no scoreboard, and none is made up.
  return { detail: null, synthetic: false };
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
  const url = `/api/replay/${encodeURIComponent(seriesId)}/${encodeURIComponent(gameId)}/${encodeURIComponent(String(roundNo))}`;
  const what = "2D replay";
  /** Serves the synthetic round only for an exact synthetic (series, game, round); anything else is reported, not swapped or clamped. */
  const demo = (): ReplayLoadResult => {
    const problem = demoReplayProblem(seriesId, gameId, roundNo);
    if (problem) return { replay: null, synthetic: true, unavailableCode: "demo_replay_invalid", unavailableMessage: problem };
    return { replay: getDemoReplay(roundNo, gameId), synthetic: true };
  };
  /** A real-looking id with no service to ask: say so instead of showing a synthetic game in its place. */
  const unreachable = (): ReplayLoadResult =>
    forceDemo() || isDemoId(seriesId) || isDemoId(gameId)
      ? demo()
      : { replay: null, synthetic: false, unavailableCode: "replay_unreachable", unavailableMessage: "The replay service could not be reached, so this round cannot be shown." };
  if (realOnly() && (isDemoId(seriesId) || isDemoId(gameId))) throw new SnapshotError(what, url, "demo-id");
  if (forceDemo() || isDemoId(seriesId) || isDemoId(gameId)) return demo();
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    if (realOnly()) throw new SnapshotError(what, url, "network");
    return unreachable();
  }
  if (res.ok) {
    let body: RoundReplay | null = null;
    try {
      body = (await res.json()) as RoundReplay;
    } catch {
      body = null;
    }
    if (body && Array.isArray(body.frames) && Array.isArray(body.players)) {
      if (body.synthetic === true && realOnly()) throw new SnapshotError(what, url, "synthetic", res.status);
      return { replay: body, synthetic: false };
    }
    if (realOnly()) throw new SnapshotError(what, url, "invalid", res.status);
    return unreachable();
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
  if (realOnly()) {
    const failure = res.status === 401 || res.status === 403 ? "auth" : res.status >= 500 ? "server" : "invalid";
    throw new SnapshotError(what, url, failure, res.status);
  }
  return unreachable();
}
