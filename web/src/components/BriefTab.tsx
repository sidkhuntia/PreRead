import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { gamesIn, placeOf, rankFindings, siteName, type Finding, type Located } from "../brief";
import { NO_DESTINATION_NOTE, isSynthetic, scoutingNote } from "../briefNote";
import type { RoundRef, Placement } from "../data";
import type { MapMeta } from "../maps";
import { AgentPortrait } from "./AgentAvatar";
import { BriefMap, type BriefPin } from "./BriefMap";
import { ChainSummary, FindingEvidence } from "./FindingEvidence";
import { AttackEndNote, FindingActions, FindingStory, MapExplainer } from "./FindingStory";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import type { MapSiteMarker } from "./MapView";
import { RoundReview } from "./RoundReview";

/** "window" is kept so older callers still type-check. The Brief no longer links to it. */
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
  const games = useMemo(() => gamesIn(items.flatMap((p) => p.roundRefs)), [items]);
  const sideWord = side.toLowerCase();
  const synth = isSynthetic(teamName, synthetic);
  const needsDestinationNote = side === "Attack" && findings.some((f) => !f.chain && f.chainElsewhere === null);

  return (
    <div className="tab-body brief">
      <header className="brief-head">
        <h2>
          {teamName} on {cap(map)}, {sideWord}
        </h2>
        <p className="brief-lede">
          {findings.length > 0
            ? `${findings.length === 1 ? "One habit stands" : `${findings.length} habits stand`} out against the rest of the league${games ? `, with examples in ${games} ${games === 1 ? "game" : "games"}` : ""}. Each one shows how often it happened, how other teams compare and whether it happened again.`
            : `No ${sideWord} habit on ${cap(map)} is clear enough to prepare for yet.`}
        </p>
        {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
      </header>

      {findings.length === 0 ? (
        <div className="brief-empty">
          <p>
            A habit is listed when the analysis finds it clearly more often than other teams do, from the same spot and aim.
            {items.length > 0 ? ` ${items.length} setup${items.length === 1 ? "" : "s"} were seen but none cleared that bar.` : " No repeated setups were found for this selection."}
          </p>
          <p>Try another map or side, or browse every placement to see what was cast.</p>
          <div className="brief-actions">
            <button type="button" className="btn-secondary" onClick={() => onExplore("scout")}>
              Browse every placement
            </button>
          </div>
        </div>
      ) : (
        <div className="brief-grid">
          <div className="finding-column">
            <ol className="finding-list" aria-label="Findings">
              {findings.map((f, i) => (
                <FindingCard
                  key={f.placement.id}
                  f={f}
                  n={i + 1}
                  teamName={teamName}
                  map={map}
                  side={side}
                  synthetic={synth}
                  active={f.placement.id === active?.placement.id}
                  catalog={catalog}
                  siteLabel={siteLabel}
                  chainRank={f.chainElsewhere === null ? null : findings.findIndex((o) => o.placement.id === f.chainElsewhere) + 1 || null}
                  onSelect={() => setActiveId(f.placement.id)}
                  onOpenRound={onOpenRound}
                  onSeeAll={() => {
                    onExplore("scout", f.placement.id);
                  }}
                />
              ))}
            </ol>
            {needsDestinationNote && <AttackEndNote>{NO_DESTINATION_NOTE}</AttackEndNote>}
          </div>

          <div className="brief-map">
            <BriefMap
              mapMeta={mapMeta}
              mapName={map}
              sites={sites}
              pins={pins}
              activeId={active?.placement.id ?? null}
              activeSite={active?.chain && active.chain.check !== "not-held" ? active.chain.seq.site : null}
              onSelect={setActiveId}
              catalog={catalog}
              note="Numbers match the findings. The line shows where the player aimed."
            />
            {active && <MapExplainer p={active.placement} />}
          </div>
        </div>
      )}

      {findings.length > 0 && (
        <footer className="brief-more" aria-label="More views">
          <span>Need more?</span>
          <button type="button" className="btn-link" onClick={() => onExplore("scout")}>
            All placements
          </button>
          <button type="button" className="btn-link" onClick={() => onExplore("radar")}>
            What changed between splits
          </button>
        </footer>
      )}
    </div>
  );
}

function FindingCard({
  f, n, teamName, map, side, synthetic, active, catalog, siteLabel, chainRank, onSelect, onOpenRound, onSeeAll,
}: {
  f: Finding;
  n: number;
  teamName: string;
  map: string;
  side: "Attack" | "Defense";
  synthetic: boolean;
  active: boolean;
  catalog: AgentCatalog;
  siteLabel: (n: number) => string;
  /** Rank of the finding that shows this setup's chain, when it is a different one. */
  chainRank: number | null;
  onSelect: () => void;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll: () => void;
}) {
  const p = f.placement as Located;
  const place = placeOf(p);
  const chain = side === "Attack" ? f.chain : null;
  const refs = chain && chain.check !== "not-held" && chain.seq.roundRefs.length > 0 ? chain.seq.roundRefs : p.roundRefs;
  const note = scoutingNote({ teamName, map, side, placement: p, chain, siteLabel: chain ? siteLabel(chain.seq.site) : undefined, synthetic });
  return (
    <li className={`finding ${active ? "active" : ""} ${n === 1 ? "finding-lead" : ""}`}>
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

      <FindingStory p={p} teamName={teamName} lead={n === 1} />

      {chain && <ChainSummary chain={chain} site={siteLabel(chain.seq.site)} />}
      {side === "Attack" && !chain && chainRank !== null && <p className="quiet">Shares the chain of casts described under finding {chainRank}.</p>}

      <FindingActions
        note={note}
        rounds={
          <RoundReview
            refs={refs}
            placement={p}
            onOpenRound={onOpenRound}
            onSeeAll={onSeeAll}
            heading={refs === p.roundRefs ? "Rounds to watch" : "Planted rounds with this chain"}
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
