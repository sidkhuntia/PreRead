import type { League } from "./api";

export interface LeagueYear {
  league: string;
  year: string;
}

/**
 * Keep the wanted league and season when the server offers them, else fall back to what it does offer. The judges'
 * snapshot only has the leagues named in its selection (deploy/option-b/selection.toml), so a hard-coded default
 * would open on an empty team list. `leagues` is in the server's order, largest first.
 */
export function pickLeagueYear(leagues: League[], want: LeagueYear): LeagueYear {
  const hit = leagues.find((l) => l.league === want.league);
  if (hit && hit.years.includes(want.year)) return want;
  if (hit && hit.years.length > 0) return { league: hit.league, year: hit.years[0] };
  const first = leagues.find((l) => l.years.length > 0);
  return first ? { league: first.league, year: first.years[0] } : want;
}

export type Mode = "scout" | "mirror";
export type Tab = "brief" | "scout" | "patterns" | "window" | "radar" | "replay";
export type Side = "Attack" | "Defense";

/** What a fresh visit opens on: Cloud9 Game Changers, Lotus, attack, in the opponent Brief (the Audit in mirror mode). */
export const DEFAULT_MAP = "lotus";
const TABS: readonly Tab[] = ["brief", "scout", "patterns", "window", "radar", "replay"];

export interface InitialView {
  mode: Mode;
  tab: Tab;
  side: Side;
  map: string;
  /** Empty when the link names no team; the team list then decides (see pickMirrorTeam, pickOpponent). */
  team: string;
}

/**
 * Read the view from a query string. Every key is optional and only an explicit key changes its default, so
 * `?mode=mirror` alone opens the Audit on Lotus attack. Old links stay valid: `tab=window` still opens the
 * before-site-hits view even though it is no longer a main tab. An unknown tab falls back to the Brief.
 */
export function parseInitialView(search: string, opts: { patterns?: boolean } = {}): InitialView {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }
  const tab = params.get("tab");
  const mode: Mode = params.get("mode") === "mirror" ? "mirror" : "scout";
  // Patterns reads the local match service, so a link to it only opens where it exists and only in scout mode.
  const patternsOk = opts.patterns === true && mode === "scout";
  return {
    mode,
    tab: TABS.find((t) => t === tab && (t !== "patterns" || patternsOk)) ?? "brief",
    side: params.get("side") === "defense" ? "Defense" : "Attack",
    map: params.get("map") || DEFAULT_MAP,
    team: params.get("team") || "",
  };
}

interface NamedTeam {
  id: string;
  name: string;
}

const isCloud9 = (t: NamedTeam) => t.name.trim().toLowerCase().startsWith("cloud9");
const isGameChangers = (t: NamedTeam) => /\b(gc|game changers)\b/i.test(t.name);

/**
 * The team a mirror visit should open on. A team named in the link wins when it is on offer. Otherwise prefer the
 * Cloud9 Game Changers roster, because the worked example is on that team and the list is sorted by games played,
 * which can put the VCT roster first. Last resort is the first team on offer.
 */
export function pickMirrorTeam(teams: NamedTeam[], wanted: string): string {
  if (wanted && teams.some((t) => t.id === wanted)) return wanted;
  const gc = teams.find((t) => isCloud9(t) && isGameChangers(t));
  return (gc ?? teams[0])?.id ?? "";
}

/** Same idea for opponent scouting: keep a wanted team, else the first team that is not Cloud9. */
export function pickOpponent(teams: NamedTeam[], wanted: string): string {
  if (wanted && teams.some((t) => t.id === wanted)) return wanted;
  const other = teams.find((t) => !isCloud9(t));
  return (other ?? teams[0])?.id ?? "";
}

export interface ViewState {
  mode: Mode;
  tab: Tab;
  map: string;
  side: Side;
  team: string;
  replay?: {
    seriesId: string;
    gameId: string;
    roundNo: number;
    seekMs?: number | null;
    highlightAbility?: string | null;
    highlightAgent?: string | null;
    highlightCastMs?: number | null;
  } | null;
}

/** A name as the replay matches it (lower case, dashes for spaces), or null when it would not survive reading back. */
function linkSlug(value?: string | null): string | null {
  const slug = (value ?? "").trim().toLowerCase().replace(/\s+/g, "-");
  return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(slug) ? slug : null;
}

/** The query string for the current view, so a reload or a shared link returns to the same place. */
export function buildViewSearch(v: ViewState): string {
  const params = new URLSearchParams();
  params.set("mode", v.mode);
  params.set("tab", v.tab);
  params.set("map", v.map);
  params.set("side", v.side.toLowerCase());
  if (v.team && !v.team.startsWith("demo")) params.set("team", v.team);
  if (v.tab === "replay" && v.replay) {
    params.set("series", v.replay.seriesId);
    params.set("game", v.replay.gameId);
    params.set("round", String(v.replay.roundNo));
    if (v.replay.seekMs != null && Number.isFinite(v.replay.seekMs)) params.set("t", String(Math.round(v.replay.seekMs)));
    // Only the identity of the scouted cast travels in the link, so a reopened link marks the same cast. No stats.
    const ability = linkSlug(v.replay.highlightAbility);
    if (ability) {
      params.set("ability", ability);
      const agent = linkSlug(v.replay.highlightAgent);
      if (agent) params.set("agent", agent);
      if (v.replay.highlightCastMs != null && Number.isFinite(v.replay.highlightCastMs)) params.set("cast", String(Math.round(v.replay.highlightCastMs)));
    }
  }
  return params.toString();
}
