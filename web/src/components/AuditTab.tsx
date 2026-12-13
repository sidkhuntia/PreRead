import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { auditRows, placeOf, repetitionSentence, siteName, summariseAudit, type AuditRow, type Check, type Located } from "../brief";
import type { Placement, RoundRef } from "../data";
import { pct } from "../format";
import type { MapMeta } from "../maps";
import { AgentPortrait } from "./AgentAvatar";
import { BriefMap, type BriefPin } from "./BriefMap";
import { ChainSummary, FindingEvidence } from "./FindingEvidence";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import type { MapSiteMarker } from "./MapView";
import { RoundReview } from "./RoundReview";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const MAX_ROWS = 6;

type Tone = "ok" | "warn" | "neutral" | "bad";

const REPETITION_TEXT: Record<Check, { label: string; tone: Tone }> = {
  held: { label: "Repeats, and held on later games", tone: "bad" },
  unchecked: { label: "Not checked on later games", tone: "warn" },
  "not-held": { label: "Did not hold on later games", tone: "ok" },
};

const CHAIN_TEXT: Record<Check, { label: string; tone: Tone }> = {
  held: { label: "Followed by one site, and held on later games", tone: "bad" },
  unchecked: { label: "Followed by one site, not checked on later games", tone: "warn" },
  "not-held": { label: "Followed by one site, did not hold on later games", tone: "ok" },
};

/**
 * Mirror audit. Two separate questions per setup: does the team repeat it (repetition), and in past rounds was a
 * chain of casts including it followed by the spike going down on one site (chain). A setup can do one without the
 * other. Both verdicts come from the backend; this is what happened in past rounds, not a forecast.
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

  return (
    <div className="tab-body brief audit">
      <header className="brief-head">
        <h2>
          What opponents can read about {teamName} on {cap(map)}, {sideWord}
        </h2>
        <p className="brief-lede">{summary.headline}</p>
        <div className="audit-summary">
        <div className="audit-tiles">
          <div className="audit-tile">
            <strong>
              {summary.repeatHeld} of {summary.setups}
            </strong>
            <span>setups repeat and held on later games{summary.repeatUnchecked > 0 ? ` (${summary.repeatUnchecked} not checked)` : ""}</span>
          </div>
          <div className="audit-tile">
            <strong>
              {summary.chainsHeld} of {summary.chains}
            </strong>
            <span>chains of casts held on later games{summary.chainsUnchecked > 0 ? ` (${summary.chainsUnchecked} not checked)` : ""}</span>
          </div>
        </div>
        <p className="audit-note">
          Repeating a setup is not the same as being followed by one site. Each chain is counted once, even when several setups belong to it.
        </p>
        </div>
        {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
      </header>

      {rows.length === 0 ? (
        <div className="brief-empty">
          <p>No distinctive setups were found for this roster, map and side.</p>
          <button type="button" className="btn-secondary" onClick={() => onExplore("scout")}>
            Browse every placement
          </button>
        </div>
      ) : (
        <div className="brief-grid">
          <ol className="finding-list" aria-label="Setups an opponent can read">
            {rows.map((r, i) => (
              <AuditCard
                key={r.placement.id}
                r={r}
                n={i + 1}
                side={side}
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
              note="Numbers match the setups. The highlighted site is where the selected setup's chain ended in past rounds."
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

function Verdict({ label, tone }: { label: string; tone: "ok" | "warn" | "neutral" | "bad" }) {
  return <span className={`verdict verdict-${tone}`}>{label}</span>;
}

function AuditCard({
  r, n, side, active, catalog, siteLabel, chainRank, onSelect, onOpenRound, onSeeAll,
}: {
  r: AuditRow;
  n: number;
  side: "Attack" | "Defense";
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
  const rep = r.repetition;
  const rt = REPETITION_TEXT[rep.check];
  const b = rep.baseline;
  return (
    <li className={`finding audit-row ${active ? "active" : ""}`}>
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

      <div className="audit-two">
        <section className="audit-col" aria-label="Repetition">
          <h4>Do you repeat it?</h4>
          <Verdict {...rt} />
          <p>
            Used in {p.teamHits} of {p.teamTrials} {side.toLowerCase()} rounds{rep.rate !== null ? ` (${pct(rep.rate)})` : ""}.{" "}
            {b.rate === null
              ? "No other-team comparison was available."
              : `${b.label}: ${pct(b.rate)}${b.rounds === null ? "" : ` of ${b.rounds} rounds`}.`}
          </p>
          <p className="quiet">{repetitionSentence(p)}</p>
        </section>
        <section className="audit-col" aria-label="Chain">
          <h4>Is it followed by one site?</h4>
          {r.chain ? (
            <>
              <Verdict {...CHAIN_TEXT[r.chain.check]} />
              <ChainSummary chain={r.chain} site={siteLabel(r.chain.seq.site)} />
            </>
          ) : chainRank !== null ? (
            <p>Part of the chain described under setup {chainRank}.</p>
          ) : (
            <p>{side === "Defense" ? "Chains that lead to a site only apply to attacks. Switch to Attack to see them." : "No chain of casts including this setup was followed by one site often enough."}</p>
          )}
        </section>
      </div>

      <details className="finding-more">
        <summary>Show the evidence</summary>
        <FindingEvidence p={p} />
      </details>

      <RoundReview
        refs={r.refs}
        placement={p}
        onOpenRound={onOpenRound}
        onSeeAll={onSeeAll}
        heading={r.refs === p.roundRefs ? "Rounds to watch" : "Planted rounds with this chain"}
      />
    </li>
  );
}
