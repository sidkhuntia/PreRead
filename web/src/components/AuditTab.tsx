import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { auditRows, placeOf, siteName, summariseAudit, type AuditRow, type Located } from "../brief";
import { NO_DESTINATION_NOTE, isSynthetic, scoutingNote } from "../briefNote";
import type { Placement, RoundRef } from "../data";
import type { MapMeta } from "../maps";
import { AgentPortrait } from "./AgentAvatar";
import { BriefMap, type BriefPin } from "./BriefMap";
import { ChainSummary, FindingEvidence } from "./FindingEvidence";
import { AttackEndNote, FindingActions, FindingStory, MapExplainer } from "./FindingStory";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import type { MapSiteMarker } from "./MapView";
import { RoundReview } from "./RoundReview";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const MAX_ROWS = 6;

/**
 * Mirror audit: your own team seen through an opponent's eyes. Each setup answers the same three questions as the
 * Brief (what did the team keep doing, does everyone do that, did it happen again). For attacks, a chain of casts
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
  synthetic,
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
  /** Label the page and every copied note as synthetic. Defaults to true when the team name says so. */
  synthetic?: boolean;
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
  const synth = isSynthetic(teamName, synthetic);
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
        <div className="brief-grid">
          <div className="finding-column">
            <ol className="finding-list" aria-label="Setups an opponent can read">
              {rows.map((r, i) => (
                <AuditCard
                  key={r.placement.id}
                  r={r}
                  n={i + 1}
                  teamName={teamName}
                  map={map}
                  side={side}
                  synthetic={synth}
                  active={r.placement.id === active?.placement.id}
                  catalog={catalog}
                  siteLabel={siteLabel}
                  chainRank={r.chainElsewhere === null ? null : rows.findIndex((o) => o.placement.id === r.chainElsewhere) + 1 || null}
                  onSelect={() => setActiveId(r.placement.id)}
                  onOpenRound={onOpenRound}
                  onSeeAll={() => onExplore("scout", r.placement.id)}
                />
              ))}
              {all.length > MAX_ROWS && (
                <li className="audit-toggle">
                  <button type="button" className="btn-link" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Show fewer setups" : `Show all ${all.length} setups`}
                  </button>
                </li>
              )}
            </ol>
            {needsDestinationNote && <AttackEndNote>{NO_DESTINATION_NOTE}</AttackEndNote>}
          </div>

          <div className="brief-map">
            {active && <MapExplainer p={active.placement} />}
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

function AuditCard({
  r, n, teamName, map, side, synthetic, active, catalog, siteLabel, chainRank, onSelect, onOpenRound, onSeeAll,
}: {
  r: AuditRow;
  n: number;
  teamName: string;
  map: string;
  side: "Attack" | "Defense";
  synthetic: boolean;
  active: boolean;
  catalog: AgentCatalog;
  siteLabel: (n: number) => string;
  /** Rank of the row that shows this setup's chain, when it is a different one. */
  chainRank: number | null;
  onSelect: () => void;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll: () => void;
}) {
  const p = r.placement as Located;
  const place = placeOf(p);
  const chain = side === "Attack" ? r.chain : null;
  const note = scoutingNote({ teamName, map, side, placement: p, chain, siteLabel: chain ? siteLabel(chain.seq.site) : undefined, synthetic });
  return (
    <li className={`finding audit-row ${active ? "active" : ""} ${n === 1 ? "finding-lead" : ""}`}>
      <div className="finding-head">
        <span className="finding-rank" aria-hidden="true">
          {n}
        </span>
        <AgentPortrait catalog={catalog} agentName={p.agent} size="md" />
        <div className="finding-title">
          <h3>
            <button type="button" className="finding-select" aria-pressed={active} onClick={onSelect}>
              {p.label}
              {place ? ` at ${place}` : ""}
            </button>
          </h3>
        </div>
      </div>

      <FindingStory p={p} teamName={teamName} lead={n === 1} mirror />

      {chain && <ChainSummary chain={chain} site={siteLabel(chain.seq.site)} />}
      {side === "Attack" && !chain && chainRank !== null && <p className="quiet">Shares the chain of casts described under setup {chainRank}.</p>}

      <FindingActions
        note={note}
        rounds={
          <RoundReview
            refs={r.refs}
            placement={p}
            onOpenRound={onOpenRound}
            onSeeAll={onSeeAll}
            heading={r.refs === p.roundRefs ? "Rounds to watch" : "Planted rounds with this chain"}
          />
        }
      />

      <details className="finding-more">
        <summary>Show the evidence</summary>
        <FindingEvidence p={p} />
      </details>
    </li>
  );
}
