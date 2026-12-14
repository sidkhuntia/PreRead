// SYNTHETIC. Not from GRID. The Patterns table for the public demo, computed in the browser from the same authored
// rounds as every other synthetic screen (demoRounds.ts), so no match service and no real data are involved.
// It follows the rules of src/preread/service/patterns.py: each ability counts once per team round, the comparison is
// every other team (or everyone when no team is chosen), and the game choice narrows only the selected rounds.
import { DEMO_C9_ID, DEMO_CASTS, DEMO_RIVALS_ID, demoRounds } from "./demoRounds";
import type { PatternFilters, PatternResults } from "./components/PatternsTab";

export const DEMO_EVENT = "Demo Split 1 2026 (synthetic)";
const TEAM_NAMES: Record<string, string> = { [DEMO_C9_ID]: "Cloud9 Demo (synthetic)", [DEMO_RIVALS_ID]: "Rivals Demo (synthetic)" };
const MAX_REFS = 3;

interface Sample {
  teamId: string;
  gameId: string;
  seriesId: string;
  roundNo: number;
  /** Distinct "agent/ability" casts by this team in this round, with the first clock time of each. */
  casts: Map<string, { agent: string; ability: string; clockMs: number }>;
}

function samples(side: "attack" | "defense"): Sample[] {
  const out: Sample[] = [];
  for (const r of demoRounds) {
    const teamId = side === "attack" ? r.attackerId : r.defenderId;
    const casts: Sample["casts"] = new Map();
    for (const c of r.casts) {
      if (c.teamId !== teamId) continue;
      const [agent, ability] = labelOf(c.placementId);
      const key = `${agent}/${ability}`;
      if (!casts.has(key)) casts.set(key, { agent, ability, clockMs: c.tMs });
    }
    out.push({ teamId, gameId: r.gameId, seriesId: r.seriesId, roundNo: r.roundNo, casts });
  }
  return out;
}

function labelOf(placementId: number): [string, string] {
  const s = DEMO_CASTS[placementId];
  return [s.agent, s.ability];
}

export function demoPatterns(map: string, side: string, filters: PatternFilters): PatternResults {
  const teams = Object.entries(TEAM_NAMES).map(([id, name]) => ({ id, name }));
  const games = [...new Set(demoRounds.map((r) => r.gameId))].map((id, i) => ({
    id, name: `Game ${i + 1}: Cloud9 Demo vs Rivals Demo (synthetic)`, teams: [DEMO_C9_ID, DEMO_RIVALS_ID], event: DEMO_EVENT,
  }));
  const base: PatternResults = { teams, events: [DEMO_EVENT], games, rows: [] };
  if (map !== "lotus") return base;

  const all = samples(side === "defense" ? "defense" : "attack");
  const inEvents = filters.events.length === 0 || filters.events.includes(DEMO_EVENT);
  const selected = all.filter(
    (s) => inEvents && (!filters.teams.length || filters.teams.includes(s.teamId)) && (!filters.games.length || filters.games.includes(s.gameId)),
  );
  const others = filters.teams.length === 0 ? all : all.filter((s) => inEvents && !filters.teams.includes(s.teamId));

  const tally = new Map<string, { agent: string; ability: string; hits: number; teams: Set<string>; refs: Sample[] }>();
  for (const s of selected) {
    for (const [key, c] of s.casts) {
      const t = tally.get(key) ?? { agent: c.agent, ability: c.ability, hits: 0, teams: new Set<string>(), refs: [] };
      t.hits += 1;
      t.teams.add(s.teamId);
      t.refs.push(s);
      tally.set(key, t);
    }
  }
  const rows = [...tally.entries()].map(([key, t]) => ({
    agent: t.agent,
    ability: t.ability,
    hits: t.hits,
    rounds: selected.length,
    otherHits: others.filter((s) => s.casts.has(key)).length,
    otherRounds: others.length,
    teamCount: t.teams.size,
    refs: t.refs.slice(0, MAX_REFS).map((s) => ({ series: s.seriesId, game: s.gameId, round: s.roundNo, clockMs: s.casts.get(key)!.clockMs })),
  }));
  rows.sort((a, b) => b.hits - a.hits || a.agent.localeCompare(b.agent) || a.ability.localeCompare(b.ability));
  return { ...base, rows: selected.length ? rows : [] };
}
