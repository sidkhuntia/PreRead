import type { GameChoice, Pattern, PatternFilters, PatternResults } from "./components/PatternsTab";

/** One team on one side of an exported game. No individual casts or round data. */
export interface GameCounts {
  gameId: string;
  team: string;
  event: string;
  name: string;
  rounds: number;
  counts: [string, string, number][];
}

export interface JudgePatterns {
  teams: PatternResults["teams"];
  buckets: GameCounts[];
}

/** A game contributes at most one count per team/side. Pool counts before computing rates. */
export function judgePatterns(source: JudgePatterns, filters: PatternFilters): PatternResults {
  const games = new Map<string, GameChoice>();
  const events = new Set<string>();
  const selected = new Map<string, { row: Pattern; teams: Set<string> }>();
  const other = new Map<string, number>();
  let rounds = 0;
  let otherRounds = 0;
  for (const bucket of source.buckets) {
    const { gameId, team, event, name } = bucket;
    if (event) events.add(event);
    const game = games.get(gameId) ?? { id: gameId, name, event, teams: [] as string[] };
    game.teams.push(team);
    games.set(gameId, game);

    const inEvent = !filters.events.length || filters.events.includes(event);
    const inTeam = filters.teams.includes(team);
    const include = inEvent && (!filters.teams.length || inTeam) &&
      (!filters.games.length || filters.games.includes(gameId));
    const compare = !filters.teams.length || (inEvent && !inTeam);
    if (include) rounds += bucket.rounds;
    if (compare) otherRounds += bucket.rounds;
    for (const [agent, ability, hits] of bucket.counts) {
      const key = JSON.stringify([agent, ability]);
      if (compare) other.set(key, (other.get(key) ?? 0) + hits);
      if (!include) continue;
      const entry = selected.get(key) ?? {
        teams: new Set<string>(),
        row: { agent, ability, hits: 0, rounds: 0, otherHits: 0, otherRounds: 0, teamCount: 0, refs: [], exampleGame: gameId },
      };
      entry.teams.add(team);
      entry.row.hits += hits;
      selected.set(key, entry);
    }
  }
  const rows = Array.from(selected, ([key, { row, teams }]) => ({
    ...row, rounds, otherRounds, teamCount: teams.size, otherHits: other.get(key) ?? 0,
  }));
  rows.sort((a, b) => b.hits - a.hits || a.agent.localeCompare(b.agent) || a.ability.localeCompare(b.ability));
  return { teams: source.teams, games: [...games.values()], events: [...events].sort(), rows };
}
