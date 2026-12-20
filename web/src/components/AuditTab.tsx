import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { auditRows, placeOf, siteName, summariseAudit, type AuditRow, type Located } from "../brief";
import { NO_DESTINATION_NOTE } from "../briefNote";
import "./setup.css";
import type { Placement, RoundRef } from "../data";
import type { MapMeta } from "../maps";
import { AgentPortrait } from "./AgentAvatar";
import { BriefMap, type BriefPin } from "./BriefMap";
import { ChainSummary, FindingEvidence } from "./FindingEvidence";
import { AttackEndNote, FindingActions, FindingStory, MapExplainer } from "./FindingStory";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import type { MapSiteMarker } from "./MapView";
import { RoundLists, StartHere, roundSets } from "./RoundReview";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const MAX_ROWS = 3;

/**
 * Mirror audit: your own team seen through an opponent's eyes. It has the same shape as the Brief: the map on the
 * left, a ranked list of setups on the right and one selected setup below it. The selected setup answers the same
 * three questions as the Brief (what did the team keep doing, does everyone do that, did it happen again). For attacks, a chain of casts
 * followed by one plant site is described once, where it exists. Verdicts come from the backend; this is what
 * happened in past rounds, not a forecast.
 */
export function AuditTab({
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
  /** Not used here: the Audit no longer offers notes to copy. Kept optional so existing callers still compile. */
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onExplore: (tab: "scout", placementId?: number) => void;
}) {
  const all = useMemo(() => auditRows(items), [items]);
  const summary = useMemo(() => summariseAudit(items, all, side), [items, all, side]);
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? all : all.slice(0, MAX_ROWS);
  const [activeId, setActiveId] = useState<number | null>(null);
  useEffect(() => {
    setActiveId(all[0]?.placement.id ?? null);
    setShowAll(false);
  }, [all]);

  const siteLabel = (n: number) => siteName(n, sites.find((s) => s.site === n)?.label);
  const active = all.find((r) => r.placement.id === activeId) ?? all[0] ?? null;
  const pins: BriefPin[] = rows.map((r, i) => ({
    id: r.placement.id, n: i + 1, x: r.placement.x, y: r.placement.y, agent: r.placement.agent, aim: r.placement.aim, label: r.placement.label,
  }));
  const sideWord = side.toLowerCase();
  const needsDestinationNote = side === "Attack" && rows.some((r) => !r.chain && r.chainElsewhere === null);

  return (
    <div className="tab-body brief audit">
      <header className="brief-head">
        <h2>If {teamName} were scouting itself, what would stand out?</h2>
        <p className="brief-lede">
          {cap(map)} · {cap(sideWord)} · {summary.setups} unusual {summary.setups === 1 ? "setup" : "setups"}.
          {summary.repeatHeld > 0 && ` ${summary.repeatHeld} still stood out in later games.`}
          {summary.repeatUnchecked > 0 && ` We couldn't check ${summary.repeatUnchecked} in later games.`}
        </p>
        {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
      </header>

      {rows.length === 0 ? (
        <div className="brief-empty">
          <p>No distinctive setups were found for this roster, map and side.</p>
          <p>Try another map or side, or browse every placement to see what was cast.</p>
          <button type="button" className="btn-secondary" onClick={() => onExplore("scout")}>
            Browse every placement
          </button>
        </div>
      ) : (
        <div className="setup-board">
          <div className="brief-map">
            <BriefMap
              mapMeta={mapMeta}
              mapName={map}
              sites={sites}
              pins={pins}
              activeId={active?.placement.id ?? null}
              activeSite={side === "Attack" && active?.chain && active.chain.check !== "not-held" ? active.chain.seq.site : null}
              onSelect={setActiveId}
              catalog={catalog}
              note="Choose a numbered spot to inspect its aim."
            />
            {active && <MapExplainer p={active.placement} />}
          </div>

          <div className="setup-panel">
            <h3>Setups an opponent can read</h3>
            <ol aria-label="Setups an opponent can read" className="setup-list">
              {rows.map((r, i) => (
                <li key={r.placement.id}>
                  <button type="button" aria-pressed={r.placement.id === active?.placement.id} onClick={() => setActiveId(r.placement.id)}>
                    <span className="setup-number">{i + 1}</span>
                    <AgentPortrait catalog={catalog} agentName={r.placement.agent} size="sm" />
                    <span>{r.placement.label}</span>
                    <span className="setup-count">{r.placement.teamHits} of {r.placement.teamTrials}<small>rounds</small></span>
                  </button>
                </li>
              ))}
              {all.length > MAX_ROWS && (
                <li className="audit-toggle">
                  <button type="button" className="btn-link" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Show fewer setups" : `Show all ${all.length} setups`}
                  </button>
                </li>
              )}
            </ol>
            {active && (
              <AuditDetail
                key={active.placement.id}
                r={active}
                teamName={teamName}
                side={side}
                siteLabel={siteLabel}
                chainRank={active.chainElsewhere === null ? null : rows.findIndex((o) => o.placement.id === active.chainElsewhere) + 1 || null}
                onOpenRound={onOpenRound}
                onSeeAll={() => onExplore("scout", active.placement.id)}
              />
            )}
            {needsDestinationNote && <AttackEndNote>{NO_DESTINATION_NOTE}</AttackEndNote>}
          </div>
        </div>
      )}

      {summary.hidden > 0 && (
        <p className="brief-foot">
          {summary.hidden} setup{summary.hidden === 1 ? "" : "s"} that {summary.hidden === 1 ? "does" : "do"} not stand out from other teams {summary.hidden === 1 ? "is" : "are"} left out.
        </p>
      )}
    </div>
  );
}

function AuditDetail({
  r, teamName, side, siteLabel, chainRank, onOpenRound, onSeeAll,
}: {
  r: AuditRow;
  teamName: string;
  side: "Attack" | "Defense";
  siteLabel: (n: number) => string;
  /** Rank of the row that shows this setup's chain, when it is a different one. */
  chainRank: number | null;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll: () => void;
}) {
  const p = r.placement as Located;
  const place = placeOf(p);
  const chain = side === "Attack" ? r.chain : null;
  const sets = roundSets(p, chain);
  return (
    <section className="audit-detail" aria-label="Selected setup">
      <h3 aria-live="polite" aria-atomic="true">
        {p.label}
        {place ? ` at ${place}` : ""}
      </h3>

      <StartHere refs={p.roundRefs} placement={p} onOpenRound={onOpenRound} />

      <FindingStory p={p} teamName={teamName} lead mirror />

      {chain && <ChainSummary chain={chain} site={siteLabel(chain.seq.site)} />}
      {side === "Attack" && !chain && chainRank !== null && <p className="quiet">Shares the chain of casts described under setup {chainRank}.</p>}

      <FindingActions rounds={<RoundLists sets={sets} placement={p} onOpenRound={onOpenRound} onSeeAll={onSeeAll} />} />

      <details className="finding-more">
        <summary>Show the evidence</summary>
        <FindingEvidence p={p} />
      </details>
    </section>
  );
}
