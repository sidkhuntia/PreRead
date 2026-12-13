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
