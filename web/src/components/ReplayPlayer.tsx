import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentCatalog } from "../agents";
import { resolvePoint, type MapMeta } from "../maps";
import {
  computeSeekForCast,
  formatReplayClock,
  interpolateRoundAt,
  useReplayClock,
  type InterpolatedPlayer,
  type PlaybackSpeed,
  type ReplayCastEvent,
  type ReplayEvent,
  type RoundReplay,
} from "../replay";
import { AgentPortrait } from "./AgentAvatar";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";
import { MapView, type MapHoverInfo, type MapSiteMarker } from "./MapView";
import { ReplayLayers } from "./ReplayLayers";

const SPEEDS: PlaybackSpeed[] = [0.5, 1, 2];

export interface ReplayPlayerProps {
  replay: RoundReplay | null;
  loading: boolean;
  unavailableMessage?: string | null;
  mapMeta: MapMeta | null;
  catalog: AgentCatalog;
  sites?: MapSiteMarker[];
  teamNames: Record<string, string>;
  initialSeekMs?: number | null;
  highlight?: { ability?: string | null; agent?: string | null; castMs?: number | null } | null;
  onTimeCommit?: (tMs: number) => void;
}

function describeEvent(ev: ReplayEvent, playerNames: Record<string, string>): { label: string; tone: string } {
  if (ev.type === "cast") {
    return { label: `${playerNames[ev.playerId] ?? ev.playerId} cast ${ev.abilityName}`, tone: "cast" };
  }
  if (ev.type === "kill") {
    const killer = playerNames[ev.killerId] ?? ev.killerId;
    const victim = playerNames[ev.victimId] ?? ev.victimId;
    const w = ev.weapon ? ` (${ev.weapon})` : "";
    return { label: `${killer} eliminated ${victim}${w}`, tone: "kill" };
  }
  if (ev.type === "plant") {
    return { label: `${playerNames[ev.playerId] ?? ev.playerId} planted the spike`, tone: "spike" };
  }
  if (ev.type === "defuse_start") {
    return { label: `${playerNames[ev.playerId] ?? ev.playerId} started defusing`, tone: "defuse" };
  }
  if (ev.type === "defuse_stop") {
    return { label: `${playerNames[ev.playerId] ?? ev.playerId} stopped defusing`, tone: "neutral" };
  }
  if (ev.type === "defuse_complete") {
    return { label: `${playerNames[ev.playerId] ?? ev.playerId} defused the spike`, tone: "defuse" };
  }
  if (ev.type === "explode") {
    return { label: "Spike detonated", tone: "kill" };
  }
  if (ev.type === "damage") {
    return { label: `${ev.amount} dmg`, tone: "neutral" };
  }
  return { label: ev.type, tone: "neutral" };
}

export function ReplayPlayer({
  replay,
  loading,
  unavailableMessage,
  mapMeta,
  catalog,
  sites,
  teamNames,
  initialSeekMs,
  highlight,
  onTimeCommit,
}: ReplayPlayerProps) {
  const [hoveredPlayer, setHoveredPlayer] = useState<InterpolatedPlayer | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const feedRef = useRef<HTMLUListElement | null>(null);
  const lastReachedRef = useRef<HTMLLIElement | null>(null);

  const minMs = replay?.freezeStartMs ?? -10_000;
  const maxMs = replay?.durationMs ?? 60_000;

  const computedInitial = useMemo(() => {
    if (!replay) return 0;
    if (initialSeekMs != null && Number.isFinite(initialSeekMs)) {
      return initialSeekMs;
    }
    if (highlight?.castMs != null) {
      return computeSeekForCast(highlight.castMs, replay.freezeStartMs);
    }
    return 0;
  }, [replay, initialSeekMs, highlight?.castMs]);

  const resetKey = replay
    ? `${replay.seriesId}:${replay.gameId}:${replay.roundNo}:${computedInitial}`
    : "empty";

  const clock = useReplayClock({
    minMs,
    maxMs,
    initialMs: computedInitial,
    resetKey,
  });

  // Keyboard playback shortcuts: Space (play/pause), Left/Right (seek +/- 2s, Shift for prev/next event)
  useEffect(() => {
    if (!replay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      if (e.code === "Space") {
        e.preventDefault();
        clock.toggle();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (e.shiftKey) clock.stepEvent(replay.events, -1);
        else clock.seek(clock.tMs - 2000);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (e.shiftKey) clock.stepEvent(replay.events, 1);
        else clock.seek(clock.tMs + 2000);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [replay, clock]);

  const snapshot = useMemo(() => {
    if (!replay) return null;
    return interpolateRoundAt(replay, clock.tMs, highlight ?? undefined);
  }, [replay, clock.tMs, highlight]);

  const highlightedCastRef = useMemo<ReplayCastEvent | null>(() => {
    if (!replay || !highlight?.ability) return null;
    const targetAb = highlight.ability.trim().toLowerCase().replace(/\s+/g, "-");
    const targetAg = highlight.agent?.trim().toLowerCase().replace(/\s+/g, "-");
    const casts = replay.events.filter((e): e is ReplayCastEvent => e.type === "cast");
    const matches = casts.filter((c) => {
      const abMatch =
        c.ability.toLowerCase() === targetAb ||
        c.abilityName.toLowerCase().replace(/\s+/g, "-") === targetAb;
      if (!abMatch) return false;
      if (targetAg && c.agent.toLowerCase() !== targetAg) return false;
      return true;
    });
    if (matches.length === 0) return null;
    if (highlight.castMs != null) {
      return matches.reduce((best, cur) =>
        Math.abs(cur.tMs - highlight.castMs!) < Math.abs(best.tMs - highlight.castMs!) ? cur : best,
      );
    }
    return matches[0];
  }, [replay, highlight]);

  const playerNames = useMemo(() => {
    const out: Record<string, string> = {};
    for (const p of replay?.players ?? []) out[p.id] = p.name;
    return out;
  }, [replay]);

  // Auto-scroll event feed to the latest reached event at playback time
  useEffect(() => {
    const list = feedRef.current;
    const item = lastReachedRef.current;
    if (!list) return;
    if (!item) {
      list.scrollTop = 0;
      return;
    }
    const targetTop = Math.max(0, item.offsetTop - list.clientHeight + item.offsetHeight + 8);
    list.scrollTop = targetTop;
  }, [snapshot?.recentEvents.length]);

  const focusPoint = useMemo(() => {
    if (!snapshot) return null;
    if (selectedPlayerId) {
      const pl = snapshot.players.find((p) => p.id === selectedPlayerId);
      if (pl) {
        const pt = resolvePoint(mapMeta, pl.mx, pl.my, pl.x, pl.y);
        return { x: pt.mx, y: pt.my };
      }
    }
    if (highlightedCastRef) {
      const pt = resolvePoint(mapMeta, highlightedCastRef.mx, highlightedCastRef.my, highlightedCastRef.x, highlightedCastRef.y);
      return { x: pt.mx, y: pt.my };
    }
    return null;
  }, [snapshot, selectedPlayerId, highlightedCastRef, mapMeta]);

  const hoverHud: MapHoverInfo | null = hoveredPlayer
    ? {
        agent: hoveredPlayer.agentName || hoveredPlayer.agent,
        ability: hoveredPlayer.abilities[0]?.name ?? hoveredPlayer.weapon,
        title: `${hoveredPlayer.name} (${hoveredPlayer.agentName})`,
        subtitle: hoveredPlayer.alive
          ? `${hoveredPlayer.side === "attack" ? "Attack" : "Defense"} · ${hoveredPlayer.weapon}`
          : `${hoveredPlayer.side === "attack" ? "Attack" : "Defense"} · Eliminated`,
        metric: hoveredPlayer.alive ? `${hoveredPlayer.hp} HP / ${hoveredPlayer.armor} AR` : "Dead",
      }
    : null;

  if (loading) {
    return (
      <section className="replay-player-card" aria-label="2D tactical replay">
        <p className="empty-list">Loading 2D round replay...</p>
      </section>
    );
  }

  if (!replay || !snapshot) {
    return (
      <section className="replay-player-card" aria-label="2D tactical replay">
        <div className="notice-banner tone-warn">
          <div>
            <strong>2D replay unavailable for this round.</strong>{" "}
            {unavailableMessage || "Select a game and round from the scoreboard below, or run the local API with GRID feeds available."}
          </div>
        </div>
      </section>
    );
  }

  const attackPlayers = snapshot.players.filter((p) => p.side === "attack");
  const defensePlayers = snapshot.players.filter((p) => p.side === "defense");
  const atkTeamName = teamNames[replay.attackerId] || "Attack";
  const defTeamName = teamNames[replay.defenderId] || "Defense";

  const spanMs = Math.max(1, maxMs - minMs);
  const pctFor = (ms: number) => `${Math.max(0, Math.min(100, ((ms - minMs) / spanMs) * 100)).toFixed(2)}%`;

  const scrubberMarkers = replay.events.filter((e) => e.type !== "damage");
  const spikeStatusLabel =
    snapshot.spike.status === "planted"
      ? snapshot.spike.defusingBy
        ? `Defusing (${playerNames[snapshot.spike.defusingBy] ?? "Defense"})`
        : "Spike planted"
      : snapshot.spike.status === "defused"
        ? "Spike defused"
        : snapshot.spike.status === "exploded"
          ? "Spike detonated"
          : snapshot.spike.carrierId
            ? `Spike: ${playerNames[snapshot.spike.carrierId] ?? "Carrier"}`
            : "Spike dropped";

  return (
    <section className="replay-player-card" aria-label={`Round ${replay.roundNo} 2D tactical replay`}>
      <header className="replay-topbar">
        <div className="replay-score-strip">
          <span className="replay-round-label">Round {replay.roundNo}</span>
          <span className="replay-team-pill side-attack">
            {atkTeamName} <strong>{replay.scoreBefore.attacker}</strong> ({snapshot.aliveCounts.attack} alive)
          </span>
          <span className="replay-clock-readout" aria-live="off">
            {formatReplayClock(snapshot.tMs)}
          </span>
          <span className="replay-team-pill side-defense">
            <strong>{replay.scoreBefore.defender}</strong> {defTeamName} ({snapshot.aliveCounts.defense} alive)
          </span>
          <span className={`replay-spike-badge status-${snapshot.spike.status}`}>{spikeStatusLabel}</span>
        </div>

        <div className="replay-badges">
          <LimitBadge
            label="Event-keyframe interpolation"
            tip="Between recorded positions, players move along straight lines in this replay. Their exact paths may differ."
          />
          {replay.lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
          {replay.synthetic && <LimitBadge label="Synthetic demo data" tip={BADGE_TIPS.synthetic} tone="warn" />}
        </div>
      </header>

      <div className="replay-stage-grid">
        <div className="replay-map-column">
          <MapView
            mapMeta={mapMeta}
            mapName={replay.map}
            sites={sites}
            focusPoint={focusPoint}
            hoverInfo={hoverHud}
            catalog={catalog}
            note="Click any player marker to focus. Space plays/pauses; Left/Right seeks 2s (Shift + Arrow steps events)."
            legend={
              <>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: "#FF4655" }} /> Attack
                </span>
                <span className="legend-item">
                  <span className="legend-dot" style={{ background: "#2CC8E8" }} /> Defense
                </span>
                <span className="legend-item">
                  <span className="legend-ring" style={{ borderColor: "#F2B544" }} /> Scouted cast or spike
                </span>
              </>
            }
          >
            <ReplayLayers
              snapshot={snapshot}
              mapMeta={mapMeta}
              catalog={catalog}
              reducedMotion={clock.reducedMotion}
              selectedPlayerId={selectedPlayerId}
              highlightedCastRef={highlightedCastRef}
              onSelectPlayer={(p) => setSelectedPlayerId((cur) => (cur === p.id ? null : p.id))}
              onHoverPlayer={setHoveredPlayer}
            />
          </MapView>

          {/* Transport controls & timeline scrubber */}
          <div className="replay-controls" role="region" aria-label="Replay playback controls">
            <div className="replay-transport-row">
              <div className="replay-transport-btns">
                <button
                  type="button"
                  className="btn-primary replay-play-btn"
                  onClick={clock.toggle}
                  aria-label={clock.playing ? "Pause replay" : "Play replay"}
                >
                  {clock.playing ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  className="replay-step-btn"
                  onClick={() => clock.stepEvent(replay.events, -1)}
                  title="Jump to previous event (Shift + Left)"
                >
                  Prev event
                </button>
                <button
                  type="button"
                  className="replay-step-btn"
                  onClick={() => clock.stepEvent(replay.events, 1)}
                  title="Jump to next event (Shift + Right)"
                >
                  Next event
                </button>
                {highlightedCastRef && (
                  <button
                    type="button"
                    className="replay-step-btn tone-highlight"
                    onClick={() => clock.seek(computeSeekForCast(highlightedCastRef.tMs, replay.freezeStartMs))}
                    title="Jump 2 seconds before the deep-linked scouted cast"
                  >
                    Scouted cast ({formatReplayClock(highlightedCastRef.tMs)})
                  </button>
                )}
              </div>

              <div className="replay-speed-group" role="group" aria-label="Playback speed">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={clock.speed === sp ? "active" : ""}
                    onClick={() => clock.setSpeed(sp)}
                    aria-pressed={clock.speed === sp}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            <div className="replay-scrubber-wrap">
              <div className="replay-scrubber-track" aria-hidden="true">
                {minMs < 0 && <span className="scrubber-zero-line" style={{ left: pctFor(0) }} title="Barrier drop (0:00)" />}
                {scrubberMarkers.map((ev, i) => {
                  const isHl =
                    ev.type === "cast" &&
                    highlightedCastRef != null &&
                    ev.tMs === highlightedCastRef.tMs &&
                    ev.ability === highlightedCastRef.ability;
                  const cls = isHl
                    ? "tick-highlight"
                    : ev.type === "kill"
                      ? "tick-kill"
                      : ev.type === "plant" || ev.type === "explode"
                        ? "tick-spike"
                        : ev.type === "defuse_complete" || ev.type === "defuse_start" || ev.type === "defuse_stop"
                          ? "tick-defuse"
                          : "tick-cast";
                  return <span key={`${ev.type}-${ev.tMs}-${i}`} className={`scrubber-tick ${cls}`} style={{ left: pctFor(ev.tMs) }} />;
                })}
              </div>
              <input
                type="range"
                className="replay-scrubber"
                min={minMs}
                max={maxMs}
                step={50}
                value={Math.round(clock.tMs)}
                aria-label="Round timeline scrubber"
                onChange={(e) => clock.seek(Number(e.target.value))}
                onMouseUp={() => onTimeCommit?.(Math.round(clock.tMs))}
                onKeyUp={() => onTimeCommit?.(Math.round(clock.tMs))}
              />
              <div className="replay-scrubber-labels">
                <span>{formatReplayClock(minMs)}</span>
                {minMs < 0 && <span>0:00 Live</span>}
                <span>{formatReplayClock(maxMs)}</span>
              </div>
              <div className="replay-tick-legend" role="note" aria-label="Timeline tick colours">
                <span className="legend-item"><span className="legend-dot" style={{ background: "var(--accent-intel)" }} /> Ability cast</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: "var(--signal-bad)" }} /> Kill</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: "var(--signal-warn)" }} /> Spike plant or detonation</span>
                <span className="legend-item"><span className="legend-dot" style={{ background: "var(--signal-new)" }} /> Defuse start, stop or finish</span>
                {highlightedCastRef && <span className="legend-item">Tallest gold tick = your selected cast</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Live 5v5 Roster HUD + Synced Event Feed */}
        <aside className="replay-hud-column" aria-label="Live roster and round event feed">
          <div className="roster-split">
            <RosterSide
              title={`Attack: ${atkTeamName}`}
              side="attack"
              players={attackPlayers}
              catalog={catalog}
              selectedPlayerId={selectedPlayerId}
              onSelect={(id) => setSelectedPlayerId((cur) => (cur === id ? null : id))}
            />
            <RosterSide
              title={`Defense: ${defTeamName}`}
              side="defense"
              players={defensePlayers}
              catalog={catalog}
              selectedPlayerId={selectedPlayerId}
              onSelect={(id) => setSelectedPlayerId((cur) => (cur === id ? null : id))}
            />
          </div>

          <section className="event-feed-panel" aria-label="Round event feed">
            <div className="panel-head">
              <h3>Round events</h3>
              <span className="panel-count">
                {snapshot.recentEvents.length}/{scrubberMarkers.length}
              </span>
            </div>
            <ul className="event-feed-list" ref={feedRef}>
              {(() => {
                let lastReachedIdx = -1;
                for (let i = 0; i < scrubberMarkers.length; i++) {
                  if (scrubberMarkers[i].tMs <= clock.tMs) lastReachedIdx = i;
                }
                return scrubberMarkers.map((ev, idx) => {
                  const { label, tone } = describeEvent(ev, playerNames);
                  const reached = ev.tMs <= clock.tMs;
                  const isHl =
                    ev.type === "cast" &&
                    highlightedCastRef != null &&
                    ev.tMs === highlightedCastRef.tMs &&
                    ev.ability === highlightedCastRef.ability;
                  return (
                    <li
                      key={`ev-${ev.type}-${ev.tMs}-${idx}`}
                      ref={idx === lastReachedIdx ? lastReachedRef : null}
                    >
                      <button
                        type="button"
                        className={`event-feed-row tone-${tone} ${reached ? "reached" : "upcoming"} ${isHl ? "highlighted" : ""}`}
                        onClick={() => clock.seek(ev.tMs)}
                      >
                        <span className="event-time">{formatReplayClock(ev.tMs)}</span>
                        <span className="event-desc">{label}</span>
                      </button>
                    </li>
                  );
                });
              })()}
              {scrubberMarkers.length === 0 && <li className="empty-list">No discrete events recorded in this round.</li>}
            </ul>
          </section>
        </aside>
      </div>
    </section>
  );
}

function RosterSide({
  title,
  side,
  players,
  catalog,
  selectedPlayerId,
  onSelect,
}: {
  title: string;
  side: "attack" | "defense";
  players: InterpolatedPlayer[];
  catalog: AgentCatalog;
  selectedPlayerId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <section className={`roster-box side-${side}`}>
      <h3 className="roster-heading">{title}</h3>
      <ul className="roster-list">
        {players.map((p) => {
          const isSel = selectedPlayerId === p.id;
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`roster-row ${!p.alive ? "eliminated" : ""} ${isSel ? "selected" : ""}`}
                onClick={() => onSelect(p.id)}
              >
                <AgentPortrait catalog={catalog} agentName={p.agentName || p.agent} size="xs" />
                <div className="roster-main">
                  <div className="roster-top-line">
                    <span className="roster-name">
                      {p.name}
                      {p.hasSpike && <span className="spike-pill">Spike</span>}
                    </span>
                    <span className="roster-weapon">{p.alive ? p.weapon : "Eliminated"}</span>
                  </div>
                  <div className="roster-bars">
                    <div className="hp-track" aria-label={`${p.hp} HP`}>
                      <div
                        className={`hp-fill ${p.hp <= 25 ? "low" : p.hp <= 55 ? "mid" : "high"}`}
                        style={{ width: `${Math.max(0, Math.min(100, p.hp))}%` }}
                      />
                    </div>
                    <span className="roster-hp-num">
                      {p.alive ? `${p.hp}${p.armor > 0 ? `+${p.armor}` : ""}` : "0"}
                    </span>
                    <span className="roster-ult" title={`Ultimate points: ${p.ult}`}>
                      U{p.ult}
                    </span>
                    {p.abilities.length > 0 && (
                      <span className="roster-ab-dots" title={p.abilities.map((a) => `${a.name}: ${a.charges}`).join(", ")}>
                        {p.abilities.slice(0, 4).map((a) => (
                          <span key={a.id} className={`ab-dot ${a.charges > 0 || a.ready ? "ready" : ""}`} />
                        ))}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
