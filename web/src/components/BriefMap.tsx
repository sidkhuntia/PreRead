import type { ReactNode } from "react";
import { resolveAgent, type AgentCatalog } from "../agents";
import { aimRayEndpoint } from "../aim";
import type { MapMeta } from "../maps";
import { MapView, type MapSiteMarker } from "./MapView";

export interface BriefPin {
  id: number;
  n: number;
  x: number;
  y: number;
  agent: string;
  aim?: [number, number, number] | null;
  label: string;
}

/** The map for the brief and the audit: only the few pins that matter, the active one with its aim ray. */
export function BriefMap({
  mapMeta,
  mapName,
  sites,
  pins,
  activeId,
  activeSite,
  onSelect,
  catalog,
  note,
  legend,
}: {
  mapMeta: MapMeta | null;
  mapName: string;
  sites: MapSiteMarker[];
  pins: BriefPin[];
  activeId: number | null;
  activeSite?: number | null;
  onSelect: (id: number) => void;
  catalog: AgentCatalog;
  note: string;
  legend?: ReactNode;
}) {
  const active = pins.find((p) => p.id === activeId) ?? null;
  const ray = active ? aimRayEndpoint(active.x, active.y, active.aim, 14) : null;
  return (
    <MapView
      mapMeta={mapMeta}
      mapName={mapName}
      sites={sites}
      activeSite={activeSite ?? null}
      focusPoint={active ? { x: active.x, y: active.y } : null}
      catalog={catalog}
      note={note}
      legend={legend}
    >
      {active && ray && (
        <g pointerEvents="none" aria-label="Aim direction">
          <path d="M-2 -1.3L1 0L-2 1.3Z" fill={resolveAgent(catalog, active.agent).color}
            transform={`translate(${ray.x2} ${ray.y2}) rotate(${Math.atan2(ray.screen.dy, ray.screen.dx) * 180 / Math.PI})`} />
          <line
            x1={active.x}
            y1={active.y}
            x2={ray.x2}
            y2={ray.y2}
            stroke={resolveAgent(catalog, active.agent).color}
            strokeWidth={0.9}
            strokeLinecap="round"
            pointerEvents="none"
          />
        </g>
      )}
      {[...pins]
        .sort((a, b) => Number(a.id === activeId) - Number(b.id === activeId))
        .map((p) => {
          const on = p.id === activeId;
          const color = resolveAgent(catalog, p.agent).color;
          return (
            <g
              key={p.id}
              className={`map-pin ${on ? "selected" : ""}`}
              onClick={() => onSelect(p.id)}
              tabIndex={0}
              role="button"
              aria-label={`Finding ${p.n}: ${p.label}`}
              aria-pressed={on}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(p.id);
                }
              }}
            >
              {on && <circle className="pin-halo" cx={p.x} cy={p.y} r={5.2} stroke={color} />}
              <circle className="pin-dot" cx={p.x} cy={p.y} r={on ? 3.4 : 2.9} fill={color} />
              <text className="pin-num" x={p.x} y={p.y + 1.05} textAnchor="middle">
                {p.n}
              </text>
            </g>
          );
        })}
    </MapView>
  );
}
