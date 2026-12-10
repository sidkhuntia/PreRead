import { useEffect, useState } from "react";
import { loadLeagues, loadMapShape, loadMaps, loadMirror, loadPlacements, loadTeams, type League, type MirrorTeam, type Team } from "./api";
import { type Placement } from "./data";
import { pct, reliability, sentence } from "./format";
import { InterpretTab } from "./components/InterpretTab";
import { RadarTab } from "./components/RadarTab";
import { MapView } from "./components/MapView";

type Tab = "scout" | "window" | "radar";
const TABS: { id: Tab; label: string }[] = [
  { id: "scout", label: "Rehearsed placements" },
  { id: "window", label: "Last 10 to 20 seconds" },
  { id: "radar", label: "Change Radar" },
];
type Mode = "scout" | "mirror";
const SIDES = ["Attack", "Defense"] as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function App() {
  const [side, setSide] = useState<(typeof SIDES)[number]>("Attack");
  const [selected, setSelected] = useState<number | null>(null);
  const [maps, setMaps] = useState<string[]>(["lotus"]);
  const [map, setMap] = useState("lotus");
  const [leagues, setLeagues] = useState<League[]>([]);
  const [league, setLeague] = useState("Game Changers NA");
  const [year, setYear] = useState("2026");
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState("demo");
  const [items, setItems] = useState<Placement[]>([]);
  const [synthetic, setSynthetic] = useState(true);
  const [outline, setOutline] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("scout");
  const [mirror, setMirror] = useState<MirrorTeam[]>([]);
  const [tab, setTab] = useState<Tab>("scout");
  const [onlyDistinct, setOnlyDistinct] = useState(true);

  useEffect(() => {
    loadMaps().then((m) => { if (m?.length) { setMaps(m); setMap(m.includes("lotus") ? "lotus" : m[0]); } });
    loadLeagues().then((l) => { if (l?.length) setLeagues(l); });
    loadMirror().then((m) => { if (m?.length) setMirror(m); });
  }, []);
  useEffect(() => { loadMapShape(map).then(setOutline); }, [map]);
  useEffect(() => {
    if (mode === "mirror") {
      const own = mirror.filter((m) => m.games > 0);
      setTeams(own.map((m) => ({ id: m.id, name: m.name, games: m.games })));
      setTeam((cur) => (own.some((m) => m.id === cur) ? cur : own[0]?.id ?? "demo"));
      return;
    }
    loadTeams(map, league, year).then((t) => {
      if (t?.length) { setTeams(t); setTeam((cur) => (t.some((x) => x.id === cur) ? cur : t[0].id)); }
      else { setTeams([]); setTeam("demo"); }
    });
  }, [map, league, year, mode, mirror]);
  useEffect(() => {
    loadPlacements(team, map, side === "Attack" ? "attack" : "defense").then((r) => {
      setItems(r.placements);
      setSynthetic(r.synthetic);
      setSelected(null);
    });
  }, [team, map, side]);

  const shown = onlyDistinct ? items.filter((p) => p.distinctive) : items;
  const current = shown.find((p) => p.id === selected) ?? shown[0] ?? null;
  const lowRate = mode === "mirror" && !!mirror.find((m) => m.id === team)?.lowRate;
  const years = leagues.find((l) => l.league === league)?.years ?? [year];

  return (
    <div className="app">
      <header className="appbar">
        <h1>PreRead</h1>
        <p className="tagline">{mode === "mirror" ? "What opponents can read about you." : "What their utility gives away, before the execute."}</p>
        <div role="group" aria-label="Mode" className="segmented mode">
          <button aria-pressed={mode === "scout"} onClick={() => setMode("scout")}>Scout an opponent</button>
          <button aria-pressed={mode === "mirror"} onClick={() => setMode("mirror")}>Mirror on Cloud9</button>
        </div>
        {synthetic && (
          <span className="badge" title="All numbers on this screen are made up for layout only">
            Synthetic demo data
          </span>
        )}
      </header>

      <section className="filters" aria-label="Filters">
        {mode === "scout" && <><label>
          League
          <select value={league} onChange={(e) => { setLeague(e.target.value); setYear(leagues.find((l) => l.league === e.target.value)?.years[0] ?? year); }}>
            {leagues.length === 0 && <option>{league}</option>}
            {leagues.map((l) => <option key={l.league} value={l.league}>{l.league}</option>)}
          </select>
        </label>
        <label>
          Season
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label></>}
        <label>
          {mode === "mirror" ? "Cloud9 team" : "Team"}
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            {teams.length === 0 && <option value="demo">Demo opponent</option>}
            {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name} ({tm.games} games)</option>)}
          </select>
        </label>
        <label>
          Map
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            {maps.map((m) => <option key={m} value={m}>{cap(m)}</option>)}
          </select>
        </label>
        {tab !== "window" && <div role="group" aria-label="Side" className="segmented">
          {SIDES.map((s) => (
            <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{s}</button>
          ))}
        </div>}
        {tab === "scout" && <label className="check">
          <input type="checkbox" checked={onlyDistinct} onChange={(e) => setOnlyDistinct(e.target.checked)} />
          Hide spots most teams use
        </label>}
      </section>

      <nav className="tabs" role="tablist" aria-label="Views">
        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </nav>

      {mode === "mirror" && (
        <p className="mirrorbar">
          This is what an opponent scouting {teams.find((t) => t.id === team)?.name ?? "Cloud9"} can read from the same data.
          {lowRate && <span className="badge">1 Hz positions (VCT 2025)</span>}
        </p>
      )}
      {tab === "radar" && <RadarTab lowRate={lowRate} team={team} map={map} side={side === "Attack" ? "attack" : "defense"} outline={outline} />}
      {tab === "window" && <InterpretTab lowRate={lowRate} map={map} team={team} outline={outline} />}
      {tab === "scout" && <main className="layout">
        <MapView outline={outline} note="Marker size shows how many casts.">
            {shown.map((p, i) => (
              <g key={p.id} onClick={() => setSelected(p.id)} className={p.id === current?.id ? "pin on" : "pin"}
                 tabIndex={0} role="button" aria-label={`Placement ${i + 1}: ${p.label}`}
                 onKeyDown={(e) => e.key === "Enter" && setSelected(p.id)}>
                <circle cx={p.x} cy={p.y} r={2.4 + Math.min(p.casts, 12) / 8} />
                <text x={p.x} y={p.y + 1.1} textAnchor="middle">{i + 1}</text>
              </g>
            ))}
          </MapView>

        <section className="list" aria-label="Repeated placements">
          <h2>Rehearsed placements</h2>
          <ul>
            {shown.map((p, i) => (
              <li key={p.id}>
                <button className={p.id === current?.id ? "row on" : "row"} onClick={() => setSelected(p.id)}>
                  <span className="num">{i + 1}</span>
                  <span className="rowtext">
                    <strong>{p.label}</strong>
                    <small>{p.casts} casts, {p.games} games, {reliability(p.games)}</small>
                  </span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="empty">No repeated placements on this side.</li>}
          </ul>
        </section>

        <Evidence p={current} />
      </main>}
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
            <span className="team" style={{ width: pct(rate) }} /><em>Team {pct(rate)}</em>
          </div>
          <div className="bar">
            <span className="league" style={{ width: pct(p.leagueRate) }} /><em>League {pct(p.leagueRate)}</em>
          </div>
        </div>
      )}

      <div className="badges">
        <span className="badge">{reliability(p.games)}</span>
        {p.buyPhase && <span className="badge">Placed before the round</span>}
        <span className="badge">Landing: {p.landing}</span>
        <span className="badge">Cast position only</span>
        {p.lowRate && <span className="badge" title="VCT 2025 positions are recorded once per second, so aim is blurred">1 Hz positions (VCT 2025)</span>}
        {p.visibleFrom && <span className="badge">Visible from {p.visibleFrom}</span>}
      </div>

      <h3>Rounds to watch</h3>
      <ul className="rounds">
        {p.roundRefs.slice(0, 12).map((r) => (
          <li key={`${r.game}-${r.round}`}>
            <span>{r.game}, round {r.round}</span>
            <span>{r.clock}</span>
          </li>
        ))}
        {p.roundRefs.length > 12 && <li className="empty">and {p.roundRefs.length - 12} more rounds</li>}
      </ul>
      <button className="primary" disabled title="Needs the VOD sync point (gate 4 is open)">
        Watch rounds
      </button>
    </aside>
  );
}
