import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { replaysAvailable } from "../api";
import "./setup.css";
import { chainOf, curateRounds, placeOf, rankFindings, siteName, type Finding, type Located } from "../brief";
import type { RoundRef, Placement } from "../data";
import type { MapMeta } from "../maps";
import { AgentPortrait } from "./AgentAvatar";
import { BriefMap, type BriefPin } from "./BriefMap";
import { ChainSummary, FindingEvidence } from "./FindingEvidence";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import type { MapSiteMarker } from "./MapView";
import { RoundReview } from "./RoundReview";

export type ExploreTarget = "scout" | "window" | "radar";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The default screen: up to three plain-language findings, evidence on request, a short rounds list for each. */
export function BriefTab({
  items,
  teamName,
  map,
  side,
  catalog,
  mapMeta,
  sites,
  lowRate,
  onOpenRound,
  onExplore,
}: {
  items: Located[];
  teamName: string;
  map: string;
  side: "Attack" | "Defense";
  catalog: AgentCatalog;
  mapMeta: MapMeta | null;
  sites: MapSiteMarker[];
  lowRate: boolean;
  /** Passed by the app for synthetic data. The page-level synthetic badge carries the label, so the Brief ignores it. */
  synthetic?: boolean;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onExplore: (tab: ExploreTarget, placementId?: number) => void;
}) {
  const findings = useMemo(() => rankFindings(items), [items]);
  const [activeId, setActiveId] = useState<number | null>(null);
  useEffect(() => setActiveId(findings[0]?.placement.id ?? null), [findings]);

  const siteLabel = (n: number) => siteName(n, sites.find((s) => s.site === n)?.label);
  const active = findings.find((f) => f.placement.id === activeId) ?? findings[0] ?? null;
  const pins: BriefPin[] = findings.map((f, i) => ({
    id: f.placement.id, n: i + 1, x: f.placement.x, y: f.placement.y, agent: f.placement.agent, aim: f.placement.aim, label: f.placement.label,
  }));
  const selected = active?.placement;
  const sideWord = side.toLowerCase();

  return (
    <div className="tab-body brief">
      <header className="brief-head">
        <h2>
          {teamName} on {cap(map)}, {sideWord}
        </h2>
        {!active && <p className="brief-lede">No {sideWord} habit on {cap(map)} stands out yet.</p>}
        {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
      </header>

      {findings.length === 0 ? (
        <div className="brief-empty">
          <p>
            A habit is listed when the analysis finds it clearly more often than other teams do, from the same spot and aim.
            {items.length > 0 ? ` ${items.length} setup${items.length === 1 ? "" : "s"} were seen but none cleared that bar.` : " No repeated setups were found for this selection."}
          </p>
          <div className="brief-actions">
            <button type="button" className="btn-secondary" onClick={() => onExplore("scout")}>
              Browse every placement
            </button>
            <button type="button" className="btn-link" onClick={() => onExplore("window")}>
              See the last 10 to 20 seconds before site hits
            </button>
          </div>
        </div>
      ) : (
        <div className="setup-board">
          <div className="brief-map">
            <BriefMap
              mapMeta={mapMeta}
              mapName={map}
              sites={sites}
              pins={pins}
              activeId={selected?.id ?? null}
              onSelect={setActiveId}
              catalog={catalog}
              note={selected?.aim ? "Pin = cast position. Arrow = aim direction only." : "Pins show cast positions. Aim direction unavailable."}
            />
          </div>
          <div className="setup-panel">
            <h3>Repeated setups</h3>
            <ol aria-label="Findings" className="setup-list">
              {findings.map(({ placement: p }, i) => (
                <li key={p.id}>
                  <button type="button" aria-pressed={selected?.id === p.id} onClick={() => setActiveId(p.id)}>
                    <span className="setup-number">{i + 1}</span>
                    <AgentPortrait catalog={catalog} agentName={p.agent} size="sm" />
                    <span>{p.label}</span>
                    <span className="setup-count">{p.teamHits} of {p.teamTrials}<small>rounds</small></span>
                  </button>
                </li>
              ))}
            </ol>
            {active && <SetupDetail key={active.placement.id} finding={active} teamName={teamName}
              siteLabel={siteLabel} onOpenRound={onOpenRound} onSeeAll={() => onExplore("scout", active.placement.id)} />}
          </div>
        </div>
      )}

      {findings.length > 0 && (
        <footer className="brief-more" aria-label="More views">
          <span>Need more?</span>
          <button type="button" className="btn-link" onClick={() => onExplore("scout")}>
            All placements
          </button>
          <button type="button" className="btn-link" onClick={() => onExplore("window")}>
            Last 10 to 20 seconds before site hits
          </button>
          <button type="button" className="btn-link" onClick={() => onExplore("radar")}>
            What changed between splits
          </button>
        </footer>
      )}
    </div>
  );
}

function Frequency({ label, rate, count }: { label: string; rate: number; count: string }) {
  const percent = Math.round(rate * 1000) / 10;
  return (
    <div className="setup-frequency">
      <span>{label} <small>{count}</small></span>
      <strong>{rate > 0 && percent === 0 ? "<0.1" : percent}%</strong>
      <div aria-hidden="true"><span style={{ width: `${rate * 100}%` }} /></div>
    </div>
  );
}

function SetupDetail({ finding, teamName, siteLabel, onOpenRound, onSeeAll }: {
  finding: Finding;
  teamName: string;
  siteLabel: (n: number) => string;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll: () => void;
}) {
  const p = finding.placement;
  const place = placeOf(p);
  const base = finding.repetition.baseline;
  const first = curateRounds(p.roundRefs)[0];
  // A shared sequence can be opened from either setup, but never supplies the primary replay.
  const chain = p.side === "Attack" ? chainOf(p) : null;
  return (
    <section className="setup-detail" aria-label="Selected setup">
      <div aria-live="polite" aria-atomic="true">
        <h3>{p.label}{place && ` near ${place}`}</h3>
        <p>{p.buyPhase ? "Usually set up before the round starts" : "Typically cast during the round"}
          {p.games < 3 && <span className="setup-warning">Limited games</span>}
        </p>
      </div>
      <Frequency label={teamName} rate={finding.rate} count={`${p.teamHits} of ${p.teamTrials} rounds`} />
      <Frequency label={base.label} rate={finding.baseline}
        count={base.rounds === null ? "" : `across ${base.rounds.toLocaleString("en-US")} rounds`} />
      {first ? (
        <button type="button" className="setup-watch" onClick={() => onOpenRound(p, first)}>
          {replaysAvailable() && <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 1l11 7-11 7z" /></svg>}
          {replaysAvailable() ? "Watch a round" : "Open match stats"}
        </button>
      ) : <p>No linked rounds for this setup.</p>}
      {p.roundRefs.length > 0 && (
        <details className="finding-more">
          <summary>Review setup rounds</summary>
          <RoundReview refs={p.roundRefs} placement={p} onOpenRound={onOpenRound} onSeeAll={onSeeAll} />
        </details>
      )}
      <details className="finding-more">
        <summary>Show the evidence</summary>
        <FindingEvidence p={p} />
        {chain && <ChainSummary chain={chain} site={siteLabel(chain.seq.site)} />}
        {chain && chain.seq.roundRefs.length > 0 && (
          <RoundReview
            refs={chain.seq.roundRefs}
            placement={p}
            // A planted round with this chain seeks to its clock but highlights no cast: its final agent and ability are not known.
            onOpenRound={(pl, ref) => onOpenRound(pl, { ...ref, chainEnd: true })}
            heading="Planted rounds with this chain"
          />
        )}
      </details>
    </section>
  );
}
