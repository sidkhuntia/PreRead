import { useEffect, useMemo, useState } from "react";
import { resolveAgent, ROLE_COLORS, type AgentCatalog } from "../agents";
import { loadInterpret, type Interpret, type TellItem } from "../api";
import { pct } from "../format";
import { formatSiteName, nearestCallout, resolvePoint, resolveSiteLabels, type MapMeta } from "../maps";
import { AbilityChip, AgentPortrait, RolePill } from "./AgentAvatar";
import { ComparisonBar } from "./ComparisonBar";
import { SnapshotNotice } from "./SnapshotNotice";
import { BADGE_TIPS, InfoTip, LimitBadge } from "./InfoTip";
import { MapView, type MapHoverInfo, type MapSiteMarker } from "./MapView";

const nf = (x: number) => x.toFixed(2);

function liftMultiple(siteRate: number, otherRate: number): string {
  if (otherRate <= 0.005) return `${pct(siteRate)} on site`;
  const ratio = siteRate / otherRate;
  return `${ratio.toFixed(1)}x more likely`;
}

export function InterpretTab({
  map,
  team,
  mapMeta,
  lowRate,
  catalog,
}: {
  map: string;
  team: string;
  mapMeta: MapMeta | null;
  lowRate?: boolean;
  catalog: AgentCatalog;
}) {
  const [data, setData] = useState<Interpret | null>(null);
  const [sel, setSel] = useState<number>(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [site, setSite] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    setSel(0);
    setHovered(null);
    setSite(1);
    loadInterpret(map, team)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [map, team, attempt]);

  const reliable = !!data?.reliable;
  const items = data?.evidence ?? [];
  const siteLabels = useMemo(
    () => resolveSiteLabels(mapMeta, data?.sites ?? []),
    [mapMeta, data?.sites],
  );
  const projectedSites: MapSiteMarker[] = useMemo(
    () =>
      (data?.sites ?? []).map((s) => {
        const pt = resolvePoint(mapMeta, s.mx, s.my, s.x, s.y);
        return {
          site: s.site,
          label: siteLabels[s.site],
          mx: pt.mx,
          my: pt.my,
          rounds: s.rounds,
        };
      }),
    [mapMeta, data?.sites, siteLabels],
  );
  const visible = useMemo(
    () =>
      (reliable || showAll ? items : [])
        .filter((e) => e.site === site)
        .map((e) => {
          const pt = resolvePoint(mapMeta, e.mx, e.my, e.x, e.y);
          return {
            ...e,
            mx: pt.mx,
            my: pt.my,
            callout: nearestCallout(mapMeta, e.x, e.y),
          };
        }),
    [items, reliable, showAll, site, mapMeta],
  );
  const current = visible[sel] ?? visible[0] ?? null;
  const hoveredItem = hovered !== null ? visible[hovered] ?? null : null;
  const activeSiteObj = projectedSites.find((s) => s.site === site) ?? null;
  const activeSiteName = formatSiteName(site, siteLabels[site]);
  const totalSiteRounds = projectedSites.reduce((acc, s) => acc + s.rounds, 0);

  if (error) return <SnapshotNotice error={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data) return <p className="empty-state">Loading pre-execute utility tells for this map...</p>;
  if (data.status !== "ok") {
    return <p className="empty-state">Not enough planted rounds on this map ({data.rounds}) to evaluate pre-execute tells.</p>;
  }

  const g = data.gain;
  const topTell = visible[0] ?? null;
  const hoverHud: MapHoverInfo | null = hoveredItem
    ? {
        agent: hoveredItem.agentName,
        ability: hoveredItem.abilityName,
        title: `${hoveredItem.agentName} ${hoveredItem.abilityName}`,
        subtitle: [
          hoveredItem.callout,
          hoveredItem.side === "attacker" ? "Attackers" : "Defenders",
          `10 to 20s before ${formatSiteName(hoveredItem.site, siteLabels[hoveredItem.site])}`,
        ]
          .filter(Boolean)
          .join(" · "),
        metric: `${pct(hoveredItem.rateAtSite)} vs ${pct(hoveredItem.rateElsewhere)}`,
      }
    : null;

  return (
    <div className="tab-body">
      <section className="insight-strip" aria-label="Pre-execute signal summary">
        <div className="insight-card">
          <div className="insight-label">
            <span>Map signal test</span>
            <InfoTip
              align="left"
              tip={
                g
                  ? `Held-out 5-fold check: beats map base rate by +${nf(g.gainMap)} nats (95% CI ${nf(g.ciMap[0])} to ${nf(g.ciMap[1])}) and team base rate by +${nf(g.gainTeam)} (CI ${nf(g.ciTeam[0])} to ${nf(g.ciTeam[1])}). Pass bar: >= 0.03 with CI above zero.`
                  : "Held-out check verifies whether casts 10 to 20s before site contact predict the target site better than base rates."
              }
            />
          </div>
          <div className="insight-value-row">
            <span className={`status-pill ${reliable ? "status-ok" : "status-warn"}`}>
              {reliable ? "Reliable signal" : "No reliable tell"}
            </span>
            {g && <span className="insight-meta">+{nf(g.gainMap)} gain</span>}
          </div>
        </div>

        <div className="insight-card">
          <div className="insight-label">
            <span>Strongest tell for {activeSiteName}</span>
            <InfoTip
              align="center"
              tip="Utility with the biggest separation between rounds hitting this site versus rounds hitting other sites."
            />
          </div>
          {topTell ? (
            <button type="button" className="insight-spotlight" onClick={() => setSel(0)}>
              <AgentPortrait catalog={catalog} agentName={topTell.agentName} size="xs" />
              <span className="spotlight-text">
                <strong>{topTell.agentName} {topTell.abilityName}</strong>
                <span>{liftMultiple(topTell.rateAtSite, topTell.rateElsewhere)}</span>
              </span>
            </button>
          ) : (
            <div className="insight-value-row">
              <span className="insight-muted">None above threshold</span>
            </div>
          )}
        </div>

        <div className="insight-card">
          <div className="insight-label">
            <span>Evidence sample</span>
            <InfoTip align="right" tip={BADGE_TIPS.pastRounds} />
          </div>
          <div className="insight-value-row">
            <strong className="insight-num">{data.rounds.toLocaleString()}</strong>
            <span className="insight-meta">planted rounds · {data.games ?? 0} games</span>
          </div>
        </div>
      </section>

      {!reliable && (
        <div className="notice-banner tone-warn">
          <div>
            <strong>No reliable pre-execute tell on this map.</strong>{" "}
            {g
              ? `Held-out lift is ${nf(g.gainMap)} over the map split (below the 0.03 threshold with CI above zero).`
              : "Held-out check did not clear the reliability bar."}
          </div>
          <label className="inline-check">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Show raw counts anyway
          </label>
        </div>
      )}

      <div className="site-bar" role="group" aria-label="Target plant site">
        <span className="site-bar-label">
          Attacked site
          <InfoTip align="left" tip="Plant sites are clustered from spike plants and matched to official minimap site callouts." />
        </span>
        <div className="site-pills">
          {projectedSites.map((x) => {
            const share = totalSiteRounds ? Math.round((x.rounds / totalSiteRounds) * 100) : 0;
            return (
              <button
                key={x.site}
                type="button"
                className={`site-pill ${site === x.site ? "active" : ""}`}
                aria-pressed={site === x.site}
                onClick={() => {
                  setSite(x.site);
                  setSel(0);
                }}
              >
                <span className="site-pill-top">
                  <strong>{formatSiteName(x.site, x.label)}</strong>
                  <span>{x.rounds.toLocaleString()} rounds ({share}%)</span>
                </span>
                <span className="site-pill-track" aria-hidden="true">
                  <span style={{ width: `${share}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <main className="workspace">
        <MapView
          mapMeta={mapMeta}
          mapName={map}
          sites={projectedSites}
          activeSite={site}
          focusPoint={current ? { x: current.mx, y: current.my } : null}
          hoverInfo={hoverHud}
          catalog={catalog}
          note="Squares mark plant sites. Dashed line links selected cast zone to the attacked site."
          legend={
            <>
              <span className="legend-item">
                <span className="legend-square" /> Site centre
              </span>
              {(["Controller", "Sentinel", "Initiator", "Duelist"] as const).map((role) => (
                <span key={role} className="legend-item">
                  <span className="legend-dot" style={{ background: ROLE_COLORS[role] }} /> {role}
                </span>
              ))}
            </>
          }
        >
          {/* Sightline connecting the selected or hovered cast zone to the target site */}
          {activeSiteObj && (hoveredItem || current) && (
            <line
              className="tell-link-line"
              x1={(hoveredItem ?? current)!.mx}
              y1={(hoveredItem ?? current)!.my}
              x2={activeSiteObj.mx}
              y2={activeSiteObj.my}
            />
          )}

          {visible
            .map((e, i) => ({ e, i }))
            .sort((a, b) => {
              const pa = hovered === a.i ? 2 : a.e === current ? 1 : 0;
              const pb = hovered === b.i ? 2 : b.e === current ? 1 : 0;
              return pa - pb;
            })
            .map(({ e, i }) => {
              const isSelected = e === current;
              const isHovered = hovered === i;
              const agentMeta = resolveAgent(catalog, e.agentName);
              return (
                <g
                  key={`${e.feature}-${i}`}
                  className={`map-pin ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                  onClick={() => setSel(i)}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  tabIndex={0}
                  role="button"
                  aria-label={`Tell ${i + 1}: ${e.agentName} ${e.abilityName}`}
                  onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && setSel(i)}
                >
                  {(isSelected || isHovered) && <circle className="pin-halo" cx={e.mx} cy={e.my} r={5.4} stroke={agentMeta.color} />}
                  <circle
                    className="pin-dot"
                    cx={e.mx}
                    cy={e.my}
                    r={isSelected ? 3.5 : 2.8}
                    fill={agentMeta.color}
                  />
                  <text className="pin-num" x={e.mx} y={e.my + 1.05} textAnchor="middle">
                    {i + 1}
                  </text>
                </g>
              );
            })}
        </MapView>

        <section className="playbook" aria-label="Pre-execute utility tells">
          <div className="panel-head">
            <h2>Tells before {activeSiteName}</h2>
            <span className="panel-count">{visible.length} found</span>
          </div>
          {data.synthetic && (
            <div className="inline-synth">
              <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />
            </div>
          )}
          <ul className="playbook-list">
            {visible.map((e, i) => {
              const isSelected = e === current;
              const isHovered = hovered === i;
              return (
                <li key={`${e.feature}-${i}`}>
                  <button
                    type="button"
                    className={`play-row ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                    onClick={() => setSel(i)}
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <span className="row-index">{i + 1}</span>
                    <AgentPortrait catalog={catalog} agentName={e.agentName} size="sm" />
                    <span className="row-main">
                      <span className="row-title-line">
                        <strong>{e.agentName} {e.abilityName}</strong>
                        <AbilityChip catalog={catalog} agentName={e.agentName} abilityName={e.abilityName} interactive={false} />
                      </span>
                      <span className="row-meta">
                        {e.callout ? `${e.callout} · ` : ""}
                        {e.side === "attacker" ? "Attackers" : "Defenders"} · {pct(e.rateAtSite)} on {activeSiteName} vs {pct(e.rateElsewhere)} elsewhere
                      </span>
                    </span>
                    <span className="row-stat">
                      <strong className="stat-lift">{liftMultiple(e.rateAtSite, e.rateElsewhere).replace(" more likely", "")}</strong>
                      <small>{e.withUtility} rounds</small>
                    </span>
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && (
              <li className="empty-list">No utility tells passed the reliability filter for {activeSiteName}.</li>
            )}
          </ul>
        </section>

        <aside className="inspector" aria-label="Tell evidence">
          {current ? (
            <TellDetail e={current} siteName={activeSiteName} lowRate={lowRate} catalog={catalog} />
          ) : (
            <p className="empty-list">Select a utility tell to inspect site lift and team comparison.</p>
          )}
        </aside>
      </main>
    </div>
  );
}

function TellDetail({
  e,
  siteName,
  lowRate,
  catalog,
}: {
  e: TellItem & { callout?: string | null };
  siteName: string;
  lowRate?: boolean;
  catalog: AgentCatalog;
}) {
  const t = e.team;
  return (
    <div className="inspector-body">
      <div className="inspector-hero">
        <AgentPortrait catalog={catalog} agentName={e.agentName} size="lg" />
        <div className="inspector-titles">
          <div className="inspector-kicker">
            <RolePill catalog={catalog} agentName={e.agentName} />
            <span className="timing-tag">{e.side === "attacker" ? "Attacker utility" : "Defender utility"}</span>
            {e.callout && <span className="timing-tag">{e.callout}</span>}
          </div>
          <h2>{e.agentName} {e.abilityName}</h2>
          <AbilityChip catalog={catalog} agentName={e.agentName} abilityName={e.abilityName} showText />
        </div>
      </div>

      <p className="coach-sentence">
        Appeared in <strong>{e.withUtility} of {e.roundsAtSite}</strong> attacks on {siteName} ({pct(e.rateAtSite)}),
        compared with <strong>{e.withUtilityElsewhere} of {e.roundsElsewhere}</strong> attacks on other sites ({pct(e.rateElsewhere)})
        in the 10 to 20 second window before site contact.
      </p>

      <ComparisonBar
        primaryLabel={`Before ${siteName}`}
        primaryRate={e.rateAtSite}
        primaryDetail={`${e.withUtility}/${e.roundsAtSite}`}
        baselineLabel="Before other sites"
        baselineRate={e.rateElsewhere}
        baselineDetail={`${e.withUtilityElsewhere}/${e.roundsElsewhere}`}
      />

      {t && t.teamRounds > 0 ? (
        <div className="inspector-section">
          <ComparisonBar
            primaryLabel={`This team on ${siteName}`}
            primaryRate={t.teamRate ?? 0}
            primaryDetail={`${t.teamWith}/${t.teamRounds} rounds, ${t.games} games`}
            primaryInterval={t.interval}
            baselineLabel={`League on ${siteName}`}
            baselineRate={e.rateAtSite}
            baselineDetail={`${e.withUtility}/${e.roundsAtSite}`}
          />
          {t.thin && (
            <div className="badge-row">
              <LimitBadge label="Window too thin: fewer than 8 rounds" tip={BADGE_TIPS.windowThin} tone="warn" />
            </div>
          )}
        </div>
      ) : (
        <p className="muted-note">This team has no recorded attacks hitting {siteName} on this map.</p>
      )}

      <div className="inspector-section">
        <h3>Data scope and limits</h3>
        <div className="badge-row">
          <LimitBadge label="Cast position only" tip={BADGE_TIPS.castOnly} />
          <LimitBadge label="Past rounds, not a live warning" tip={BADGE_TIPS.pastRounds} tone="info" />
          {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
        </div>
      </div>
    </div>
  );
}
