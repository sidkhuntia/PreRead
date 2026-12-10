import { useMemo, useState, type ReactNode } from "react";
import type { AgentCatalog } from "../agents";
import { AgentPortrait, AbilityChip } from "./AgentAvatar";

export interface MapSiteMarker {
  site: number;
  mx: number;
  my: number;
  rounds: number;
}

export interface MapHoverInfo {
  agent: string;
  ability: string;
  title: string;
  subtitle: string;
  metric?: string;
}

export interface MapViewProps {
  outline: string | null;
  note: string;
  sites?: MapSiteMarker[];
  activeSite?: number | null;
  focusPoint?: { x: number; y: number } | null;
  hoverInfo?: MapHoverInfo | null;
  catalog?: AgentCatalog;
  legend?: ReactNode;
  children: ReactNode;
}

/** Shared tactical radar map: rebuilt player-position geometry, optional site anchors, zoom/focus, and hover HUD. */
export function MapView({
  outline,
  note,
  sites,
  activeSite,
  focusPoint,
  hoverInfo,
  catalog,
  legend,
  children,
}: MapViewProps) {
  const [zoom, setZoom] = useState(1);
  const [focused, setFocused] = useState(false);

  const viewBox = useMemo(() => {
    const scale = focused && zoom < 1.9 ? 2.1 : zoom;
    if (scale <= 1.01) return "0 0 100 100";
    const size = 100 / scale;
    const cx = focused && focusPoint ? focusPoint.x : 50;
    const cy = focused && focusPoint ? focusPoint.y : 50;
    const x = Math.max(0, Math.min(100 - size, cx - size / 2));
    const y = Math.max(0, Math.min(100 - size, cy - size / 2));
    return `${x.toFixed(2)} ${y.toFixed(2)} ${size.toFixed(2)} ${size.toFixed(2)}`;
  }, [zoom, focused, focusPoint]);

  const zoomIn = () => {
    setFocused(false);
    setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(2))));
  };
  const zoomOut = () => {
    setFocused(false);
    setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))));
  };
  const toggleFocus = () => {
    if (!focusPoint) return;
    setFocused((f) => {
      const next = !f;
      if (!next) setZoom(1);
      return next;
    });
  };
  const resetView = () => {
    setFocused(false);
    setZoom(1);
  };

  const isZoomed = zoom > 1.01 || focused;

  return (
    <section className="map-panel" aria-label="Tactical map">
      <div className="map-stage" onDoubleClick={resetView}>
        <div className="map-toolbar" role="group" aria-label="Map zoom controls">
          <button
            type="button"
            className={`map-ctrl ${focused ? "active" : ""}`}
            onClick={toggleFocus}
            disabled={!focusPoint}
            title="Zoom in on the selected marker to inspect overlapping spots"
          >
            Focus spot
          </button>
          <button type="button" className="map-ctrl icon-btn" onClick={zoomIn} aria-label="Zoom in" title="Zoom in">
            +
          </button>
          <button type="button" className="map-ctrl icon-btn" onClick={zoomOut} disabled={!isZoomed} aria-label="Zoom out" title="Zoom out">
            -
          </button>
          {isZoomed && (
            <button type="button" className="map-ctrl" onClick={resetView} title="Reset map zoom">
              Reset
            </button>
          )}
        </div>

        {hoverInfo && (
          <div className="map-hud" role="status" aria-live="polite">
            {catalog && <AgentPortrait catalog={catalog} agentName={hoverInfo.agent} size="sm" />}
            <div className="map-hud-body">
              <div className="map-hud-title">
                <span>{hoverInfo.title}</span>
                {catalog && <AbilityChip catalog={catalog} agentName={hoverInfo.agent} abilityName={hoverInfo.ability} interactive={false} />}
              </div>
              <div className="map-hud-sub">
                <span>{hoverInfo.subtitle}</span>
                {hoverInfo.metric && <strong className="map-hud-metric">{hoverInfo.metric}</strong>}
              </div>
            </div>
          </div>
        )}

        <svg viewBox={viewBox} className="map-svg" role="img" aria-label="Rebuilt tactical map outline with utility markers">
          <defs>
            <pattern id="tactical-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(148, 163, 184, 0.08)" strokeWidth="0.25" />
            </pattern>
            <filter id="map-perimeter" x="-5%" y="-5%" width="110%" height="110%">
              <feMorphology in="SourceAlpha" operator="dilate" radius="0.38" result="expanded" />
              <feFlood floodColor="#465b78" result="edgeColor" />
              <feComposite in="edgeColor" in2="expanded" operator="in" result="edge" />
              <feMerge>
                <feMergeNode in="edge" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect x="0" y="0" width="100" height="100" fill="url(#tactical-grid)" />

          {/* Corner alignment reticles */}
          <path d="M 2 6 L 2 2 L 6 2 M 94 2 L 98 2 L 98 6 M 2 94 L 2 98 L 6 98 M 94 98 L 98 98 L 98 94"
                fill="none" stroke="rgba(148, 163, 184, 0.25)" strokeWidth="0.4" />

          {outline ? (
            <path className="map-outline" filter="url(#map-perimeter)" d={outline} />
          ) : (
            <path className="map-outline" filter="url(#map-perimeter)" d="M12 22 L44 10 L88 22 L90 72 L60 90 L16 78 Z" />
          )}

          {/* Optional plant-site landmarks anchored across all views */}
          {sites?.map((s) => {
            const isActive = activeSite === s.site;
            return (
              <g key={`site-${s.site}`} className={`site-anchor ${isActive ? "active" : ""}`}>
                <title>{`Site ${s.site} (${s.rounds.toLocaleString()} planted rounds)`}</title>
                <rect x={s.mx - 3.4} y={s.my - 2.8} width="6.8" height="5.6" rx="1" />
                <text x={s.mx} y={s.my + 1.1} textAnchor="middle">
                  S{s.site}
                </text>
              </g>
            );
          })}

          {children}
        </svg>
      </div>

      <div className="map-footer">
        {legend && <div className="map-legend">{legend}</div>}
        <p className="map-note">
          {outline ? "Map outline rebuilt from player positions. " : "Synthetic placeholder outline. "}
          {note}
        </p>
      </div>
    </section>
  );
}
