import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog } from "../agents";
import { aimRayEndpoint } from "../aim";
import { loadRadar, loadWindows, type Radar, type RadarItem, type WindowCount, type WindowOpt } from "../api";
import { pct } from "../format";
import { nearestCallout, resolvePoint, type MapMeta } from "../maps";
import { AbilityChip, AgentPortrait, RolePill } from "./AgentAvatar";
import { ComparisonBar } from "./ComparisonBar";
import { SnapshotNotice } from "./SnapshotNotice";
import { BADGE_TIPS, InfoTip, LimitBadge } from "./InfoTip";
import { MapView, type MapHoverInfo, type MapSiteMarker } from "./MapView";

type ChangeFilter = "all" | "new" | "dropped" | "more" | "less";

function gamesLabel(n: number): string {
  return `${n} ${n === 1 ? "game" : "games"}`;
}

const STATUS_META: Record<Exclude<RadarItem["status"], "kept">, { label: string; color: string; short: string; empty: string }> = {
  new: { label: "New this window", color: "#2ED598", short: "New", empty: "Nothing new." },
  dropped: { label: "Dropped since reference", color: "#FF6B6B", short: "Dropped", empty: "Nothing dropped." },
  more: { label: "Used more often", color: "#2CC8E8", short: "More", empty: "No clear increase." },
  less: { label: "Used less often", color: "#F2B544", short: "Less", empty: "No clear drop." },
};

const shortCount = (w: WindowCount) => `${w.rounds}/${w.teamRounds} (${w.rate === null ? "n/a" : pct(w.rate)})`;

export function RadarTab({
  team,
  map,
  side,
  mapMeta,
  lowRate,
  catalog,
  sites,
}: {
  lowRate?: boolean;
  team: string;
  map: string;
  side: "attack" | "defense";
  mapMeta: MapMeta | null;
  catalog: AgentCatalog;
  sites?: MapSiteMarker[];
}) {
  const [wins, setWins] = useState<WindowOpt[]>([]);
  const [ref, setRef] = useState("");
  const [cur, setCur] = useState("");
  const [data, setData] = useState<Radar | null>(null);
  const [sel, setSel] = useState<RadarItem | null>(null);
  const [hovered, setHovered] = useState<RadarItem | null>(null);
  const [filter, setFilter] = useState<ChangeFilter>("all");
  const [showAllRows, setShowAllRows] = useState(false);

  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    setWins([]);
    if (!team) return;
    loadWindows(team, map)
      .then((w) => {
        if (!live) return;
        const list = w ?? [];
        setWins(list);
        setCur(list.length ? list[list.length - 1].id : "");
        setRef(list.length > 1 ? list[list.length - 2].id : "");
      })
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [team, map, attempt]);

  useEffect(() => {
    let live = true;
    setData(null);
    setSel(null);
    setHovered(null);
    setFilter("all");
    setShowAllRows(false);
    if (team && ref && cur) {
      loadRadar(team, map, side, ref, cur)
        .then((res) => {
          if (!live) return;
          setData(res);
          const firstChanged = res.items.find((i) => i.status !== "kept") ?? null;
          setSel(firstChanged);
        })
        .catch((e) => live && setError(e));
    }
    return () => {
      live = false;
    };
  }, [team, map, side, ref, cur, attempt]);

  const changed = useMemo(
    () =>
      (data?.items ?? [])
        .filter((i) => i.status !== "kept")
        .map((i) => {
          const pt = resolvePoint(mapMeta, i.mx, i.my, i.x, i.y);
          return {
            ...i,
            mx: pt.mx,
            my: pt.my,
            callout: nearestCallout(mapMeta, i.x, i.y),
          };
        }),
    [data, mapMeta],
  );
  const kept = (data?.items ?? []).length - changed.length;
  const counts = useMemo(() => {
    const c = { new: 0, dropped: 0, more: 0, less: 0 };
    for (const item of changed) {
      if (item.status !== "kept") c[item.status] += 1;
    }
    return c;
  }, [changed]);

  const filtered = useMemo(
    () => (filter === "all" ? changed : changed.filter((i) => i.status === filter)),
    [changed, filter],
  );

  // Keep a valid item selected whenever filter changes.
  const active = (sel && filtered.find((f) => f.ability === sel.ability && f.x === sel.x && f.y === sel.y && f.status === sel.status)) ?? filtered[0] ?? null;
  const hoveredItem = hovered ? filtered.find((f) => f.ability === hovered.ability && f.x === hovered.x && f.y === hovered.y && f.status === hovered.status) ?? null : null;
  const visibleRows = showAllRows ? filtered : filtered.slice(0, 14);

  if (error) return <SnapshotNotice error={error} onRetry={() => setAttempt((n) => n + 1)} />;

  if (wins.length < 2) {
    return (
      <p className="empty-state">
        This team needs games in at least two tournament splits on this map to compare splits. A split is one tournament event, as named in the match data.
      </p>
    );
  }

  const hoverHud: MapHoverInfo | null = hoveredItem
    ? {
        agent: hoveredItem.agentName,
        ability: hoveredItem.abilityName,
        title: `${hoveredItem.agentName} ${hoveredItem.abilityName}`,
        subtitle: [
          hoveredItem.callout,
          `${STATUS_META[hoveredItem.status as Exclude<RadarItem["status"], "kept">]?.short ?? hoveredItem.status} · Ref ${shortCount(hoveredItem.ref)}`,
        ]
          .filter(Boolean)
          .join(" · "),
        metric: `Now ${shortCount(hoveredItem.cur)}`,
      }
    : null;

  return (
    <div className="tab-body">
      <section className="window-bar" aria-label="Comparison windows">
        <label className="filter-field">
          <span>Reference split (before)</span>
          <select value={ref} onChange={(e) => setRef(e.target.value)}>
            {wins.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({gamesLabel(w.games)})
              </option>
            ))}
          </select>
        </label>
        <span className="window-arrow" aria-hidden="true">to</span>
        <label className="filter-field">
          <span>Current split (after)</span>
          <select value={cur} onChange={(e) => setCur(e.target.value)}>
            {wins.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({gamesLabel(w.games)})
              </option>
            ))}
          </select>
        </label>
        <InfoTip
          align="left"
          label="What is a split?"
          tip="Each split is one tournament event, named as in the match data and listed oldest first. Game counts are for this map only."
        />
        {data && (
          <div className="window-sample">
            <span>
              Ref: <strong>{data.reference.rounds}</strong> rounds ({gamesLabel(data.reference.games)})
            </span>
            <span>
              Current: <strong>{data.current.rounds}</strong> rounds ({gamesLabel(data.current.games)})
            </span>
          </div>
        )}
      </section>

      {data && (
        <section className="radar-filters" role="group" aria-label="Filter changes by status">
          <button
            type="button"
            className={`radar-chip ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            <span>All changes</span>
            <strong>{changed.length}</strong>
          </button>
          {(["new", "dropped", "more", "less"] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`radar-chip tone-${st} ${filter === st ? "active" : ""}`}
              onClick={() => setFilter(st)}
            >
              <span className="radar-dot" style={{ background: st === "new" || st === "more" ? STATUS_META[st].color : "transparent", borderColor: STATUS_META[st].color }} />
              <span>{STATUS_META[st].short}</span>
              <strong>{counts[st]}</strong>
            </button>
          ))}
          <span className="kept-summary">
            {kept} unchanged
            <InfoTip align="right" tip="Rehearsed placements that appeared in both splits with overlapping plausible ranges (the Wilson range, see the guide)." />
          </span>
        </section>
      )}

      {data?.tooThin && (
        <div className="notice-banner tone-warn">
          <div>
            <strong>Window too thin:</strong> under 40 rounds or under 3 games in at least one split. Treat every row as a lead to verify on VOD.
            {data.reason ? ` ${data.reason}` : ""}
          </div>
        </div>
      )}

      <main className="workspace">
        <MapView
          mapMeta={mapMeta}
          mapName={map}
          sites={sites}
          focusPoint={active ? { x: active.mx, y: active.my } : null}
          hoverInfo={hoverHud}
          catalog={catalog}
          note="Solid pins are new or rising setups; dashed rings are dropped or declining."
          legend={
            <>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: "#2ED598" }} /> New
              </span>
              <span className="legend-item">
                <span className="legend-ring" style={{ borderColor: "#FF6B6B" }} /> Dropped
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: "#2CC8E8" }} /> More
              </span>
              <span className="legend-item">
                <span className="legend-ring" style={{ borderColor: "#F2B544" }} /> Less
              </span>
            </>
          }
        >
          {/* Aim rays layer */}
          {filtered.map((item, idx) => {
            const isEmphasized = item === active || item === hoveredItem;
            const ray = aimRayEndpoint(item.mx, item.my, item.aim, isEmphasized ? 14 : 8);
            if (!ray) return null;
            const meta = STATUS_META[item.status as Exclude<RadarItem["status"], "kept">];
            return (
              <line
                key={`ray-${idx}`}
                x1={item.mx}
                y1={item.my}
                x2={ray.x2}
                y2={ray.y2}
                stroke={meta.color}
                strokeWidth={isEmphasized ? 0.9 : 0.45}
                strokeDasharray={item.status === "dropped" || item.status === "less" ? "1.6 1.2" : undefined}
                opacity={isEmphasized ? 0.95 : 0.35}
                strokeLinecap="round"
                pointerEvents="none"
              />
            );
          })}

          {filtered
            .map((item, idx) => ({ item, idx }))
            .sort((a, b) => {
              const pa = a.item === hoveredItem ? 2 : a.item === active ? 1 : 0;
              const pb = b.item === hoveredItem ? 2 : b.item === active ? 1 : 0;
              return pa - pb;
            })
            .map(({ item, idx }) => {
              const meta = STATUS_META[item.status as Exclude<RadarItem["status"], "kept">];
              const isSelected = item === active;
              const isHovered = item === hoveredItem;
              const filled = item.status === "new" || item.status === "more";
              return (
                <g
                  key={`rpin-${idx}`}
                  className={`map-pin ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                  onClick={() => setSel(item)}
                  onMouseEnter={() => setHovered(item)}
                  onMouseLeave={() => setHovered(null)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${idx + 1}. ${meta.short}: ${item.agentName} ${item.abilityName}`}
                  onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && setSel(item)}
                >
                  {(isSelected || isHovered) && <circle className="pin-halo" cx={item.mx} cy={item.my} r={5.4} stroke={meta.color} />}
                  <circle
                    className={filled ? "pin-dot" : "pin-ring"}
                    cx={item.mx}
                    cy={item.my}
                    r={isSelected ? 3.5 : 2.8}
                    fill={filled ? meta.color : "#0D1117"}
                    stroke={meta.color}
                    strokeWidth={filled ? 0.4 : 0.9}
                    strokeDasharray={filled ? undefined : "1.8 1"}
                  />
                  <text
                    className="pin-num"
                    x={item.mx}
                    y={item.my + 1.05}
                    textAnchor="middle"
                    fill={filled ? "#0B0F15" : meta.color}
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
        </MapView>

        <section className="playbook" aria-label="Changed placements">
          <div className="panel-head">
            <h2>{filter === "all" ? "What changed" : STATUS_META[filter].label}</h2>
            <span className="panel-count">{filtered.length} shown</span>
          </div>
          {data?.synthetic && (
            <div className="inline-synth">
              <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />
            </div>
          )}
          {!data && <p className="empty-list">Comparing splits...</p>}
          {data && (
            <>
              <ul className="playbook-list">
                {visibleRows.map((item, idx) => {
                  const meta = STATUS_META[item.status as Exclude<RadarItem["status"], "kept">];
                  const isSelected = item === active;
                  const isHovered = item === hoveredItem;
                  return (
                    <li key={`${item.ability}-${idx}`}>
                      <button
                        type="button"
                        className={`play-row ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                        onClick={() => setSel(item)}
                        onMouseEnter={() => setHovered(item)}
                        onMouseLeave={() => setHovered(null)}
                      >
                        <span className="row-index">{idx + 1}</span>
                        <AgentPortrait catalog={catalog} agentName={item.agentName} size="sm" />
                        <span className="row-main">
                          <span className="row-title-line">
                            <strong>{item.agentName} {item.abilityName}</strong>
                            <AbilityChip catalog={catalog} agentName={item.agentName} abilityName={item.abilityName} interactive={false} />
                          </span>
                          <span className="row-meta">
                            {item.callout ? `${item.callout} · ` : ""}
                            Ref {shortCount(item.ref)} to Now {shortCount(item.cur)}
                          </span>
                        </span>
                        <span className={`radar-tag tone-${item.status}`}>{meta.short}</span>
                      </button>
                    </li>
                  );
                })}
                {filtered.length === 0 && (
                  <li className="empty-list">
                    {filter === "all" ? "No new or dropped rehearsed placements between these splits." : STATUS_META[filter].empty}
                  </li>
                )}
              </ul>
              {filtered.length > visibleRows.length && (
                <button type="button" className="btn-link" onClick={() => setShowAllRows(true)}>
                  Show all {filtered.length} changes
                </button>
              )}
            </>
          )}
        </section>

        <aside className="inspector" aria-label="Change evidence">
          {active ? (
            <RadarDetail item={active} lowRate={lowRate || data?.lowRate} catalog={catalog} />
          ) : (
            <p className="empty-list">Select a changed placement to compare both splits.</p>
          )}
        </aside>
      </main>
    </div>
  );
}

function RadarDetail({
  item,
  lowRate,
  catalog,
}: {
  item: RadarItem & { callout?: string | null };
  lowRate?: boolean;
  catalog: AgentCatalog;
}) {
  const status = item.status as Exclude<RadarItem["status"], "kept">;
  const meta = STATUS_META[status];
  const ray = aimRayEndpoint(item.mx, item.my, item.aim);

  return (
    <div className="inspector-body">
      <div className="inspector-hero">
        <AgentPortrait catalog={catalog} agentName={item.agentName} size="lg" />
        <div className="inspector-titles">
          <div className="inspector-kicker">
            <span className={`radar-tag tone-${status}`}>{meta.short}</span>
            <RolePill catalog={catalog} agentName={item.agentName} />
            {item.callout && <span className="timing-tag">{item.callout}</span>}
          </div>
          <h2>{item.agentName} {item.abilityName}</h2>
          <AbilityChip catalog={catalog} agentName={item.agentName} abilityName={item.abilityName} showText />
        </div>
      </div>

      <p className="coach-sentence">
        {status === "new" && "Rehearsed in the current split, with zero matching casts from this spot and aim in the reference split."}
        {status === "dropped" && "Rehearsed in the reference split, but not cast from this spot and aim once in the current split."}
        {status === "more" && "Used in a clearly larger share of rounds now (their plausible ranges do not overlap)."}
        {status === "less" && "Used in a clearly smaller share of rounds now (their plausible ranges do not overlap)."}
      </p>

      <dl className="metric-grid">
        <div className="metric-box">
          <dt>Reference split</dt>
          <dd>{item.ref.rounds}/{item.ref.teamRounds}</dd>
          <span className="metric-sub">{item.ref.casts} {item.ref.casts === 1 ? "cast" : "casts"} · {gamesLabel(item.ref.games)}</span>
        </div>
        <div className="metric-box">
          <dt>Current split</dt>
          <dd>{item.cur.rounds}/{item.cur.teamRounds}</dd>
          <span className="metric-sub">{item.cur.casts} {item.cur.casts === 1 ? "cast" : "casts"} · {gamesLabel(item.cur.games)}</span>
        </div>
        {ray && (
          <div className="metric-box">
            <dt>Aim angle</dt>
            <dd className="metric-sm">{ray.screen.pitchLabel}</dd>
            <span className="metric-sub">Drawn on map</span>
          </div>
        )}
      </dl>

      <ComparisonBar
        primaryLabel="Current split"
        primaryRate={item.cur.rate ?? 0}
        primaryDetail={`${item.cur.rounds}/${item.cur.teamRounds}`}
        primaryInterval={item.cur.interval}
        baselineLabel="Reference split"
        baselineRate={item.ref.rate ?? 0}
        baselineDetail={`${item.ref.rounds}/${item.ref.teamRounds}`}
        baselineInterval={item.ref.interval}
        tone={status === "new" ? "new" : status === "dropped" ? "dropped" : "primary"}
      />

      <div className="inspector-section">
        <h3>Data scope and limits</h3>
        <div className="badge-row">
          {item.thin && <LimitBadge label="Window too thin" tip={BADGE_TIPS.windowThin} tone="warn" />}
          {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
          <LimitBadge label="Cast position only" tip={BADGE_TIPS.castOnly} />
        </div>
      </div>
    </div>
  );
}
