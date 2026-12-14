import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { resolveAgent, ROLE_COLORS, useAgentCatalog, type AgentCatalog } from "./agents";
import { nextTabIndex } from "./a11y";
import { aimRayEndpoint, formatGapPp, gapPp, groupRoundsByGame } from "./aim";
import {
  forceDemo,
  isJudge,
  replaysAvailable,
  loadInterpret,
  loadLeagues,
  loadMaps,
  loadMirror,
  loadPlacements,
  loadTeams,
  SnapshotError,
  type InterpretSite,
  type League,
  type MirrorTeam,
  type Team,
} from "./api";
import { AbilityChip, AgentPortrait, RolePill } from "./components/AgentAvatar";
import { AuditTab } from "./components/AuditTab";
import { BriefTab, type ExploreTarget } from "./components/BriefTab";
import { ComparisonBar } from "./components/ComparisonBar";
import { BADGE_TIPS, InfoTip, LimitBadge, ViewTab } from "./components/InfoTip";
import { InterpretTab } from "./components/InterpretTab";
import { MapView, type MapHoverInfo, type MapSiteMarker } from "./components/MapView";
import { emptyFilters, PatternControls, PatternsTab, readFilters, usePatterns, writeFilters } from "./components/PatternsTab";
import { RadarTab } from "./components/RadarTab";
import { ReplayTab } from "./components/ReplayTab";
import { SnapshotNotice } from "./components/SnapshotNotice";
import { QuickCueStrip, VisualGuideModal } from "./components/VisualGuide";
import type { Located } from "./brief";
import { type Placement, type RoundRef } from "./data";
import { gamesLabel, pct, reliability, sentence } from "./format";
import { nearestCallout, resolveMap, resolvePoint, resolveSiteLabels, useMapCatalog } from "./maps";
import { parseReplayLink, replayTargetForRound, type RawReplayLink, type ReplayTarget } from "./replay";
import { buildViewSearch, parseInitialView, pickLeagueYear, pickMirrorTeam, pickOpponent, type Mode, type Tab } from "./selection";

/** The window tab is not a main tab any more: it lives under Guide > Research results, and old links still open it. */
type MainTab = Exclude<Tab, "window">;
/** Patterns reads the local match service (or the synthetic demo rounds), so it is absent from the judges' snapshot. */
const patternsAvailable = !isJudge();
const BRIEF_TAB = { id: "brief" as Tab, label: "Brief", tip: "The short version: what to prepare for, with the rounds to watch." };
const EXPLORE_TABS: { id: MainTab; label: string; tip: string }[] = [
  { id: "scout", label: "All placements", tip: "Every stationary lineup repeated across games, ranked against the league." },
  { id: "patterns", label: "Patterns", tip: "Compare ability use across teams, events and games." },
  { id: "radar", label: "Split changes", tip: "Setups added or dropped between two tournament splits." },
  {
    id: "replay",
    label: replaysAvailable() ? "Replay and stats" : "Match stats",
    tip: replaysAvailable()
      ? "Scoreboards, round outcomes and the 2D minimap replay."
      : "Scoreboards and round results for each game.",
  },
];
const SIDES = ["Attack", "Defense"] as const;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function readInitialReplay() {
  try {
    return parseReplayLink(window.location.search, { judge: isJudge(), demoOnly: forceDemo() });
  } catch {
    return parseReplayLink("");
  }
}

function readInitialView() {
  try {
    return parseInitialView(window.location.search, { patterns: patternsAvailable });
  } catch {
    return parseInitialView("");
  }
}

export default function App() {
  const catalog = useAgentCatalog();
  const mapCatalog = useMapCatalog();

  const initial = useRef(readInitialView()).current;
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [patternFilters, setPatternFilters] = useState(() => readFilters(new URLSearchParams(window.location.search)));
  const [patternReplay, setPatternReplay] = useState(
    () => patternsAvailable && initial.tab === "replay" && new URLSearchParams(window.location.search).get("source") === "patterns",
  );
  const patterns = tab === "patterns";
  const reviewingPattern = tab === "replay" && patternReplay;
  const initialReplay = useRef(readInitialReplay()).current;
  const [replayTarget, setReplayTarget] = useState<ReplayTarget | null>(initialReplay.kind === "ok" ? initialReplay.target : null);
  /** Why the replay named in the link cannot be opened. Nothing is opened in its place until the user picks something. */
  const [replayProblem, setReplayProblem] = useState<{ reason: string; raw: RawReplayLink } | null>(
    initialReplay.kind === "invalid" ? { reason: initialReplay.reason, raw: initialReplay.raw } : null,
  );
  /** Bumped when the view changes under the person's focus, so focus lands on the new view instead of a removed control. */
  const [focusTick, setFocusTick] = useState(0);
  const moveFocusToView = () => setFocusTick((n) => n + 1);
  const changeReplayTarget = (next: ReplayTarget) => {
    // Picking a way out of an unopenable link replaces the box that held focus.
    if (replayProblem) moveFocusToView();
    setReplayProblem(null);
    setReplayTarget(next);
  };
  const [side, setSide] = useState<(typeof SIDES)[number]>(initial.side);
  const [selected, setSelected] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [maps, setMaps] = useState<string[]>(["lotus"]);
  const [map, setMap] = useState(initial.map);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [league, setLeague] = useState("Game Changers NA");
  const [year, setYear] = useState("2026");
  const wanted = useRef({ league, year });
  wanted.current = { league, year };
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState(initial.team);
  const [items, setItems] = useState<Placement[]>([]);
  const [synthetic, setSynthetic] = useState(false);
  const [reload, setReload] = useState(0);
  const [bootError, setBootError] = useState<unknown>(null);
  const [teamsError, setTeamsError] = useState<unknown>(null);
  const [placeError, setPlaceError] = useState<unknown>(null);
  const [placeLoading, setPlaceLoading] = useState(true);
  const [sitesError, setSitesError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rawMapSites, setRawMapSites] = useState<InterpretSite[]>([]);
  const [mirror, setMirror] = useState<MirrorTeam[]>([]);
  /** False until the Cloud9 roster list has loaded, so a team named in the link is not dropped while it is empty. */
  const [mirrorReady, setMirrorReady] = useState(false);
  const [onlyDistinct, setOnlyDistinct] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const appRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const guideOpener = useRef<HTMLElement | null>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const [showCue, setShowCue] = useState(() => {
    try {
      return localStorage.getItem("preread:hide-cue") !== "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let live = true;
    setBootError(null);
    Promise.all([loadMaps(), loadLeagues(), loadMirror()])
      .then(([m, l, mi]) => {
        if (!live) return;
        if (m.length) {
          setMaps(m);
          setMap((cur) => (m.includes(cur) ? cur : m.includes("lotus") ? "lotus" : m[0]));
        }
        if (l.length) {
          setLeagues(l);
          const pick = pickLeagueYear(l, wanted.current);
          setLeague(pick.league);
          setYear(pick.year);
        }
        setMirror(mi);
        setMirrorReady(true);
      })
      .catch((e) => live && setBootError(e));
    return () => {
      live = false;
    };
  }, [reload]);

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
    let live = true;
    if (patterns) return;
    setSitesError(null);
    loadInterpret(map)
      .then((res) => live && setRawMapSites(res.sites ?? []))
      .catch((e) => {
        if (!live) return;
        setRawMapSites([]);
        setSitesError(e);
      });
    return () => {
      live = false;
    };
  }, [map, reload, patterns]);

  useEffect(() => {
    let live = true;
    if (patterns || reviewingPattern) return;
    setTeamsError(null);
    if (mode === "mirror") {
      if (!mirrorReady) return;
      const own = mirror.filter((m) => m.games > 0).map((m) => ({ id: m.id, name: m.name, games: m.games }));
      setTeams(own);
      setTeam((cur) => pickMirrorTeam(own, cur));
      return;
    }
    loadTeams(map, league, year)
      .then((t) => {
        if (!live) return;
        setTeams(t);
        setTeam((cur) => pickOpponent(t, cur));
      })
      .catch((e) => {
        if (!live) return;
        setTeams([]);
        setTeam("");
        setTeamsError(e);
      });
    return () => {
      live = false;
    };
  }, [map, league, year, mode, mirror, mirrorReady, reload, patterns, reviewingPattern]);

  useEffect(() => {
    let live = true;
    setSelected(null);
    setHoveredId(null);
    setAgentFilter("all");
    setPlaceError(null);
    if (!team || patterns || reviewingPattern) {
      setItems([]);
      setPlaceLoading(false);
      return;
    }
    setPlaceLoading(true);
    loadPlacements(team, map, side === "Attack" ? "attack" : "defense")
      .then((r) => {
        if (!live) return;
        setItems(r.placements);
        setSynthetic(r.synthetic);
        setPlaceLoading(false);
      })
      .catch((e) => {
        if (!live) return;
        setItems([]);
        setPlaceError(e);
        setPlaceLoading(false);
      });
    return () => {
      live = false;
    };
  }, [team, map, side, reload, patterns, reviewingPattern]);

  // Keep key scouting filters and replay selection persisted in the URL so coaches can share direct views.
  useEffect(() => {
    try {
      const params = new URLSearchParams(
        buildViewSearch({ mode, tab, map, side, team: patterns || reviewingPattern ? "" : team, replay: replayTarget }),
      );
      if (patterns || reviewingPattern) {
        if (reviewingPattern) params.set("source", "patterns");
        writeFilters(params, patternFilters);
      }
      // A replay link that could not be opened stays in the address bar as written, so it can be read, fixed or reported.
      if (replayProblem && tab === "replay") {
        for (const [key, value] of Object.entries(replayProblem.raw)) if (value !== null) params.set(key, value);
      }
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    } catch {
      // Ignore history errors in restricted frames.
    }
  }, [mode, tab, map, side, team, replayTarget, replayProblem, patterns, reviewingPattern, patternFilters]);

  /** While the Guide is open the page behind it is inert; closing it hands focus back to the control that opened it. */
  useEffect(() => {
    appRef.current?.toggleAttribute("inert", guideOpen);
    if (guideOpen) return;
    const opener = guideOpener.current;
    guideOpener.current = null;
    if (opener?.isConnected) opener.focus();
  }, [guideOpen]);

  // Declared after the Guide effect above, so the page is no longer inert when focus moves.
  useEffect(() => {
    if (focusTick > 0) panelRef.current?.focus({ preventScroll: true });
  }, [focusTick]);

  const openGuide = () => {
    guideOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setGuideOpen(true);
  };

  const openRoundInReplay = (p: Placement, ref: RoundRef) => {
    if (!ref.seriesId || !ref.gameId) {
      setActionError(
        isJudge()
          ? `Round ${ref.round} has no match link in this snapshot, so its match stats cannot be opened. Nothing synthetic is shown instead.`
          : `Round ${ref.round} has no match link, so it cannot be opened. No other game is shown in its place.`,
      );
      return;
    }
    setPatternReplay(false);
    setActionError(null);
    // A chain-end round seeks to its clock but highlights nothing: its final agent and ability are not known.
    const next = replayTargetForRound(ref, { ability: p.abilitySlug ?? p.ability, agent: p.agentSlug ?? p.agent });
    if (!next) return;
    changeReplayTarget(next);
    setTab("replay");
    moveFocusToView();
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      // Ignore scroll errors in non-browser test environments.
    }
  };

  /** Go to a view. Opponent views and Patterns open in scout mode, "mirror" opens the Audit. Leaving a pattern replay clears it. */
  const navigate = (view: Tab | "mirror", opponentBrief = false) => {
    const nextMode: Mode = view === "mirror" ? "mirror" : view === "patterns" || (view === "brief" && opponentBrief) ? "scout" : mode;
    if (nextMode !== mode) {
      setItems([]);
      setTeams([]);
      setTeam("");
      setMode(nextMode);
      setReplayTarget(null);
    }
    if (view !== "replay" && patternReplay) {
      setPatternReplay(false);
      setReplayTarget(null);
    }
    setTab(view === "mirror" ? "brief" : view);
    try {
      window.scrollTo({ top: 0 });
    } catch {
      // Ignore scroll errors in non-browser test environments.
    }
  };

  /** The two ways to use the tool each open on their main view: the Audit in mirror mode, the Brief for an opponent. */
  const switchMode = (next: Mode) => navigate(next === "mirror" ? "mirror" : "brief", true);

  const exploreFrom = (next: ExploreTarget | "window", placementId?: number) => {
    if (placementId !== undefined) {
      setOnlyDistinct(false);
      setSelected(placementId);
    }
    setTab(next);
    moveFocusToView();
    try {
      window.scrollTo({ top: 0 });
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

  const located: Located[] = useMemo(
    () =>
      items.map((p) => {
        const pt = resolvePoint(mapMeta, p.x, p.y, p.gx, p.gy);
        return { ...p, x: pt.mx, y: pt.my, callout: nearestCallout(mapMeta, p.gx, p.gy) };
      }),
    [items, mapMeta],
  );
  const shown = useMemo(
    () =>
      located.filter(
        (p) => (!onlyDistinct || p.distinctive) && (agentFilter === "all" || p.agent === agentFilter),
      ),
    [located, onlyDistinct, agentFilter],
  );

  const current = shown.find((p) => p.id === selected) ?? shown[0] ?? null;
  const hovered = shown.find((p) => p.id === hoveredId) ?? null;
  const lowRate = mode === "mirror" && !!mirror.find((m) => m.id === team)?.lowRate;
  const years = leagues.find((l) => l.league === league)?.years ?? [year];
  const activeTeamName = teams.find((t) => t.id === team)?.name ?? (mode === "mirror" ? "Cloud9" : "No team selected");

  // Summary metrics for the scouting brief strip.
  const buyCount = shown.filter((p) => p.buyPhase).length;
  const liveCount = shown.length - buyCount;
  const topRead = useMemo(() => {
    if (!shown.length) return null;
    const gap = (p: Placement) => (p.teamTrials && p.leagueRate !== null ? p.teamHits / p.teamTrials - p.leagueRate : -Infinity);
    return [...shown].sort((a, b) => gap(b) - gap(a))[0];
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
          ? hovered.leagueRate === null
            ? `${pct(hovered.teamHits / hovered.teamTrials)} team, no league comparison`
            : `${pct(hovered.teamHits / hovered.teamTrials)} vs ${pct(hovered.leagueRate)} league`
          : undefined,
      }
    : null;

  const sideKey = side === "Attack" ? "attack" : "defense";
  const patternResults = usePatterns(map, sideKey, patternFilters, patterns);
  const blocking = bootError ?? (patterns || reviewingPattern ? null : teamsError);
  const explore = tab !== "brief";
  const needsSide = patterns || tab === "brief" || tab === "scout" || tab === "radar";
  const retry = () => setReload((n) => n + 1);
  const backLabel = mode === "mirror" ? "Back to the Audit" : "Back to the Brief";
  const leaveToBrief = () => {
    setTab("brief");
    moveFocusToView();
  };

  const tabList = [
    { id: BRIEF_TAB.id as MainTab, label: mode === "mirror" ? "Audit" : "Brief", tip: mode === "mirror" ? "See which Cloud9 setups opponents could spot." : BRIEF_TAB.tip },
    ...EXPLORE_TABS.filter((t) => t.id !== "patterns" || (patternsAvailable && mode === "scout")),
  ];
  const tabIndex = tabList.findIndex((t) => t.id === tab);
  /** The research view has no tab of its own, so the first tab stays reachable with the keyboard while it is open. */
  const tabStop = tabIndex < 0 ? 0 : tabIndex;
  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const from = tabList.findIndex((t) => tabRefs.current.get(t.id) === document.activeElement);
    const next = nextTabIndex(e.key, from, tabList.length);
    if (next === null) return;
    e.preventDefault();
    navigate(tabList[next].id);
    tabRefs.current.get(tabList[next].id)?.focus();
  };

  return (
    <>
    <div className="app" data-mode={mode} ref={appRef}>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        Skip to content
      </a>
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
              {mode === "mirror" ? "Which of our plays stand out?" : "Which plays are worth reviewing?"}
            </p>
          </div>
        </div>

        <div className="topbar-actions">
          <div role="group" aria-label="Scouting mode" className="mode-switch">
            <button type="button" aria-pressed={mode === "scout"} onClick={() => switchMode("scout")}>
              Scout opponent
            </button>
            <button type="button" aria-pressed={mode === "mirror"} onClick={() => switchMode("mirror")}>
              Audit Cloud9
            </button>
          </div>

          {synthetic && <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />}

          <button type="button" className="btn-guide" onClick={openGuide}>
            <span className="guide-q" aria-hidden="true">?</span>
            Guide
          </button>
        </div>
      </header>

      <main id="main" className="app-main" tabIndex={-1}>
      <section className={patterns ? "filter-rail pattern-filters" : "filter-rail"} aria-label="Match scope">
        {!patterns && !reviewingPattern && <label className="filter-field wide">
          <span>{mode === "mirror" ? "Cloud9 roster" : "Opponent"}</span>
          <select value={team} onChange={(e) => setTeam(e.target.value)} disabled={teams.length === 0}>
            {teams.length === 0 && <option value="">No teams for this selection</option>}
            {teams.map((tm) => (
              <option key={tm.id} value={tm.id}>
                {tm.name} ({tm.games} {tm.games === 1 ? "game" : "games"})
              </option>
            ))}
          </select>
        </label>}

        <label className="filter-field">
          <span>Map</span>
          <select value={map} onChange={(e) => { setMap(e.target.value); setPatternFilters(emptyFilters); setPatternReplay(false); setReplayTarget(null); }}>
            {maps.map((m) => (
              <option key={m} value={m}>
                {cap(m)}
              </option>
            ))}
          </select>
        </label>

        {needsSide && (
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

        {patterns && <PatternControls filters={patternFilters} options={patternResults.options} onChange={setPatternFilters} />}

        {mode === "scout" && !patterns && !reviewingPattern && (
          <details className="scope-more">
            <summary>
              Opponent list: {league}, {year}
            </summary>
            <div className="scope-more-body" role="group" aria-label="Opponent list filters">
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
            </div>
          </details>
        )}

        {tab === "scout" && (
          <label className="filter-toggle">
            <input type="checkbox" checked={onlyDistinct} onChange={(e) => setOnlyDistinct(e.target.checked)} />
            <span>Hide spots most teams use</span>
            <InfoTip
              align="right"
              label="Why hide common spots?"
              tip="Hides spots that other teams use at similar rates on this map and side across available competitions and seasons."
            />
          </label>
        )}
      </section>

      <div className="tab-bar" role="tablist" aria-label="Views" onKeyDown={onTabKey}>
        {tabList.map((t, i) => (
          <Fragment key={t.id}>
            <button
              ref={(el) => {
                if (el) tabRefs.current.set(t.id, el);
                else tabRefs.current.delete(t.id);
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="view-panel"
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => navigate(t.id)}
              title={t.tip}
            >
              <span>{t.label}</span>
              {t.id === "scout" && !patterns && !reviewingPattern && <span className="tab-count">{shown.length}</span>}
            </button>
          </Fragment>
        ))}
      </div>

      <div
        className="view-panel"
        role={tab === "window" ? "region" : "tabpanel"}
        id="view-panel"
        ref={panelRef}
        tabIndex={-1}
        aria-labelledby={tab === "window" ? undefined : `tab-${tab}`}
        aria-label={tab === "window" ? "Research results" : undefined}
      >
      {mode === "mirror" && explore && (
        <div className="mirror-banner">
          <span>
            Audit view: showing what an opponent prepping for <strong>{activeTeamName}</strong> on <strong>{cap(map)}</strong> can read from the exact same match data.
          </span>
          {lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
        </div>
      )}

      {tab === "window" && (
        <div className="research-bar">
          <span>
            <strong>Research results:</strong> casts seen in the 10 to 20 seconds before past site hits.
          </span>
          <button type="button" className="btn-link" onClick={leaveToBrief}>
            {backLabel}
          </button>
        </div>
      )}

      {explore && showCue && (
        <QuickCueStrip tab={tab} onDismiss={dismissCue} onOpenGuide={openGuide} />
      )}

      {actionError && (
        <div className="snapshot-notice inline" role="alert">
          <p>{actionError}</p>
          <button type="button" className="btn-link" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {blocking ? (
        <SnapshotNotice error={blocking} onRetry={retry} />
      ) : (
        <>
      {(tab === "brief" || tab === "scout") && placeError ? <SnapshotNotice error={placeError} onRetry={retry} /> : null}
      {(tab === "brief" || tab === "scout") && sitesError && !placeError ? (
        <div className="snapshot-notice inline" role="alert">
          <p>
            {sitesError instanceof SnapshotError ? sitesError.message : "Site markers could not be loaded."} Placements below are real; site names and markers are unavailable.
          </p>
          <button type="button" className="btn-link" onClick={retry}>
            Try again
          </button>
        </div>
      ) : null}

      {tab === "brief" && !placeError && placeLoading && <p className="empty-state">Loading the brief...</p>}

      {tab === "brief" && !placeError && !placeLoading && mode === "scout" && (
        <BriefTab
          items={located}
          teamName={synthetic ? activeTeamName.replace(/ Demo \(synthetic\)$/, "") : activeTeamName}
          synthetic={synthetic || /\bsynthetic\b/i.test(activeTeamName)}
          map={map}
          side={side}
          catalog={catalog}
          mapMeta={mapMeta}
          sites={mapSites}
          lowRate={lowRate}
          onOpenRound={openRoundInReplay}
          onExplore={exploreFrom}
        />
      )}

      {tab === "brief" && !placeError && !placeLoading && mode === "mirror" && (
        <AuditTab
          items={located}
          teamName={synthetic ? activeTeamName.replace(/ Demo \(synthetic\)$/, "") : activeTeamName}
          synthetic={synthetic || /\bsynthetic\b/i.test(activeTeamName)}
          map={map}
          side={side}
          catalog={catalog}
          mapMeta={mapMeta}
          sites={mapSites}
          lowRate={lowRate}
          onOpenRound={openRoundInReplay}
          onExplore={exploreFrom}
        />
      )}

      {patterns && (
        <PatternsTab catalog={catalog} results={patternResults} filters={patternFilters}
          onWatch={(target) => {
            setReplayTarget(target);
            setPatternReplay(true);
            setTab("replay");
            window.scrollTo({ top: 0 });
          }} />
      )}
      {reviewingPattern && <button className="btn-link" onClick={() => navigate("patterns")}>Back to Patterns</button>}

      {tab === "radar" && (
        <RadarTab
          lowRate={lowRate}
          team={team}
          map={map}
          side={sideKey}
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
          team={reviewingPattern ? (patternFilters.teams.length === 1 ? patternFilters.teams[0] : "") : team}
          mapCatalog={mapCatalog}
          catalog={catalog}
          sites={mapSites}
          target={replayTarget}
          linkProblem={replayProblem?.reason ?? null}
          onTargetChange={changeReplayTarget}
          onLeave={leaveToBrief}
          leaveLabel={backLabel}
        />
      )}

      {tab === "scout" && !placeError && (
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
                        ? topRead.leagueRate === null
                          ? `${pct(topRead.teamHits / topRead.teamTrials)} team, no league comparison`
                          : `${pct(topRead.teamHits / topRead.teamTrials)} vs ${pct(topRead.leagueRate)} league (${formatGapPp(topRead.teamHits / topRead.teamTrials, topRead.leagueRate)})`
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
                <span>Setup timing</span>
                <InfoTip
                  align="right"
                  tip="Counts setups. A setup is pre-round when more than half its casts happened before the barriers dropped. Ties and casts at zero count as live. If the barrier time is missing, we use the recorded round start."
                />
              </div>
              {shown.length > 0 ? (
                <div className="timing-split">
                  <div className="timing-split-nums">
                    <span>
                      <strong>{buyCount}</strong> pre-round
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

          <div className="workspace">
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
                  const pp = rate !== null && p.leagueRate !== null ? gapPp(rate, p.leagueRate) : null;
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
                            <span>
                              {p.callout ? `${p.callout} · ` : ""}
                              {p.casts} casts · {gamesLabel(p.games)}
                            </span>
                            {p.buyPhase && <span className="mini-tag">Buy</span>}
                            {!p.distinctive && <span className="mini-tag muted">Common</span>}
                          </span>
                        </span>
                        {rate !== null && pp !== null && p.leagueRate !== null && (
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
          </div>
        </div>
      )}
        </>
      )}
      </div>
      </main>

      <footer className="app-footer">
        <p>
          PreRead isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views or opinions of Riot Games or
          anyone officially involved in producing or managing Riot Games properties. Agent visuals and minimaps loaded live from valorant-api.com.
        </p>
        <button type="button" className="btn-link" onClick={openGuide}>
          Method and badges
        </button>
      </footer>

    </div>

    <VisualGuideModal
      open={guideOpen}
      mode={mode}
      onClose={() => setGuideOpen(false)}
      onNavigate={(view) => {
        // Focus goes to the chosen view, not back to the Guide button that is about to be left behind.
        guideOpener.current = null;
        setGuideOpen(false);
        navigate(view, true);
        moveFocusToView();
      }}
      onOpenResearch={() => {
        // Focus goes to the research view, not back to the Guide button that is about to be left behind.
        guideOpener.current = null;
        setGuideOpen(false);
        exploreFrom("window");
      }}
    />
    </>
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
  const replays = replaysAvailable();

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

        {rate !== null && p.leagueRate !== null && (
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
            <h3>{replays ? "Rounds to watch" : "Rounds to review"}</h3>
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
                      title={`Open ${g.game} Round ${r.round} (${r.clock}) ${replays ? "in 2D replay" : "in match stats"}`}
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
            {replays ? "Watch in 2D replay" : "Open first round in match stats"}
          </button>
          <span className="replay-cta-note">
            {p.roundRefs[0]
              ? replays
                ? `Opens ${p.roundRefs[0].game} R${p.roundRefs[0].round} (${p.roundRefs[0].clock}) with a 2s lead-in. Broadcast VOD timestamp sync remains gated (Gate 4 open).`
                : `Opens the ${p.roundRefs[0].game} scoreboard at round ${p.roundRefs[0].round}.`
              : replays
                ? "No round references available. Broadcast VOD timestamp sync remains gated (Gate 4 open)."
                : "No rounds are linked to this setup."}
          </span>
        </div>
      </div>
    </aside>
  );
}
