import type { Placement, RoundRef } from "./data";

export interface ScreenAim {
  dx: number;
  dy: number;
  pitchDeg: number;
  pitchLabel: string;
}

/**
 * Convert a 3D game-space unit aim vector [aim_x, aim_y, aim_z] into the 0..100 SVG screen frame.
 * Matches src/preread/service/geometry.py: screen right is game +y, screen up is game +x (down is -x).
 */
export function aimToScreenVector(aim?: [number, number, number] | null): ScreenAim | null {
  if (!aim || aim.length < 3) return null;
  const [ax, ay, az] = aim;
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) return null;
  const rawDx = ay;
  const rawDy = -ax;
  const mag = Math.hypot(rawDx, rawDy);
  const clampedZ = Math.max(-1, Math.min(1, az));
  const pitchDeg = Math.round((Math.asin(clampedZ) * 180) / Math.PI);
  const pitchLabel =
    pitchDeg >= 20
      ? `High lineup (+${pitchDeg} deg)`
      : pitchDeg <= -20
        ? `Ground aim (${pitchDeg} deg)`
        : "Level aim";
  if (mag < 0.05) {
    return { dx: 0, dy: 0, pitchDeg, pitchLabel };
  }
  return { dx: rawDx / mag, dy: rawDy / mag, pitchDeg, pitchLabel };
}

export function aimRayEndpoint(
  x: number,
  y: number,
  aim?: [number, number, number] | null,
  length = 11,
): { x2: number; y2: number; screen: ScreenAim } | null {
  const screen = aimToScreenVector(aim);
  if (!screen || (screen.dx === 0 && screen.dy === 0)) return null;
  const x2 = Math.max(3, Math.min(97, x + screen.dx * length));
  const y2 = Math.max(3, Math.min(97, y + screen.dy * length));
  return { x2, y2, screen };
}

/** Signed percentage-point gap between team rate and league baseline. */
export function gapPp(teamRate: number, leagueRate: number): number {
  return Math.round((teamRate - leagueRate) * 100);
}

export function formatGapPp(teamRate: number, leagueRate: number): string {
  const pp = gapPp(teamRate, leagueRate);
  if (pp > 0) return `+${pp} pp`;
  return `${pp} pp`;
}

export interface GroupedRounds {
  game: string;
  gameLabel: string;
  gameId?: string;
  seriesId?: string;
  rounds: RoundRef[];
}

export function groupRoundsByGame(roundRefs: Placement["roundRefs"]): GroupedRounds[] {
  const byGame = new Map<string, { gameLabel: string; gameId?: string; seriesId?: string; rounds: RoundRef[] }>();
  for (const ref of roundRefs) {
    const key = ref.gameId || ref.game;
    const existing = byGame.get(key) ?? {
      gameLabel: ref.gameLabel ?? ref.game,
      gameId: ref.gameId,
      seriesId: ref.seriesId,
      rounds: [],
    };
    existing.rounds.push(ref);
    byGame.set(key, existing);
  }
  return Array.from(byGame.values()).map((entry) => ({
    game: entry.gameLabel,
    gameLabel: entry.gameLabel,
    gameId: entry.gameId,
    seriesId: entry.seriesId,
    rounds: [...entry.rounds].sort((a, b) => a.round - b.round),
  }));
}
