import type { Placement, Reliability } from "./data";

export function reliability(games: number): Reliability {
  if (games >= 3) return "reliable";
  if (games === 2) return "early signal";
  return "not enough";
}

export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** Counts first, then the league comparison, in plain words. */
export function sentence(p: Placement): string {
  const base = `${p.agent} ${p.ability} from the same spot: ${p.casts} casts in ${p.rounds} rounds across ${p.games} games.`;
  if (!p.teamTrials) return base;
  const ci = p.interval ? ` (${pct(p.interval[0])} to ${pct(p.interval[1])})` : "";
  const lead = p.leadSeconds ? ` It shows about ${p.leadSeconds} seconds before the execute.` : "";
  return `${base} Used in ${p.teamHits} of ${p.teamTrials} rounds on this map and side${ci}, against ${pct(p.leagueRate)} of rounds for other teams.${lead}`;
}
