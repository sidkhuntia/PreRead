import { useEffect, useState } from "react";
import { loadRadar, loadWindows, type Radar, type RadarItem, type WindowCount, type WindowOpt } from "../api";
import { pct } from "../format";
import { MapView } from "./MapView";

const SECTIONS: { status: RadarItem["status"]; title: string; empty: string }[] = [
  { status: "new", title: "New in the current window", empty: "Nothing new." },
  { status: "dropped", title: "Dropped since the reference window", empty: "Nothing dropped." },
  { status: "more", title: "Used more often", empty: "" },
  { status: "less", title: "Used less often", empty: "" },
];

const count = (w: WindowCount) => `${w.rounds} of ${w.teamRounds} rounds (${w.rate === null ? "n/a" : pct(w.rate)})`;

export function RadarTab({ team, map, side, outline, lowRate }: { lowRate?: boolean; team: string; map: string; side: "attack" | "defense"; outline: string | null }) {
  const [wins, setWins] = useState<WindowOpt[]>([]);
  const [ref, setRef] = useState("");
  const [cur, setCur] = useState("");
  const [data, setData] = useState<Radar | null>(null);
  const [sel, setSel] = useState<RadarItem | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadWindows(team, map).then((w) => {
      const list = w ?? [];
      setWins(list);
      setCur(list.length ? list[list.length - 1].id : "");
      setRef(list.length > 1 ? list[list.length - 2].id : "");
    });
  }, [team, map]);
  useEffect(() => {
    setData(null); setSel(null);
    if (ref && cur) loadRadar(team, map, side, ref, cur).then(setData);
  }, [team, map, side, ref, cur]);

  if (wins.length < 2) return <p className="empty pad">This team needs games in at least two events on this map to compare windows.</p>;
  const shown = (data?.items ?? []).filter((i) => i.status !== "kept");
  const kept = (data?.items ?? []).length - shown.length;

  return (
    <>
      <section className="filters sub" aria-label="Windows">
        <label>Reference window
          <select value={ref} onChange={(e) => setRef(e.target.value)}>
            {wins.map((w) => <option key={w.id} value={w.id}>{w.id} ({w.games} games)</option>)}
          </select>
        </label>
        <label>Current window
          <select value={cur} onChange={(e) => setCur(e.target.value)}>
            {wins.map((w) => <option key={w.id} value={w.id}>{w.id} ({w.games} games)</option>)}
          </select>
        </label>
      </section>
      <main className="layout">
        <MapView outline={outline} note="Filled circles are new, rings are dropped.">
          {shown.map((i, n) => (
            <g key={n} className={`radar ${i.status} ${i === sel ? "on" : ""}`} onClick={() => setSel(i)} tabIndex={0} role="button"
               aria-label={`${i.status}: ${i.agentName} ${i.abilityName}`} onKeyDown={(k) => k.key === "Enter" && setSel(i)}>
              <circle cx={i.mx} cy={i.my} r="2.6" />
            </g>
          ))}
        </MapView>
        <section className="list" aria-label="Changes">
          <h2>What changed</h2>
          {data?.synthetic && <p><span className="badge">Synthetic demo data</span></p>}
          {!data && <p className="empty">Comparing the two windows.</p>}
          {data && (
            <>
              <p className="lede">
                Reference: {data.reference.rounds} rounds in {data.reference.games} games. Current: {data.current.rounds} rounds in {data.current.games} games.
                Based on whether the placement appears at all, with the counts for both windows.
              </p>
              {data.tooThin && <p className="verdict">Window too thin: under 40 rounds or under 3 games in one window. Treat every row as a lead, not a finding.{data.reason ? ` ${data.reason}` : ""}</p>}
              {SECTIONS.map((s) => {
                const all = shown.filter((i) => i.status === s.status);
                const rows = open[s.status] ? all : all.slice(0, 8);
                if (!all.length && !s.empty) return null;
                return (
                  <div key={s.status}>
                    <h3>{s.title} ({all.length})</h3>
                    <ul>
                      {rows.map((i, n) => (
                        <li key={n}>
                          <button className={i === sel ? "row on" : "row"} onClick={() => setSel(i)}>
                            <span className="rowtext">
                              <strong>{i.agentName} {i.abilityName}</strong>
                              <small>Reference {count(i.ref)}. Current {count(i.cur)}.</small>
                            </span>
                          </button>
                        </li>
                      ))}
                      {!all.length && <li className="empty">{s.empty}</li>}
                      {all.length > rows.length && <li><button className="link" onClick={() => setOpen({ ...open, [s.status]: true })}>Show all {all.length}</button></li>}
                    </ul>
                  </div>
                );
              })}
              <p className="note">{kept} placements appear in both windows at similar rates.</p>
            </>
          )}
        </section>
        <aside className="evidence" aria-label="Evidence">
          {sel ? (
            <>
              <h2>{sel.agentName} {sel.abilityName}</h2>
              <p>
                {sel.status === "new" && "Rehearsed now. Not seen at this spot and aim in any round of the reference window."}
                {sel.status === "dropped" && "Rehearsed before. Not seen at this spot and aim in any round of the current window."}
                {sel.status === "more" && "Used in a clearly larger share of rounds now."}
                {sel.status === "less" && "Used in a clearly smaller share of rounds now."}
              </p>
              <dl className="counts">
                <div><dt>Reference</dt><dd>{sel.ref.rounds}/{sel.ref.teamRounds}</dd></div>
                <div><dt>Current</dt><dd>{sel.cur.rounds}/{sel.cur.teamRounds}</dd></div>
              </dl>
              <p className="note">
                Reference {sel.ref.casts} casts in {sel.ref.games} games{sel.ref.interval ? `, interval ${pct(sel.ref.interval[0])} to ${pct(sel.ref.interval[1])}` : ""}.
                Current {sel.cur.casts} casts in {sel.cur.games} games{sel.cur.interval ? `, interval ${pct(sel.cur.interval[0])} to ${pct(sel.cur.interval[1])}` : ""}.
              </p>
              <div className="badges">
                {sel.thin && <span className="badge">Window too thin</span>}
                {(lowRate || data?.lowRate) && <span className="badge">1 Hz positions (VCT 2025)</span>}
                <span className="badge">Cast position only</span>
              </div>
            </>
          ) : <p className="empty">Select a row to see the counts for both windows.</p>}
        </aside>
      </main>
    </>
  );
}
