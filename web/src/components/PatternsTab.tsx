import { useEffect, useState } from "react";
import type { AgentCatalog } from "../agents";
import { computeSeekForCast, type ReplayTarget } from "../replay";
import { AgentPortrait } from "./AgentAvatar";
import "./patterns.css";

interface Example { series: string; game: string; round: number; clockMs: number }
interface Pattern {
  agent: string;
  ability: string;
  hits: number;
  rounds: number;
  otherHits: number;
  otherRounds: number;
  teamCount: number;
  refs: Example[];
}
interface Results {
  teams: { id: string; name: string }[];
  events: string[];
  rows: Pattern[];
}

export function patternQuery(map: string, side: string, team: string, event: string) {
  const params = new URLSearchParams({ map, side });
  if (team) params.set("team", team);
  if (event) params.set("event", event);
  return "/api/patterns?" + params;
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

export function PatternsTab({ map, side, catalog, team, event, onTeam, onEvent, onWatch }: {
  map: string; side: string; catalog: AgentCatalog;
  team: string; event: string;
  onTeam: (value: string) => void; onEvent: (value: string) => void;
  onWatch: (target: ReplayTarget) => void;
}) {
  const [result, setResult] = useState<{ url: string; data: Results } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const url = patternQuery(map, side, team, event);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    fetch(url, { signal: controller.signal }).then(async (r) => {
      if (!r.ok) throw new Error();
      const data: Results = await r.json();
      if (![data.rows, data.teams, data.events].every(Array.isArray)) throw new Error();
      if (!controller.signal.aborted) setResult({ url, data });
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [url, attempt]);

  const data = result?.url === url ? result.data : null;
  const rows = data?.rows.filter((row) => (row.agent + " " + row.ability).toLowerCase().includes(search.trim().toLowerCase()));
  const compare = Boolean(team || event);
  return (
    <div className="tab-body patterns">
      <header>
        <h2>Which abilities show up most?</h2>
        <p>Each recorded ability counts once per round, from any location. Rates include rounds without that agent. Some abilities are missing from the feed.</p>
      </header>
      <div className="pattern-filters">
        <label className="filter-field"><span>Team</span>
          <select value={team} onChange={(e) => onTeam(e.target.value)}>
            <option value="">All teams</option>
            {result?.data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="filter-field"><span>Tournament event</span>
          <select value={event} onChange={(e) => onEvent(e.target.value)}>
            <option value="">All events</option>
            {result?.data.events.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="filter-field"><span>Agent or ability</span>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search abilities" />
        </label>
        <button type="button" className="btn-link" onClick={() => { onTeam(""); onEvent(""); setSearch(""); }}>Clear filters</button>
      </div>
      {error ? <p role="alert">Patterns need the local match service. <button className="btn-link" onClick={() => setAttempt(attempt + 1)}>Retry</button></p>
        : !rows ? <p role="status">Counting rounds...</p>
        : !rows.length ? <p role="status">No matching casts. Try another team or event, or clear the filters.</p>
        : <table>
          <thead><tr><th>Ability</th><th>{compare ? "Selected rounds" : "All teams across all events"}</th>
            {compare && <th>{team ? "Other teams in these events" : "All teams across all events"}</th>}
            {!team && <th>Teams using it</th>}<th>Example rounds</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.agent + "/" + row.ability}>
              <th scope="row"><div><AgentPortrait catalog={catalog} agentName={row.agent} size="sm" />
                <span>{row.ability}<small>{row.agent}</small></span></div></th>
              <td><Rate hits={row.hits} rounds={row.rounds} /></td>
              {compare && <td className="pattern-other"><Rate hits={row.otherHits} rounds={row.otherRounds} /></td>}
              {!team && <td>{row.teamCount}</td>}
              <td>{row.refs.map((ref) => (
                <button key={`${ref.series}-${ref.game}-${ref.round}`} className="btn-link" type="button"
                  title={`Game ${ref.game.slice(-4)}, round ${ref.round}`}
                  onClick={() => onWatch(patternReplay(row, ref))}>R{ref.round}</button>
              ))}</td>
            </tr>
          ))}</tbody>
        </table>}
    </div>
  );
}
