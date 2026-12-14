import { useEffect, useMemo, useState } from "react";
import { judgePatterns, type GameCounts } from "../judgePatterns";
import { forceDemo, isJudge, loadGameDetail } from "../api";
import { demoPatterns } from "../demoPatterns";
import type { AgentCatalog } from "../agents";
import { computeSeekForCast, type ReplayTarget } from "../replay";
import { AgentPortrait } from "./AgentAvatar";
import { MultiFilter } from "./MultiFilter";
import "./patterns.css";

export interface Example { series: string; game: string; round: number; clockMs: number }
export interface Pattern {
  agent: string;
  ability: string;
  hits: number;
  rounds: number;
  otherHits: number;
  otherRounds: number;
  teamCount: number;
  refs: Example[];
  exampleGame?: string;
}
export interface PatternResults {
  teams: { id: string; name: string }[];
  events: string[];
  games: GameChoice[];
  rows: Pattern[];
}

export interface GameChoice { id: string; name: string; teams: string[]; event: string }
export interface PatternFilters { teams: string[]; events: string[]; games: string[]; search: string }
export const emptyFilters: PatternFilters = { teams: [], events: [], games: [], search: "" };

export function readFilters(params: URLSearchParams): PatternFilters {
  return { teams: params.getAll("patternTeam"), events: params.getAll("event"),
    games: params.getAll("patternGame"), search: params.get("patternSearch") ?? (params.get("tab") === "replay" ? "" : params.get("ability") ?? "") };
}

export function writeFilters(params: URLSearchParams, filters: PatternFilters) {
  filters.teams.forEach(id => params.append("patternTeam", id));
  filters.events.forEach(name => params.append("event", name));
  filters.games.forEach(id => params.append("patternGame", id));
  if (filters.search) params.set("patternSearch", filters.search);
}

export function patternQuery(map: string, side: string, filters: PatternFilters) {
  const params = new URLSearchParams({ map, side });
  if (isJudge()) return "/api/patterns?" + params;
  filters.teams.forEach(id => params.append("team", id));
  filters.events.forEach(name => params.append("event", name));
  filters.games.forEach(id => params.append("game_id", id));
  return "/api/patterns?" + params;
}

export function matchingGames(games: GameChoice[], { teams, events }: PatternFilters) {
  return games.filter(g => (!teams.length || g.teams.some(id => teams.includes(id))) &&
    (!events.length || events.includes(g.event)));
}

function Rate({ hits, rounds }: { hits: number; rounds: number }) {
  if (!rounds) return <span>No comparison rounds</span>;
  const percent = 100 * hits / rounds;
  return (
    <div className="pattern-rate">
      <strong>{percent > 0 && percent < 0.05 ? "<0.1" : +percent.toFixed(1)}%</strong>
      <span>{hits.toLocaleString()} of {rounds.toLocaleString()} rounds</span>
      <div aria-hidden="true"><span style={{ width: percent + "%" }} /></div>
    </div>
  );
}

export function patternReplay(row: Pattern, ref: Example): ReplayTarget {
  return {
    seriesId: ref.series, gameId: ref.game, roundNo: ref.round,
    seekMs: computeSeekForCast(ref.clockMs), highlightCastMs: ref.clockMs,
    highlightAbility: row.ability, highlightAgent: row.agent,
  };
}

export function usePatterns(map: string, side: string, filters: PatternFilters, enabled: boolean) {
  const [result, setResult] = useState<{ map: string; url: string; data: PatternResults & { buckets?: GameCounts[] } } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = patternQuery(map, side, filters);
  const demo = forceDemo();
  const demoData = useMemo(() => (demo ? demoPatterns(map, side, filters) : null), [demo, map, side, filters]);
  useEffect(() => {
    if (!enabled || demo) return;
    const controller = new AbortController();
    setError(false);
    fetch(url, { signal: controller.signal }).then(async (r) => {
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (!Array.isArray(data?.teams) || !Array.isArray(data.rows) || data.synthetic ||
          (isJudge() ? !Array.isArray(data.buckets) : !Array.isArray(data.events) || !Array.isArray(data.games))) {
        throw new Error("Incomplete Patterns response");
      }
      if (!controller.signal.aborted) setResult({ map, url, data });
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [map, url, attempt, enabled, demo]);

  const pooled = useMemo(() => {
    if (!isJudge() || !result?.data.buckets || result.map !== map) return null;
    return judgePatterns({ teams: result.data.teams, buckets: result.data.buckets }, filters);
  }, [map, result, filters]);
  if (demoData) return { data: demoData, options: demoData, error: false, retry: () => undefined };
  if (pooled) return { data: result?.url === url ? pooled : null, options: pooled, error, retry: () => setAttempt(n => n + 1) };
  const data = result?.url === url ? result.data : null;
  const options = result?.map === map ? result.data : undefined;
  return { data, options, error, retry: () => setAttempt(n => n + 1) };
}

export function PatternControls({ filters, options, onChange }: {
  filters: PatternFilters; options?: PatternResults; onChange: (value: PatternFilters) => void;
}) {
  const games = options?.games ?? [];
  const update = (next: PatternFilters) => {
    const valid = new Set(matchingGames(games, next).map(g => g.id));
    onChange({ ...next, games: next.games.filter(id => valid.has(id)) });
  };
  return (
    <>
      <MultiFilter label="Teams" options={options?.teams ?? []} value={filters.teams}
        onChange={teams => update({ ...filters, teams })} />
      <MultiFilter label="Events" options={(options?.events ?? []).map(name => ({ id: name, name }))} value={filters.events}
        onChange={events => update({ ...filters, events })} />
      <MultiFilter label="Games" options={matchingGames(games, filters)} value={filters.games}
        onChange={games => onChange({ ...filters, games })} />
      <label className="filter-field pattern-search"><span>Agent or ability</span>
        <input type="search" value={filters.search} onChange={e => onChange({ ...filters, search: e.target.value })} placeholder="Search abilities" />
      </label>
      <button type="button" className="btn-link" onClick={() => onChange(emptyFilters)}>Clear filters</button>
    </>
  );
}

export function PatternsTab({ catalog, filters, results, onWatch }: {
  catalog: AgentCatalog; filters: PatternFilters; results: ReturnType<typeof usePatterns>;
  onWatch: (target: ReplayTarget) => void;
}) {
  const { data, error, retry } = results;
  const rows = data?.rows.filter(row => (row.agent + " " + row.ability).toLowerCase().includes(filters.search.trim().toLowerCase()));
  const team = filters.teams.length > 0;
  const judge = isJudge();
  const compare = team || filters.events.length > 0 || filters.games.length > 0;
  return (
    <div className="tab-body patterns">
      <header>
        <h2>Which abilities show up most?</h2>
        <p>We combine the selected rounds and count each ability once per round. The total includes rounds without that agent.</p>
        {filters.games.length > 0 && <p>The comparison includes all games {team ? "for other teams in the selected events" : "across all events"} on this map and side.</p>}
        {forceDemo() ? <small>Synthetic example data: two invented teams, three games. Not from GRID.</small> : <small>Some abilities are missing from the feed.</small>}
        {judge && <p>Judging sample only. Open a scoreboard to inspect a game where the ability appeared.</p>}
      </header>
      {error ? <p role="alert">{judge ? "Patterns could not be loaded." : "Patterns need the local match service."} <button className="btn-link" onClick={retry}>Retry</button></p>
        : !rows ? <p role="status">Counting rounds...</p>
        : !rows.length ? <p role="status">No matching casts. Try another team or event, or clear the filters.</p>
        : <table>
          <thead><tr><th>Ability</th><th>{compare ? "Selected rounds" : "All teams across all events"}</th>
            {compare && <th>{team ? (filters.events.length ? "Other teams in these events" : "All other teams") : "All teams across all events"}</th>}
            {filters.teams.length !== 1 && <th>Teams using it</th>}<th>{judge ? "Example game" : "Example rounds"}</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.agent + "/" + row.ability}>
              <th scope="row"><div><AgentPortrait catalog={catalog} agentName={row.agent} size="sm" />
                <span>{row.ability}<small>{row.agent}</small></span></div></th>
              <td><Rate hits={row.hits} rounds={row.rounds} /></td>
              {compare && <td className="pattern-other"><Rate hits={row.otherHits} rounds={row.otherRounds} /></td>}
              {filters.teams.length !== 1 && <td>{row.teamCount}</td>}
              {judge && <td>{row.exampleGame && <GameLink key={row.exampleGame} game={row.exampleGame} onWatch={onWatch} />}</td>}
              {!judge && <td>{row.refs.map((ref) => (
                <button key={`${ref.series}-${ref.game}-${ref.round}`} className="btn-link" type="button"
                  title={`Game ${ref.game.slice(-4)}, round ${ref.round}`}
                  onClick={() => onWatch(patternReplay(row, ref))}>R{ref.round}</button>
              ))}</td>}
            </tr>
          ))}</tbody>
        </table>}
    </div>
  );
}

/** Open the scoreboard without implying that a specific round contained the ability. */
function GameLink({ game, onWatch }: { game: string; onWatch: (target: ReplayTarget) => void }) {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState<ReplayTarget | null>(null);
  useEffect(() => {
    if (target?.gameId === game) onWatch(target);
  }, [target, game, onWatch]);
  const open = async () => {
    setLoading(true);
    try {
      const { detail } = await loadGameDetail(game);
      if (!detail || detail.summary.gameId !== game || !detail.rounds.length) throw new Error();
      setTarget({ gameId: game, seriesId: detail.summary.seriesId, roundNo: detail.rounds[0].roundNo, linked: true });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  return <button type="button" className="btn-link" disabled={loading} onClick={open}>
    {loading ? "Opening..." : failed ? "Retry scoreboard" : "Open scoreboard"}
  </button>;
}
