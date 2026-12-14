import { useMemo, useState, type ReactNode } from "react";
import type { AgentCatalog } from "../agents";
import { formatSiteName, type MapMeta } from "../maps";
import { AgentPortrait, AbilityChip } from "./AgentAvatar";

export interface MapSiteMarker {
  site: number;
  label?: string;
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
  mapMeta: MapMeta | null;
  mapName: string;
  note: string;
  sites?: MapSiteMarker[];
  activeSite?: number | null;
  focusPoint?: { x: number; y: number } | null;
  hoverInfo?: MapHoverInfo | null;
  catalog?: AgentCatalog;
  legend?: ReactNode;
  children: ReactNode;
}

/** Shared tactical radar map: official VALORANT minimap, site anchors, zoom/focus, and hover HUD. */
export function MapView({
  mapMeta,
  mapName,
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
  const displayMap = mapMeta?.name ?? (mapName ? mapName[0].toUpperCase() + mapName.slice(1) : "Map");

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

        <svg viewBox={viewBox} className="map-svg" role="group" aria-label={`${displayMap} tactical minimap with utility markers`}>
          <defs>
            <pattern id="tactical-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(148, 163, 184, 0.08)" strokeWidth="0.25" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="100" height="100" fill="url(#tactical-grid)" />

          {/* Corner alignment reticles */}
          <path
            d="M 2 6 L 2 2 L 6 2 M 94 2 L 98 2 L 98 6 M 2 94 L 2 98 L 6 98 M 94 98 L 98 98 L 98 94"
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="0.4"
          />

          {import.meta.env.VITE_DEMO === "1" && (
            <g pointerEvents="none" aria-label="Illustrative playing field">
              <path fill="#243345" stroke="#52657e" strokeWidth=".38" fillRule="evenodd" d="
                M5 36H11V30H22V24H37V17H56V22H67L74 29H92V46H87V54H93V66H76V73H66L55 84H37L26 73H17V61H7V48H5Z
                M16 34H27V29H32V39H21V37H16Z M42 22H51V28H42Z M58 27H65L71 33V39H61V34H58Z
                M25 45H32V55H22V51H25Z M44 34H55V39H44Z M58 52H68V59H64V63H58Z
                M74 41H80V53H73V48H69V44H74Z M39 64H50V70H47V74H39Z M13 53H17V57H13Z" />
              <path stroke="#506783" strokeWidth=".4" fill="none" d="M8 38H19V49H8Z M43 41H56V51H43Z M81 31H90V41H81Z M35 78H55 M39 80H51"/>
              <text x="50" y="94" textAnchor="middle" fill="#bcc7d8" fontSize="2.7">Illustrative map · Synthetic matches</text>
            </g>
          )}
          {mapMeta?.minimapUrl && (
            <image
              href={mapMeta.minimapUrl}
              x="0"
              y="0"
              width="100"
              height="100"
              preserveAspectRatio="xMidYMid meet"
              className="map-minimap-img"
            />
          )}

          {/* Plant-site landmarks anchored across all views */}
          {sites?.map((s) => {
            const isActive = activeSite === s.site;
            const badge = s.label ?? `S${s.site}`;
            return (
              <g key={`site-${s.site}`} className={`site-anchor ${isActive ? "active" : ""}`}>
                <title>{`${formatSiteName(s.site, s.label)} (${s.rounds.toLocaleString()} planted rounds)`}</title>
                <rect x={s.mx - 3.2} y={s.my - 2.7} width="6.4" height="5.4" rx="1" />
                <text x={s.mx} y={s.my + 1.15} textAnchor="middle">
                  {badge}
                </text>
              </g>
            );
          })}

          {children}
        </svg>
      </div>

      <div className="map-footer">
        {legend && <div className="map-legend">{legend}</div>}
        <p className="map-note">{note}</p>
      </div>
    </section>
  );
}
