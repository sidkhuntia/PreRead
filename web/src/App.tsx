import { useEffect, useState } from "react";
import { loadMaps, loadPlacements, loadTeams, type Team } from "./api";
import { type Placement } from "./data";
import { pct, reliability, sentence } from "./format";

const SIDES = ["Attack", "Defense"] as const;

export default function App() {
  const [side, setSide] = useState<(typeof SIDES)[number]>("Attack");
  const [selected, setSelected] = useState<number | null>(null);
  const [maps, setMaps] = useState<string[]>(["lotus"]);
  const [map, setMap] = useState("lotus");
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState("demo");
  const [items, setItems] = useState<Placement[]>([]);
  const [synthetic, setSynthetic] = useState(true);

  useEffect(() => {
    loadMaps().then((m) => { if (m?.length) { setMaps(m); setMap(m.includes("lotus") ? "lotus" : m[0]); } });
  }, []);
  useEffect(() => {
    loadTeams(map).then((t) => { if (t?.length) { setTeams(t); setTeam(t[0].id); } else { setTeams([]); setTeam("demo"); } });
  }, [map]);
  useEffect(() => {
    loadPlacements(team, map, side === "Attack" ? "attack" : "defense").then((r) => {
      setItems(r.placements);
      setSynthetic(r.synthetic);
      setSelected(r.placements[0]?.id ?? null);
    });
  }, [team, map, side]);
  const current = items.find((p) => p.id === selected) ?? null;

  return (
    <div className="app">
      <header className="appbar">
        <h1>PreRead</h1>
        <p className="tagline">What their utility gives away, before the execute.</p>
        {synthetic && (
          <span className="badge" title="All numbers on this screen are made up for layout only">
            Synthetic demo data
          </span>
        )}
      </header>

      <section className="filters" aria-label="Filters">
        <label>
          Team
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            {teams.length === 0 && <option value="demo">Demo opponent</option>}
            {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name} ({tm.games} games)</option>)}
          </select>
        </label>
        <label>
          Map
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            {maps.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
          </select>
        </label>
        <div role="group" aria-label="Side" className="segmented">
          {SIDES.map((s) => (
            <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>
              {s}
            </button>
          ))}
        </div>
      </section>

      <main className="layout">
        <section className="map" aria-label="Map of repeated placements">
          <svg viewBox="0 0 100 100" role="img" aria-label="Map outline with numbered placements">
            <path className="outline" d="M10 20 L45 8 L90 22 L92 70 L60 92 L18 80 Z" />
            {items.map((p, i) => (
              <g key={p.id} onClick={() => setSelected(p.id)} className={p.id === selected ? "pin on" : "pin"}
                 tabIndex={0} role="button" aria-label={`Placement ${i + 1}: ${p.label}`}
                 onKeyDown={(e) => e.key === "Enter" && setSelected(p.id)}>
                <circle cx={p.x} cy={p.y} r={3 + Math.min(p.casts, 12) / 4} />
                <text x={p.x} y={p.y + 1.2} textAnchor="middle">{i + 1}</text>
              </g>
            ))}
          </svg>
          <p className="note">Outline rebuilt from player positions. Marker size shows how many casts.</p>
        </section>

        <section className="list" aria-label="Repeated placements">
          <h2>Rehearsed placements</h2>
          <ul>
            {items.map((p, i) => (
              <li key={p.id}>
                <button className={p.id === selected ? "row on" : "row"} onClick={() => setSelected(p.id)}>
                  <span className="num">{i + 1}</span>
                  <span className="rowtext">
                    <strong>{p.label}</strong>
                    <small>{p.casts} casts, {p.games} games, {reliability(p.games)}</small>
                  </span>
                </button>
              </li>
            ))}
            {items.length === 0 && <li className="empty">No repeated placements on this side.</li>}
          </ul>
        </section>

        <Evidence p={current} />
      </main>
    </div>
  );
}

function Evidence({ p }: { p: Placement | null }) {
  if (!p) return <aside className="evidence"><p className="empty">Select a placement to see the evidence.</p></aside>;
  const rate = p.teamTrials ? p.teamHits / p.teamTrials : null;
  return (
    <aside className="evidence" aria-label="Evidence">
      <h2>{p.label}</h2>
      <p>{sentence(p)}</p>

      <dl className="counts">
        <div><dt>Casts</dt><dd>{p.casts}</dd></div>
        <div><dt>Rounds</dt><dd>{p.rounds}</dd></div>
        <div><dt>Games</dt><dd>{p.games}</dd></div>
      </dl>

      {rate !== null && (
        <div className="compare">
          <h3>This team vs the league</h3>
          <div className="bar" aria-label={`Team ${pct(rate)}, league ${pct(p.leagueRate)}`}>
            <span className="team" style={{ width: pct(rate) }}>Team {pct(rate)}</span>
          </div>
          <div className="bar">
            <span className="league" style={{ width: pct(p.leagueRate) }}>League {pct(p.leagueRate)}</span>
          </div>
        </div>
      )}

      <div className="badges">
        <span className="badge">{reliability(p.games)}</span>
        {p.buyPhase && <span className="badge">Placed before the round</span>}
        <span className="badge">Landing: {p.landing}</span>
        <span className="badge">Cast position only</span>
        {p.visibleFrom && <span className="badge">Visible from {p.visibleFrom}</span>}
      </div>

      <h3>Rounds to watch</h3>
      <ul className="rounds">
        {p.roundRefs.map((r) => (
          <li key={`${r.game}-${r.round}`}>
            <span>{r.game}, round {r.round}</span>
            <span>{r.clock}</span>
          </li>
        ))}
      </ul>
      <button className="primary" disabled title="Needs the VOD sync point (gate 4 is open)">
        Watch rounds
      </button>
    </aside>
  );
}
