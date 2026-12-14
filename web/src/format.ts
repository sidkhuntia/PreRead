import type { Placement, Reliability } from "./data";

export function gamesLabel(n: number): string {
  return `${n} ${n === 1 ? "game" : "games"}`;
}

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
  const used = `Used in ${p.teamHits} of ${p.teamTrials} rounds on this map and side${ci}`;
  const versus = p.leagueRate === null ? ", with no other-team comparison available." : `, against ${pct(p.leagueRate)} of rounds for other teams.`;
  return `${base} ${used}${versus}${lead}`;
}

/** Round clock for a cast: negative means the buy phase before the barrier drops. */
export function clockLabel(ms: number): string {
  if (ms < 0) return "Buy phase";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
