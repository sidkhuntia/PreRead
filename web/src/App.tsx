import { useEffect, useMemo, useState } from "react";
import { resolveAgent, ROLE_COLORS, useAgentCatalog, type AgentCatalog } from "./agents";
import { aimRayEndpoint, formatGapPp, gapPp, groupRoundsByGame } from "./aim";
import {
  loadInterpret,
  loadLeagues,
  loadMaps,
  loadMirror,
  loadPlacements,
  loadTeams,
  type InterpretSite,
  type League,
  type MirrorTeam,
  type Team,
} from "./api";
import { AbilityChip, AgentPortrait, RolePill } from "./components/AgentAvatar";
import { ComparisonBar } from "./components/ComparisonBar";
import { BADGE_TIPS, InfoTip, LimitBadge } from "./components/InfoTip";
import { InterpretTab } from "./components/InterpretTab";
import { MapView, type MapHoverInfo, type MapSiteMarker } from "./components/MapView";
import { RadarTab } from "./components/RadarTab";
import { ReplayTab } from "./components/ReplayTab";
import { QuickCueStrip, VisualGuideModal } from "./components/VisualGuide";
import { type Placement, type RoundRef } from "./data";
import { DEMO_GAME_ID, DEMO_SERIES_ID } from "./demoReplay";
import { pct, reliability, sentence } from "./format";
import { nearestCallout, resolveMap, resolvePoint, resolveSiteLabels, useMapCatalog } from "./maps";
import { computeSeekForCast, type ReplayTarget } from "./replay";

type Tab = "scout" | "window" | "radar" | "replay";
const TABS: { id: Tab; label: string; tip: string }[] = [
  { id: "scout", label: "Rehearsed placements", tip: "Stationary lineups and setups repeated across games, ranked against the league." },
  { id: "window", label: "Last 10 to 20 seconds", tip: "Which casts appeared just before past site hits on this map." },
  { id: "radar", label: "Change Radar", tip: "Setups added or dropped between two tournament splits." },
  { id: "replay", label: "Replay & Stats", tip: "Match scoreboards, round outcomes, and interactive 2D tactical minimap replay." },
];
type Mode = "scout" | "mirror";
const SIDES = ["Attack", "Defense"] as const;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function readInitialParam(key: string): string | null {
  try {
    return new URLSearchParams(window.location.search).get(key);
  } catch {
    return null;
  }
}

export default function App() {
  const catalog = useAgentCatalog();
  const mapCatalog = useMapCatalog();

  const [mode, setMode] = useState<Mode>(() => (readInitialParam("mode") === "mirror" ? "mirror" : "scout"));
  const [tab, setTab] = useState<Tab>(() => {
    const t = readInitialParam("tab");
    return t === "window" || t === "radar" || t === "replay" ? t : "scout";
  });
  const [replayTarget, setReplayTarget] = useState<ReplayTarget | null>(() => {
    const seriesId = readInitialParam("series");
    const gameId = readInitialParam("game");
    if (!seriesId || !gameId) return null;
    const roundRaw = Number(readInitialParam("round"));
    const tRaw = readInitialParam("t");
    const tNum = tRaw != null ? Number(tRaw) : null;
    return {
      seriesId,
      gameId,
      roundNo: Number.isFinite(roundRaw) && roundRaw >= 1 ? Math.round(roundRaw) : 1,
      seekMs: tNum != null && Number.isFinite(tNum) ? tNum : null,
    };
  });
  const [side, setSide] = useState<(typeof SIDES)[number]>(() =>
    readInitialParam("side") === "defense" ? "Defense" : "Attack",
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [maps, setMaps] = useState<string[]>(["lotus"]);
  const [map, setMap] = useState(() => readInitialParam("map") || "lotus");
  const [leagues, setLeagues] = useState<League[]>([]);
  const [league, setLeague] = useState("Game Changers NA");
  const [year, setYear] = useState("2026");
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState(() => readInitialParam("team") || "demo");
  const [items, setItems] = useState<Placement[]>([]);
  const [synthetic, setSynthetic] = useState(true);
  const [rawMapSites, setRawMapSites] = useState<InterpretSite[]>([]);
  const [mirror, setMirror] = useState<MirrorTeam[]>([]);
  const [onlyDistinct, setOnlyDistinct] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showCue, setShowCue] = useState(() => {
    try {
      return localStorage.getItem("preread:hide-cue") !== "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    loadMaps().then((m) => {
      if (m?.length) {
        setMaps(m);
        setMap((cur) => (m.includes(cur) ? cur : m.includes("lotus") ? "lotus" : m[0]));
      }
    });
    loadLeagues().then((l) => {
      if (l?.length) setLeagues(l);
    });
    loadMirror().then((m) => {
      if (m?.length) setMirror(m);
    });
  }, []);

  const mapMeta = useMemo(() => resolveMap(mapCatalog, map), [mapCatalog, map]);

  const mapSites: MapSiteMarker[] = useMemo(() => {
    const labels = resolveSiteLabels(mapMeta, rawMapSites);
    return rawMapSites.map((s) => {
      const pt = resolvePoint(mapMeta, s.mx, s.my, s.x, s.y);
      return {
        site: s.site,
        label: labels[s.site],
        mx: pt.mx,
        my: pt.my,
        rounds: s.rounds,
      };
    });
  }, [mapMeta, rawMapSites]);

  useEffect(() => {
    loadInterpret(map).then((res) => setRawMapSites(res.sites ?? []));
  }, [map]);

  useEffect(() => {
    if (mode === "mirror") {
      const own = mirror.filter((m) => m.games > 0);
      setTeams(own.map((m) => ({ id: m.id, name: m.name, games: m.games })));
      setTeam((cur) => (own.some((m) => m.id === cur) ? cur : own[0]?.id ?? "demo"));
      return;
    }
    loadTeams(map, league, year).then((t) => {
      if (t?.length) {
        setTeams(t);
        setTeam((cur) => (t.some((x) => x.id === cur) ? cur : t[0].id));
      } else {
        setTeams([]);
        setTeam("demo");
      }
    });
  }, [map, league, year, mode, mirror]);

  useEffect(() => {
    loadPlacements(team, map, side === "Attack" ? "attack" : "defense").then((r) => {
      setItems(r.placements);
      setSynthetic(r.synthetic);
      setSelected(null);
      setHoveredId(null);
      setAgentFilter("all");
    });
  }, [team, map, side]);

  // Keep key scouting filters and replay selection persisted in the URL so coaches can share direct views.
  useEffect(() => {
    try {
      const params = new URLSearchParams();
      params.set("mode", mode);
      params.set("tab", tab);
      params.set("map", map);
      params.set("side", side.toLowerCase());
      if (team && team !== "demo") params.set("team", team);
      if (tab === "replay" && replayTarget) {
        params.set("series", replayTarget.seriesId);
        params.set("game", replayTarget.gameId);
        params.set("round", String(replayTarget.roundNo));
        if (replayTarget.seekMs != null && Number.isFinite(replayTarget.seekMs)) {
          params.set("t", String(Math.round(replayTarget.seekMs)));
        }
      }
      const next = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, "", next);
    } catch {
      // Ignore history errors in restricted frames.
    }
  }, [mode, tab, map, side, team, replayTarget]);

  const openRoundInReplay = (p: Placement, ref: RoundRef) => {
    const seekMs = computeSeekForCast(ref.clockMs);
    setReplayTarget({
      seriesId: ref.seriesId ?? DEMO_SERIES_ID,
      gameId: ref.gameId ?? DEMO_GAME_ID,
      roundNo: ref.round,
      seekMs,
      highlightAbility: p.abilitySlug ?? p.ability,
      highlightAgent: p.agentSlug ?? p.agent,
      highlightCastMs: ref.clockMs ?? null,
    });
    setTab("replay");
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      // Ignore scroll errors in non-browser test environments.
    }
  };

  const baseShown = useMemo(
    () => (onlyDistinct ? items.filter((p) => p.distinctive) : items),
    [items, onlyDistinct],
  );
  const hiddenDefaultCount = items.length - items.filter((p) => p.distinctive).length;

  const agentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of baseShown) {
      counts.set(p.agent, (counts.get(p.agent) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [baseShown]);

  const shown = useMemo(
    () =>
      (agentFilter === "all" ? baseShown : baseShown.filter((p) => p.agent === agentFilter)).map((p) => {
        const pt = resolvePoint(mapMeta, p.x, p.y, p.gx, p.gy);
        return {
          ...p,
          x: pt.mx,
          y: pt.my,
          callout: nearestCallout(mapMeta, p.gx, p.gy),
        };
      }),
    [baseShown, agentFilter, mapMeta],
  );

  const current = shown.find((p) => p.id === selected) ?? shown[0] ?? null;
  const hovered = shown.find((p) => p.id === hoveredId) ?? null;
  const lowRate = mode === "mirror" && !!mirror.find((m) => m.id === team)?.lowRate;
  const years = leagues.find((l) => l.league === league)?.years ?? [year];
  const activeTeamName = teams.find((t) => t.id === team)?.name ?? (mode === "mirror" ? "Cloud9" : "Demo opponent");

  // Summary metrics for the scouting brief strip.
  const buyCount = shown.filter((p) => p.buyPhase).length;
  const liveCount = shown.length - buyCount;
  const topRead = useMemo(() => {
    if (!shown.length) return null;
    return [...shown].sort((a, b) => {
      const ra = a.teamTrials ? a.teamHits / a.teamTrials - a.leagueRate : 0;
      const rb = b.teamTrials ? b.teamHits / b.teamTrials - b.leagueRate : 0;
      return rb - ra;
    })[0];
  }, [shown]);

  const dismissCue = () => {
    setShowCue(false);
    try {
      localStorage.setItem("preread:hide-cue", "1");
    } catch {
      // Ignore storage errors.
    }
  };

  const hoverHud: MapHoverInfo | null = hovered
    ? {
        agent: hovered.agent,
        ability: hovered.ability,
        title: hovered.label,
        subtitle: [
          hovered.callout,
          `${hovered.casts} casts · ${hovered.games} games`,
          hovered.buyPhase ? "Buy phase" : "Live round",
        ]
          .filter(Boolean)
          .join(" · "),
        metric: hovered.teamTrials
          ? `${pct(hovered.teamHits / hovered.teamTrials)} vs ${pct(hovered.leagueRate)} league`
          : undefined,
      }
    : null;

  return (
    <div className="app" data-mode={mode}>
      <header className="topbar">
        <div className="brand-block">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 28 28">
              <polygon points="14,2 26,9 26,19 14,26 2,19 2,9" fill="none" stroke="currentColor" strokeWidth="2" />
              <line x1="14" y1="14" x2="22" y2="8" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="14" cy="14" r="3" fill="var(--accent)" />
            </svg>
          </span>
          <div className="brand-text">
            <h1>PreRead</h1>
            <p className="tagline">
              {mode === "mirror"
                ? "Self-scout mirror: what opponents read from Cloud9 utility."
                : "What their utility gives away, before the execute."}
            </p>
          </div>
        </div>

        <div className="topbar-actions">
          <div role="group" aria-label="Scouting mode" className="mode-switch">
            <button type="button" aria-pressed={mode === "scout"} onClick={() => setMode("scout")}>
              Scout opponent
            </button>
            <button type="button" aria-pressed={mode === "mirror"} onClick={() => setMode("mirror")}>
              Mirror on Cloud9
            </button>
          </div>

          {synthetic && <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />}

          <button type="button" className="btn-guide" onClick={() => setGuideOpen(true)}>
            <span className="guide-q" aria-hidden="true">?</span>
            Guide
          </button>
        </div>
      </header>

      <section className="filter-rail" aria-label="Match scope">
        {mode === "scout" && (
          <>
            <label className="filter-field">
              <span>League</span>
              <select
                value={league}
                onChange={(e) => {
                  setLeague(e.target.value);
                  setYear(leagues.find((l) => l.league === e.target.value)?.years[0] ?? year);
                }}
              >
                {leagues.length === 0 && <option>{league}</option>}
                {leagues.map((l) => (
                  <option key={l.league} value={l.league}>
                    {l.league}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field narrow">
              <span>Season</span>
              <select value={year} onChange={(e) => setYear(e.target.value)}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}

        <label className="filter-field wide">
          <span>{mode === "mirror" ? "Cloud9 roster" : "Team"}</span>
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            {teams.length === 0 && <option value="demo">Demo opponent</option>}
            {teams.map((tm) => (
              <option key={tm.id} value={tm.id}>
                {tm.name} ({tm.games} games)
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span>Map</span>
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            {maps.map((m) => (
              <option key={m} value={m}>
                {cap(m)}
              </option>
            ))}
          </select>
        </label>

        {tab !== "window" && tab !== "replay" && (
          <div className="filter-field">
            <span>Side</span>
            <div role="group" aria-label="Side" className="side-switch">
              {SIDES.map((s) => (
                <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "scout" && (
          <label className="filter-toggle">
            <input type="checkbox" checked={onlyDistinct} onChange={(e) => setOnlyDistinct(e.target.checked)} />
            <span>Hide spots most teams use</span>
            <InfoTip
              align="right"
              label="Why hide common spots?"
              tip="Hides default spots that the rest of the league casts at similar rates, so only this team's rehearsed signatures remain."
            />
          </label>
        )}
      </section>

      <nav className="tab-bar" role="tablist" aria-label="Scouting views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            title={t.tip}
          >
            <span>{t.label}</span>
            {t.id === "scout" && <span className="tab-count">{shown.length}</span>}
          </button>
        ))}
      </nav>

      {mode === "mirror" && (
        <div className="mirror-banner">
          <span>
            Mirror view: showing what an opponent prepping for <strong>{activeTeamName}</strong> on <strong>{cap(map)}</strong> can read from the exact same match data.
          </span>
          {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
        </div>
      )}

      {showCue && (
        <QuickCueStrip tab={tab} onDismiss={dismissCue} onOpenGuide={() => setGuideOpen(true)} />
      )}

      {tab === "radar" && (
        <RadarTab
          lowRate={lowRate}
          team={team}
          map={map}
          side={side === "Attack" ? "attack" : "defense"}
          mapMeta={mapMeta}
          catalog={catalog}
          sites={mapSites}
        />
      )}

      {tab === "window" && (
        <InterpretTab lowRate={lowRate} map={map} team={team} mapMeta={mapMeta} catalog={catalog} />
      )}

      {tab === "replay" && (
        <ReplayTab
          map={map}
          team={team}
          mapCatalog={mapCatalog}
          catalog={catalog}
          sites={mapSites}
          target={replayTarget}
          onTargetChange={setReplayTarget}
        />
      )}

      {tab === "scout" && (
        <div className="tab-body">
          <section className="insight-strip" aria-label="Scouting brief">
            <div className="insight-card">
              <div className="insight-label">
                <span>{onlyDistinct ? "Distinctive setups" : "All rehearsed setups"}</span>
                <InfoTip
                  align="left"
                  tip="Stationary casts repeated across at least 2 games from the same spot and aim angle."
                />
              </div>
              <div className="insight-value-row">
                <strong className="insight-num">{shown.length}</strong>
                <span className="insight-meta">
                  {onlyDistinct && hiddenDefaultCount > 0
                    ? `${hiddenDefaultCount} common default${hiddenDefaultCount === 1 ? "" : "s"} hidden`
                    : `${cap(map)} ${side.toLowerCase()}`}
                </span>
              </div>
            </div>

            <div className="insight-card">
              <div className="insight-label">
                <span>Biggest scouting read</span>
                <InfoTip
                  align="center"
                  tip="Highest percentage-point gap between this team and other teams on the same map and side. Click to inspect."
                />
              </div>
              {topRead ? (
                <button
                  type="button"
                  className="insight-spotlight"
                  onClick={() => setSelected(topRead.id)}
                >
                  <AgentPortrait catalog={catalog} agentName={topRead.agent} size="xs" />
                  <span className="spotlight-text">
                    <strong>{topRead.label}</strong>
                    <span>
                      {topRead.teamTrials
                        ? `${pct(topRead.teamHits / topRead.teamTrials)} vs ${pct(topRead.leagueRate)} league (${formatGapPp(topRead.teamHits / topRead.teamTrials, topRead.leagueRate)})`
                        : `${topRead.casts} casts in ${topRead.games} games`}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="insight-value-row">
                  <span className="insight-muted">No distinctive setups found</span>
                </div>
              )}
            </div>

            <div className="insight-card">
              <div className="insight-label">
                <span>Round timing split</span>
                <InfoTip
                  align="right"
                  tip="Separates buy-phase utility (pre-round walls, trips, early smokes) from mid-round executes and lineups."
                />
              </div>
              {shown.length > 0 ? (
                <div className="timing-split">
                  <div className="timing-split-nums">
                    <span>
                      <strong>{buyCount}</strong> buy phase
                    </span>
                    <span>
                      <strong>{liveCount}</strong> live round
                    </span>
                  </div>
                  <div className="timing-track" aria-hidden="true">
                    <span
                      className="timing-buy"
                      style={{ width: `${Math.round((buyCount / shown.length) * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="insight-value-row">
                  <span className="insight-muted">No timing data</span>
                </div>
              )}
            </div>
          </section>

          {agentCounts.length > 1 && (
            <div className="agent-filter-bar" role="group" aria-label="Filter by agent">
              <button
                type="button"
                className={`agent-pill ${agentFilter === "all" ? "active" : ""}`}
                onClick={() => setAgentFilter("all")}
              >
                <span>All agents</span>
                <strong>{baseShown.length}</strong>
              </button>
              {agentCounts.map(([agentName, count]) => (
                <button
                  key={agentName}
                  type="button"
                  className={`agent-pill ${agentFilter === agentName ? "active" : ""}`}
                  onClick={() => setAgentFilter(agentName)}
                >
                  <AgentPortrait catalog={catalog} agentName={agentName} size="xs" />
                  <span>{agentName}</span>
                  <strong>{count}</strong>
                </button>
              ))}
            </div>
          )}

          <main className="workspace">
            <MapView
              mapMeta={mapMeta}
              mapName={map}
              sites={mapSites}
              focusPoint={current ? { x: current.x, y: current.y } : null}
              hoverInfo={hoverHud}
              catalog={catalog}
              note="Marker size scales with cast count; arrow shows average aim direction."
              legend={
                <>
                  {(["Controller", "Sentinel", "Initiator", "Duelist"] as const).map((role) => (
                    <span key={role} className="legend-item">
                      <span className="legend-dot" style={{ background: ROLE_COLORS[role] }} /> {role}
                    </span>
                  ))}
                </>
              }
            >
              {/* Directional aim rays layer */}
              {shown.map((p) => {
                const isEmphasized = p.id === current?.id || p.id === hoveredId;
                const ray = aimRayEndpoint(p.x, p.y, p.aim, isEmphasized ? 15 : 8.5);
                if (!ray) return null;
                const agentMeta = resolveAgent(catalog, p.agent);
                const angleDeg = (Math.atan2(ray.screen.dy, ray.screen.dx) * 180) / Math.PI;
                return (
                  <g key={`ray-${p.id}`} pointerEvents="none">
                    <line
                      x1={p.x}
                      y1={p.y}
                      x2={ray.x2}
                      y2={ray.y2}
                      stroke={agentMeta.color}
                      strokeWidth={isEmphasized ? 0.95 : 0.45}
                      strokeDasharray={isEmphasized ? undefined : "1.4 1.2"}
                      opacity={isEmphasized ? 0.95 : 0.38}
                      strokeLinecap="round"
                    />
                    {isEmphasized && (
                      <polygon
                        points="0,-1.4 3,0 0,1.4"
                        fill={agentMeta.color}
                        transform={`translate(${ray.x2}, ${ray.y2}) rotate(${angleDeg})`}
                      />
                    )}
                  </g>
                );
              })}

              {/* Numbered role-colored cast markers (selected/hovered rendered last so they stay on top) */}
              {shown
                .map((p, i) => ({ p, i }))
                .sort((a, b) => {
                  const pa = a.p.id === hoveredId ? 2 : a.p.id === current?.id ? 1 : 0;
                  const pb = b.p.id === hoveredId ? 2 : b.p.id === current?.id ? 1 : 0;
                  return pa - pb;
                })
                .map(({ p, i }) => {
                  const isSelected = p.id === current?.id;
                  const isHovered = p.id === hoveredId;
                  const agentMeta = resolveAgent(catalog, p.agent);
                  const radius = 2.4 + Math.min(p.casts, 16) / 10;
                  return (
                    <g
                      key={p.id}
                      className={`map-pin ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                      onClick={() => setSelected(p.id)}
                      onMouseEnter={() => setHoveredId(p.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      tabIndex={0}
                      role="button"
                      aria-label={`Placement ${i + 1}: ${p.label}`}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelected(p.id)}
                    >
                      {(isSelected || isHovered) && (
                        <circle className="pin-halo" cx={p.x} cy={p.y} r={radius + 2.1} stroke={agentMeta.color} />
                      )}
                      <circle
                        className="pin-dot"
                        cx={p.x}
                        cy={p.y}
                        r={isSelected ? radius + 0.5 : radius}
                        fill={agentMeta.color}
                      />
                      <text className="pin-num" x={p.x} y={p.y + 1.05} textAnchor="middle">
                        {i + 1}
                      </text>
                    </g>
                  );
                })}
            </MapView>

            <section className="playbook" aria-label="Rehearsed placements list">
              <div className="panel-head">
                <h2>Rehearsed placements</h2>
                <span className="panel-count">{shown.length} ranked</span>
              </div>
              <ul className="playbook-list">
                {shown.map((p, i) => {
                  const isSelected = p.id === current?.id;
                  const isHovered = p.id === hoveredId;
                  const rate = p.teamTrials ? p.teamHits / p.teamTrials : null;
                  const pp = rate !== null ? gapPp(rate, p.leagueRate) : null;
                  const rel = reliability(p.games);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={`play-row ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
                        onClick={() => setSelected(p.id)}
                        onMouseEnter={() => setHoveredId(p.id)}
                        onMouseLeave={() => setHoveredId(null)}
                      >
                        <span className="row-index">{i + 1}</span>
                        <AgentPortrait catalog={catalog} agentName={p.agent} size="sm" />
                        <span className="row-main">
                          <span className="row-title-line">
                            <strong>{p.label}</strong>
                            <AbilityChip catalog={catalog} agentName={p.agent} abilityName={p.ability} interactive={false} />
                          </span>
                          <span className="row-meta">
                            <span className="rel-pips" aria-hidden="true" title={`${rel} (${p.games} games)`}>
                              <span className="pip on" />
                              <span className={`pip ${p.games >= 2 ? "on" : ""}`} />
                              <span className={`pip ${p.games >= 3 ? "on" : ""}`} />
                            </span>
                            <span>
                              {p.callout ? `${p.callout} · ` : ""}
                              {p.casts} casts · {p.games}g
                            </span>
                            {p.buyPhase && <span className="mini-tag">Buy</span>}
                            {!p.distinctive && <span className="mini-tag muted">Common</span>}
                          </span>
                        </span>
                        {rate !== null && pp !== null && (
                          <span className="row-stat">
                            <strong className={pp >= 15 ? "stat-strong" : pp > 0 ? "stat-pos" : "stat-flat"}>
                              {formatGapPp(rate, p.leagueRate)}
                            </strong>
                            <small>{pct(rate)} team</small>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {shown.length === 0 && (
                  <li className="empty-list">
                    No repeated placements match these filters.
                    {onlyDistinct && hiddenDefaultCount > 0 && (
                      <button type="button" className="btn-link inline" onClick={() => setOnlyDistinct(false)}>
                        Show {hiddenDefaultCount} common spots
                      </button>
                    )}
                  </li>
                )}
              </ul>
            </section>

            <Evidence p={current} catalog={catalog} onOpenRound={openRoundInReplay} />
          </main>
        </div>
      )}

      <footer className="app-footer">
        <p>
          PreRead isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views or opinions of Riot Games or
          anyone officially involved in producing or managing Riot Games properties. Agent visuals and minimaps loaded live from valorant-api.com.
        </p>
        <button type="button" className="btn-link" onClick={() => setGuideOpen(true)}>
          Method and badges
        </button>
      </footer>

      <VisualGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

function Evidence({
  p,
  catalog,
  onOpenRound,
}: {
  p: (Placement & { callout?: string | null }) | null;
  catalog: AgentCatalog;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
}) {
  const [expandedRounds, setExpandedRounds] = useState(false);

  useEffect(() => {
    setExpandedRounds(false);
  }, [p?.id]);

  if (!p) {
    return (
      <aside className="inspector" aria-label="Evidence">
        <p className="empty-list">Select a placement on the map or list to inspect counts, league comparison, and rounds.</p>
      </aside>
    );
  }

  const rate = p.teamTrials ? p.teamHits / p.teamTrials : null;
  const rel = reliability(p.games);
  const ray = aimRayEndpoint(p.x, p.y, p.aim);
  const grouped = groupRoundsByGame(p.roundRefs);
  const visibleGroups = expandedRounds ? grouped : grouped.slice(0, 4);
  const hiddenGames = grouped.length - visibleGroups.length;

  const landingTip =
    p.landing === "damage-confirmed"
      ? BADGE_TIPS.damageConfirmed
      : p.landing === "estimated"
        ? BADGE_TIPS.estimated
        : BADGE_TIPS.aimOnly;

  return (
    <aside className="inspector" aria-label="Evidence">
      <div className="inspector-body">
        <div className="inspector-hero">
          <AgentPortrait catalog={catalog} agentName={p.agent} size="lg" />
          <div className="inspector-titles">
            <div className="inspector-kicker">
              <RolePill catalog={catalog} agentName={p.agent} />
              <span className={`timing-tag ${p.buyPhase ? "buy" : "live"}`}>
                {p.buyPhase ? "Buy phase setup" : "Live round cast"}
              </span>
              {p.callout && <span className="timing-tag">{p.callout}</span>}
            </div>
            <h2>{p.label}</h2>
            <AbilityChip catalog={catalog} agentName={p.agent} abilityName={p.ability} showText />
          </div>
        </div>

        <p className="coach-sentence">{sentence(p)}</p>

        <dl className="metric-grid">
          <div className="metric-box">
            <dt>Casts</dt>
            <dd>{p.casts}</dd>
          </div>
          <div className="metric-box">
            <dt>Rounds</dt>
            <dd>{p.rounds}</dd>
          </div>
          <div className="metric-box">
            <dt>Games</dt>
            <dd>{p.games}</dd>
          </div>
          {ray && (
            <div className="metric-box">
              <dt>Aim pitch</dt>
              <dd className="metric-sm">{ray.screen.pitchLabel}</dd>
            </div>
          )}
        </dl>

        {rate !== null && (
          <ComparisonBar
            primaryLabel="This team"
            primaryRate={rate}
            primaryDetail={`${p.teamHits} of ${p.teamTrials} rounds`}
            primaryInterval={p.interval}
            baselineLabel="Rest of league"
            baselineRate={p.leagueRate}
          />
        )}

        <div className="inspector-section">
          <h3>Confidence and data limits</h3>
          <div className="badge-row">
            <LimitBadge
              label={rel === "reliable" ? `Reliable (${p.games} games)` : `Early signal (${p.games} games)`}
              tip={rel === "reliable" ? BADGE_TIPS.reliable : BADGE_TIPS.earlySignal}
              tone={rel === "reliable" ? "ok" : "warn"}
            />
            {p.buyPhase && <LimitBadge label="Placed before the round" tip={BADGE_TIPS.buyPhase} tone="info" />}
            <LimitBadge
              label={`Landing: ${p.landing}`}
              tip={landingTip}
              tone={p.landing === "damage-confirmed" ? "ok" : "neutral"}
            />
            <LimitBadge label="Cast position only" tip={BADGE_TIPS.castOnly} />
            {p.lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
            {p.visibleFrom && (
              <LimitBadge
                label={`Visible from ${p.visibleFrom}`}
                tip={`Defenders positioned near ${p.visibleFrom} can spot this utility in-game.`}
                tone="info"
              />
            )}
          </div>
        </div>

        <div className="inspector-section">
          <div className="section-head">
            <h3>Rounds to watch</h3>
            <span className="section-meta">
              {p.roundRefs.length} rounds across {grouped.length} {grouped.length === 1 ? "game" : "games"}
            </span>
          </div>

          <ul className="game-groups">
            {visibleGroups.map((g) => (
              <li key={g.game} className="game-group">
                <div className="game-group-head">
                  <strong>{g.game}</strong>
                  <span>{g.rounds.length} {g.rounds.length === 1 ? "round" : "rounds"}</span>
                </div>
                <div className="round-chips">
                  {g.rounds.map((r) => (
                    <button
                      key={`${g.game}-${r.round}-${r.clock}`}
                      type="button"
                      className="round-chip-btn"
                      onClick={() => onOpenRound(p, r)}
                      title={`Open ${g.game} Round ${r.round} (${r.clock}) in 2D replay`}
                    >
                      <strong>R{r.round}</strong>
                      <span>{r.clock}</span>
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>

          {hiddenGames > 0 && (
            <button type="button" className="btn-link" onClick={() => setExpandedRounds(true)}>
              Show all {grouped.length} games ({p.roundRefs.length} rounds)
            </button>
          )}
          {expandedRounds && grouped.length > 4 && (
            <button type="button" className="btn-link" onClick={() => setExpandedRounds(false)}>
              Show fewer games
            </button>
          )}
        </div>

        <div className="replay-cta-box">
          <button
            type="button"
            className="btn-primary"
            disabled={p.roundRefs.length === 0}
            onClick={() => {
              const firstRef = p.roundRefs[0];
              if (firstRef) onOpenRound(p, firstRef);
            }}
          >
            Watch in 2D replay
          </button>
          <span className="replay-cta-note">
            {p.roundRefs[0]
              ? `Opens ${p.roundRefs[0].game} R${p.roundRefs[0].round} (${p.roundRefs[0].clock}) with a 2s lead-in. Broadcast VOD timestamp sync remains gated (Gate 4 open).`
              : "No round references available. Broadcast VOD timestamp sync remains gated (Gate 4 open)."}
          </span>
        </div>
      </div>
    </aside>
  );
}
