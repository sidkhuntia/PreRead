import type { KeyboardEvent, ReactNode } from "react";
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

const HEAD_LEN = 3.4;
const HEAD_HALF_WIDTH = 1.9;

/** Directional aim line: two-tone contrast halo under the agent colour, ending in a clear arrowhead. */
function AimArrow({ x1, y1, x2, y2, color }: { x1: number; y1: number; x2: number; y2: number; color: string }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.5) return null;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const head = Math.min(HEAD_LEN, len * 0.6);
  const half = HEAD_HALF_WIDTH * (head / HEAD_LEN);
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const headPts = `${x2},${y2} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`;
  return (
    <g className="aim-arrow" pointerEvents="none" aria-hidden="true">
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke="#ffffff" strokeOpacity={0.95} strokeWidth={3} strokeLinecap="round" />
      <polygon points={headPts} fill="#ffffff" stroke="#ffffff" strokeWidth={1.8} strokeLinejoin="round" />
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke="#0b0f14" strokeOpacity={0.9} strokeWidth={2.1} strokeLinecap="round" />
      <polygon points={headPts} fill="#0b0f14" stroke="#0b0f14" strokeWidth={1.2} strokeLinejoin="round" />
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={1.1} strokeLinecap="round" />
      <polygon points={headPts} fill={color} stroke={color} strokeWidth={0.4} strokeLinejoin="round" />
    </g>
  );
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
  const ordered = [...pins].sort((a, b) => a.n - b.n);
  const focusPin = (svg: SVGElement | null, id: number) => {
    window.requestAnimationFrame(() => {
      svg?.querySelector<SVGGElement>(`[data-pin-id="${id}"]`)?.focus();
    });
  };
  const onPinKey = (e: KeyboardEvent<SVGGElement>, id: number) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      onSelect(id);
      // The active pin is re-ordered to draw on top, which can drop focus: restore it.
      focusPin(svg, id);
      return;
    }
    const i = ordered.findIndex((p) => p.id === id);
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % ordered.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + ordered.length) % ordered.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = ordered.length - 1;
    if (next < 0 || ordered.length === 0) return;
    e.preventDefault();
    focusPin(svg, ordered[next].id);
  };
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
        <AimArrow
          x1={active.x}
          y1={active.y}
          x2={ray.x2}
          y2={ray.y2}
          color={resolveAgent(catalog, active.agent).color}
        />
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
              data-pin-id={p.id}
              aria-label={`Finding ${p.n}: ${p.label}${on && ray ? ", aim direction shown on the map" : ""}`}
              aria-pressed={on}
              onKeyDown={(e) => onPinKey(e, p.id)}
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
