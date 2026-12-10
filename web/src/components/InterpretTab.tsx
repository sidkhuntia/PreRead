import { useEffect, useState } from "react";
import { loadInterpret, type Interpret, type TellItem } from "../api";
import { pct } from "../format";
import { MapView } from "./MapView";

const nf = (x: number) => x.toFixed(2);

export function InterpretTab({ map, team, outline, lowRate }: { map: string; team: string; outline: string | null; lowRate?: boolean }) {
  const [data, setData] = useState<Interpret | null>(null);
  const [sel, setSel] = useState<number>(0);
  const [site, setSite] = useState(1);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setData(null); setSel(0); setSite(1); loadInterpret(map, team).then(setData); }, [map, team]);

  if (!data) return <p className="empty pad">Loading what appeared before each site hit on this map.</p>;
  if (data.status !== "ok") return <p className="empty pad">Not enough planted rounds on this map ({data.rounds}) to say anything.</p>;

  const reliable = !!data.reliable;
  const items = data.evidence ?? [];
  const visible = (reliable || showAll ? items : []).filter((e) => e.site === site);
  const current = visible[sel] ?? visible[0] ?? null;
  const g = data.gain;

  return (
    <main className="layout">
      <MapView outline={outline} note="Numbered squares are site centres. Circles show where the utility was cast.">
        {data.sites?.map((s) => (
          <g key={s.site} className="site"><rect x={s.mx - 3} y={s.my - 3} width="6" height="6" rx="1" /><text x={s.mx} y={s.my + 1.2} textAnchor="middle">{s.site}</text></g>
        ))}
        {visible.map((e, i) => (
          <g key={i} className={e === current ? "tell on" : "tell"} onClick={() => setSel(i)} tabIndex={0} role="button"
             aria-label={`${e.agentName} ${e.abilityName}`} onKeyDown={(k) => k.key === "Enter" && setSel(i)}>
            <circle cx={e.mx} cy={e.my} r="2.6" /><text x={e.mx} y={e.my + 1.1} textAnchor="middle">{i + 1}</text>
          </g>
        ))}
      </MapView>

      <section className="list" aria-label="What appeared before each site">
        <h2>What appeared in the last 10 to 20 seconds</h2>
        {data.synthetic && <p><span className="badge">Synthetic demo data</span></p>}
        <p className="lede">Before the attack reached the site, in {data.rounds.toLocaleString()} planted rounds across {data.games} games on this map. This is what showed up in past rounds. It is not a warning that works live.</p>
        {reliable ? (
          <p className="verdict ok">Held-out check passed: the window beats the map's usual site split by {nf(g!.gainMap)} (interval {nf(g!.ciMap[0])} to {nf(g!.ciMap[1])}) and the team's own split by {nf(g!.gainTeam)} (interval {nf(g!.ciTeam[0])} to {nf(g!.ciTeam[1])}), in log-loss per round.</p>
        ) : (
          <>
            <p className="verdict">No reliable tell on this map.{g ? ` The window adds ${nf(g.gainMap)} over the map's usual site split (interval ${nf(g.ciMap[0])} to ${nf(g.ciMap[1])}), below the bar of 0.03 with an interval above zero.` : ""}</p>
            <label className="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show the raw counts anyway</label>
          </>
        )}
        <div role="group" aria-label="Site" className="segmented sites">
          {data.sites?.map((x) => <button key={x.site} aria-pressed={site === x.site} onClick={() => { setSite(x.site); setSel(0); }}>Site {x.site} ({x.rounds})</button>)}
        </div>
        <ul>
          {visible.map((e, i) => <TellRow key={i} n={i + 1} e={e} on={e === current} onClick={() => setSel(i)} />)}
        </ul>
      </section>

      <aside className="evidence" aria-label="Evidence">
        {current ? <TellDetail e={current} lowRate={lowRate} /> : <p className="empty">Nothing to show for this site.</p>}
      </aside>
    </main>
  );
}

function TellRow({ n, e, on, onClick }: { n: number; e: TellItem; on: boolean; onClick: () => void }) {
  return (
    <li>
      <button className={on ? "row on" : "row"} onClick={onClick}>
        <span className="num">{n}</span>
        <span className="rowtext">
          <strong>{e.agentName} {e.abilityName}</strong>
          <small>{e.side === "attacker" ? "Attackers" : "Defenders"}: {pct(e.rateAtSite)} of attacks on this site, {pct(e.rateElsewhere)} elsewhere</small>
        </span>
      </button>
    </li>
  );
}

function TellDetail({ e, lowRate }: { e: TellItem; lowRate?: boolean }) {
  const t = e.team;
  return (
    <>
      <h2>{e.agentName} {e.abilityName}</h2>
      <p>Seen {e.withUtility} times in {e.roundsAtSite} rounds that ended on site {e.site} ({pct(e.rateAtSite)}), against {e.withUtilityElsewhere} in {e.roundsElsewhere} rounds that ended elsewhere ({pct(e.rateElsewhere)}). Window: 10 to 20 seconds before the attack reached the site.</p>
      <h3>This team vs the league</h3>
      {t && t.teamRounds > 0 ? (
        <>
          <div className="bar"><span className="team" style={{ width: pct(t.teamRate ?? 0) }} /><em>Team {pct(t.teamRate ?? 0)}</em></div>
          <div className="bar"><span className="league" style={{ width: pct(e.rateAtSite) }} /><em>League {pct(e.rateAtSite)}</em></div>
          <p className="note">{t.teamWith} of {t.teamRounds} of this team's attacks on site {e.site}, across {t.games} games.{t.interval ? ` Interval ${pct(t.interval[0])} to ${pct(t.interval[1])}.` : ""}</p>
          {t.thin && <span className="badge">Window too thin: fewer than 8 rounds</span>}
        </>
      ) : <p className="empty">This team has no recorded attacks on site {e.site} on this map.</p>}
      <div className="badges">
        <span className="badge">Cast position only</span>
        <span className="badge">Past rounds, not a live warning</span>
        {lowRate && <span className="badge">1 Hz positions (VCT 2025)</span>}
      </div>
    </>
  );
}
