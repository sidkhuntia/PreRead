import { useEffect, useState } from "react";
import { normalizeKey } from "./agents";

export interface MapCallout {
  regionName: string;
  superRegionName: string;
  label: string;
  x: number;
  y: number;
  mx: number;
  my: number;
}

export interface MapMeta {
  key: string;
  name: string;
  minimapUrl: string;
  xMultiplier: number;
  yMultiplier: number;
  xScalarToAdd: number;
  yScalarToAdd: number;
  callouts: MapCallout[];
}

export type MapCatalog = Record<string, MapMeta>;

const MAPS_ENDPOINT = "https://valorant-api.com/v1/maps";
const STORAGE_KEY = "preread:valorant-maps:v1";

interface RawCallout {
  regionName?: string | null;
  superRegionName?: string | null;
  location?: { x?: number; y?: number; z?: number } | null;
}

interface RawMap {
  displayName?: string | null;
  displayIcon?: string | null;
  xMultiplier?: number | null;
  yMultiplier?: number | null;
  xScalarToAdd?: number | null;
  yScalarToAdd?: number | null;
  callouts?: RawCallout[] | null;
}

function clampBox(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

export function formatCalloutLabel(superRegionName: string, regionName: string): string {
  const sr = superRegionName.trim();
  const rn = regionName.trim();
  if (!sr) return rn;
  if (!rn || sr.toLowerCase() === rn.toLowerCase()) return sr;
  if (rn.toLowerCase().startsWith(sr.toLowerCase())) return rn;
  return `${sr} ${rn}`;
}

/** Project game-space (x, y) in cm onto the 0..100 official VALORANT minimap box. */
export function projectGamePoint(
  meta: Pick<MapMeta, "xMultiplier" | "yMultiplier" | "xScalarToAdd" | "yScalarToAdd">,
  x: number,
  y: number,
): { mx: number; my: number } {
  const mx = (y * meta.xMultiplier + meta.xScalarToAdd) * 100;
  const my = (x * meta.yMultiplier + meta.yScalarToAdd) * 100;
  return { mx: clampBox(mx), my: clampBox(my) };
}

/** Use the official minimap projection when map metadata and raw game coordinates are available. */
export function resolvePoint(
  meta: MapMeta | null,
  fallbackMx: number,
  fallbackMy: number,
  gameX?: number | null,
  gameY?: number | null,
): { mx: number; my: number } {
  if (
    meta &&
    typeof gameX === "number" &&
    typeof gameY === "number" &&
    Number.isFinite(gameX) &&
    Number.isFinite(gameY)
  ) {
    return projectGamePoint(meta, gameX, gameY);
  }
  return { mx: fallbackMx, my: fallbackMy };
}

export function parseMapsPayload(payload: { data?: RawMap[] }): MapCatalog {
  const catalog: MapCatalog = {};
  for (const raw of payload.data ?? []) {
    if (!raw.displayName || !raw.displayIcon) continue;
    const xm = raw.xMultiplier ?? 0;
    const ym = raw.yMultiplier ?? 0;
    if (!xm || !ym) continue;
    const xs = raw.xScalarToAdd ?? 0;
    const ys = raw.yScalarToAdd ?? 0;
    const key = normalizeKey(raw.displayName);
    const callouts: MapCallout[] = [];
    for (const c of raw.callouts ?? []) {
      const lx = c.location?.x;
      const ly = c.location?.y;
      if (typeof lx !== "number" || typeof ly !== "number" || !Number.isFinite(lx) || !Number.isFinite(ly)) {
        continue;
      }
      const regionName = (c.regionName ?? "").trim();
      const superRegionName = (c.superRegionName ?? "").trim();
      const label = formatCalloutLabel(superRegionName, regionName);
      if (!label) continue;
      const pos = projectGamePoint(
        { xMultiplier: xm, yMultiplier: ym, xScalarToAdd: xs, yScalarToAdd: ys },
        lx,
        ly,
      );
      callouts.push({
        regionName,
        superRegionName,
        label,
        x: lx,
        y: ly,
        mx: pos.mx,
        my: pos.my,
      });
    }
    catalog[key] = {
      key,
      name: raw.displayName,
      minimapUrl: raw.displayIcon,
      xMultiplier: xm,
      yMultiplier: ym,
      xScalarToAdd: xs,
      yScalarToAdd: ys,
      callouts,
    };
  }
  return catalog;
}

let memoryCatalog: MapCatalog | null = null;
let inflight: Promise<MapCatalog> | null = null;

function readCachedCatalog(): MapCatalog | null {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MapCatalog;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export async function loadMapCatalog(): Promise<MapCatalog> {
  if (memoryCatalog) return memoryCatalog;
  const cached = readCachedCatalog();
  if (cached) {
    memoryCatalog = cached;
    return cached;
  }
  if (!inflight) {
    inflight = fetch(MAPS_ENDPOINT)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const parsed = json ? parseMapsPayload(json) : {};
        memoryCatalog = parsed;
        try {
          if (typeof sessionStorage !== "undefined" && Object.keys(parsed).length > 0) {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
          }
        } catch {
          // Ignore storage quota or private-mode errors.
        }
        return parsed;
      })
      .catch(() => {
        memoryCatalog = {};
        return {};
      });
  }
  return inflight;
}

export function useMapCatalog(): MapCatalog {
  const [catalog, setCatalog] = useState<MapCatalog>(() => import.meta.env.VITE_DEMO === "1" ? {} : memoryCatalog ?? readCachedCatalog() ?? {});
  useEffect(() => {
    // The public demo uses its own schematic and initials, including when offline.
    if (import.meta.env.VITE_DEMO === "1") return;
    let active = true;
    loadMapCatalog().then((loaded) => {
      if (active && Object.keys(loaded).length > 0) setCatalog(loaded);
    });
    return () => {
      active = false;
    };
  }, []);
  return catalog;
}

export function resolveMap(catalog: MapCatalog, mapName: string): MapMeta | null {
  if (!mapName) return null;
  return catalog[normalizeKey(mapName)] ?? null;
}

/** Closest official callout name for a game-space (x, y) point, or null when unavailable. */
export function nearestCallout(
  meta: MapMeta | null,
  gameX?: number | null,
  gameY?: number | null,
  maxDistCm = 3500,
): string | null {
  if (
    !meta ||
    meta.callouts.length === 0 ||
    typeof gameX !== "number" ||
    typeof gameY !== "number" ||
    !Number.isFinite(gameX) ||
    !Number.isFinite(gameY)
  ) {
    return null;
  }
  let best: MapCallout | null = null;
  let bestDist = Infinity;
  for (const c of meta.callouts) {
    const d = Math.hypot(c.x - gameX, c.y - gameY);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best && bestDist <= maxDistCm ? best.label : null;
}

/**
 * Match clustered plant-site centres to official A/B/C Site callouts using unique nearest-first pairing.
 * Any cluster without a nearby official Site callout keeps its numbered label (S1, S2, S3).
 */
export function resolveSiteLabels(
  meta: MapMeta | null,
  sites: { site: number; x?: number; y?: number }[],
  maxDistCm = 4000,
): Record<number, string> {
  const labels: Record<number, string> = {};
  for (const s of sites) {
    labels[s.site] = `S${s.site}`;
  }
  if (!meta) return labels;

  const siteCallouts = meta.callouts.filter(
    (c) => c.regionName.toLowerCase() === "site" && c.superRegionName.length > 0,
  );
  if (siteCallouts.length === 0) return labels;

  const pairs: { site: number; letter: string; dist: number }[] = [];
  for (const s of sites) {
    if (typeof s.x !== "number" || typeof s.y !== "number" || !Number.isFinite(s.x) || !Number.isFinite(s.y)) {
      continue;
    }
    for (const c of siteCallouts) {
      const dist = Math.hypot(s.x - c.x, s.y - c.y);
      if (dist <= maxDistCm) {
        pairs.push({ site: s.site, letter: c.superRegionName, dist });
      }
    }
  }
  pairs.sort((a, b) => a.dist - b.dist);

  const usedSites = new Set<number>();
  const usedLetters = new Set<string>();
  for (const p of pairs) {
    if (usedSites.has(p.site) || usedLetters.has(p.letter)) continue;
    labels[p.site] = p.letter;
    usedSites.add(p.site);
    usedLetters.add(p.letter);
  }
  return labels;
}

export function formatSiteName(site: number, badgeLabel?: string): string {
  if (badgeLabel && !/^S\d+$/.test(badgeLabel)) {
    return `Site ${badgeLabel}`;
  }
  return `Site ${site}`;
}
