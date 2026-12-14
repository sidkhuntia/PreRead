import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_REPLAY_MAX_MS, DEMO_REPLAY_MIN_MS, demoReplayProblem, isDemoId } from "./demoReplay";

export interface GameTeamSummary {
  id: string;
  name: string;
  score: number;
  won: boolean;
}

export interface GameSummary {
  synthetic?: boolean;
  seriesId: string;
  gameId: string;
  map: string;
  event: string;
  startedAt: string;
  rounds: number;
  lowRate: boolean;
  teams: GameTeamSummary[];
}

export interface PlayerGameStat {
  playerId: string;
  name: string;
  teamId: string;
  agent: string;
  agentName: string;
  kills: number;
  deaths: number;
  assists: number | null;
  adr: number;
  hsPct: number | null;
  firstKills: number;
  casts: number;
}

export interface RoundSummary {
  roundNo: number;
  attackerId: string;
  defenderId: string;
  winnerId: string | null;
  winnerSide: "attack" | "defense" | null;
  outcome: "elimination" | "detonation" | "defuse" | "time";
  planted: boolean;
  defused: boolean;
  kills: number;
  casts: number;
  durationMs: number;
}

export interface GameDetail {
  synthetic?: boolean;
  summary: GameSummary;
  players: PlayerGameStat[];
  rounds: RoundSummary[];
}

export interface ReplayPlayerAbility {
  id: string;
  name: string;
  charges: number;
  ready: boolean;
}

export interface ReplayPlayerMeta {
  id: string;
  name: string;
  teamId: string;
  side: "attack" | "defense";
  agent: string;
  agentName: string;
}

export interface ReplayPlayerFrame {
  id: string;
  x: number | null;
  y: number | null;
  mx: number;
  my: number;
  alive: boolean;
  hp: number;
  armor: number;
  weapon: string;
  hasSpike: boolean;
  ult: number;
  abilities: ReplayPlayerAbility[];
}

export interface ReplayFrame {
  tMs: number;
  players: ReplayPlayerFrame[];
}

export interface ReplayCastEvent {
  type: "cast";
  tMs: number;
  playerId: string;
  teamId: string;
  agent: string;
  ability: string;
  abilityName: string;
  x: number | null;
  y: number | null;
  mx: number;
  my: number;
  aim: [number, number, number] | null;
  inGrid?: boolean;
}

export interface ReplayKillEvent {
  type: "kill";
  tMs: number;
  killerId: string;
  victimId: string;
  killerTeamId: string;
  victimTeamId: string;
  weapon: string;
  kx: number | null;
  ky: number | null;
  kmx: number;
  kmy: number;
  vx: number | null;
  vy: number | null;
  vmx: number;
  vmy: number;
}

export interface ReplayDamageEvent {
  type: "damage";
  tMs: number;
  attackerId: string;
  victimId: string;
  amount: number;
  source: string;
}

export interface ReplaySpikeEvent {
  type: "plant" | "defuse_start" | "defuse_stop" | "defuse_complete" | "explode";
  tMs: number;
  playerId: string;
  teamId: string;
  x: number | null;
  y: number | null;
  mx: number;
  my: number;
}

export type ReplayEvent = ReplayCastEvent | ReplayKillEvent | ReplayDamageEvent | ReplaySpikeEvent;

export interface RoundReplay {
  synthetic?: boolean;
  seriesId: string;
  gameId: string;
  map: string;
  roundNo: number;
  lowRate: boolean;
  freezeStartMs: number;
  durationMs: number;
  attackerId: string;
  defenderId: string;
  winnerId: string | null;
  scoreBefore: { attacker: number; defender: number };
  players: ReplayPlayerMeta[];
  frames: ReplayFrame[];
  events: ReplayEvent[];
}

export interface ReplayTarget {
  seriesId: string;
  gameId: string;
  roundNo: number;
  seekMs?: number | null;
  highlightAbility?: string | null;
  highlightAgent?: string | null;
  highlightCastMs?: number | null;
  /** True when the target came from a link. A linked target is never swapped for another game when the filters change. */
  linked?: boolean;
}

/** The replay part of a link, kept as written so the unavailable state can show what was asked for. */
export interface RawReplayLink {
  series: string | null;
  game: string | null;
  round: string | null;
  t: string | null;
}

export type ReplayLink =
  | { kind: "none" }
  | { kind: "ok"; target: ReplayTarget }
  | { kind: "invalid"; reason: string; raw: RawReplayLink };

export interface ReplayLinkOptions {
  /** Judges' build: demo ids are refused later with a snapshot error, so the synthetic pair check is skipped. */
  judge?: boolean;
  /** Demo build: only the synthetic games exist, so any other id is unavailable. */
  demoOnly?: boolean;
}

const WHOLE_ROUND = /^[1-9]\d{0,5}$/;
const SEEK_MS = /^-?\d{1,9}(\.\d+)?$/;
/** Ability and agent names as slugs. Anything else in a link is ignored rather than trusted. */
const HIGHLIGHT_SLUG = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const CAST_MS = /^-?\d{1,9}$/;

/**
 * The minimal context that lets a reopened link mark the scouted cast: the ability, optionally the agent and the cast
 * time. Nothing else about the scouted setup (counts, rates, positions) is put in a link. A malformed value drops
 * the highlight only; the replay itself still opens where the link says.
 */
export function parseHighlightParams(params: URLSearchParams): Pick<ReplayTarget, "highlightAbility" | "highlightAgent" | "highlightCastMs"> | null {
  const ability = (params.get("ability") ?? "").trim().toLowerCase();
  if (!HIGHLIGHT_SLUG.test(ability)) return null;
  const agentRaw = (params.get("agent") ?? "").trim().toLowerCase();
  const castRaw = (params.get("cast") ?? "").trim();
  return {
    highlightAbility: ability,
    highlightAgent: HIGHLIGHT_SLUG.test(agentRaw) ? agentRaw : null,
    highlightCastMs: CAST_MS.test(castRaw) ? Number(castRaw) : null,
  };
}

/** A round a person opened from a scouted setup. Rounds that end a chain carry no single final cast to point at. */
export interface RoundOpenRef {
  seriesId?: string;
  gameId?: string;
  round: number;
  clockMs?: number;
  chainEnd?: boolean;
}

/**
 * The replay to open for a scouted round: seek to two seconds before its clock, and mark the scouted cast. A chain-end
 * round seeks to the clock but marks nothing, because the final ability and agent are not known for it and a guess
 * would highlight the wrong cast. Null when the round has no match link.
 */
export function replayTargetForRound(
  ref: RoundOpenRef,
  cast: { ability?: string | null; agent?: string | null },
): ReplayTarget | null {
  if (!ref.seriesId || !ref.gameId) return null;
  const marked = ref.chainEnd !== true && Boolean(cast.ability);
  return {
    seriesId: ref.seriesId,
    gameId: ref.gameId,
    roundNo: ref.round,
    seekMs: computeSeekForCast(ref.clockMs),
    highlightAbility: marked ? cast.ability : null,
    highlightAgent: marked ? (cast.agent ?? null) : null,
    highlightCastMs: marked ? (ref.clockMs ?? null) : null,
  };
}

/**
 * Read `series`, `game`, `round` and `t` from a query string and check them together. The game and round are a pair:
 * a malformed value or an impossible pair is reported as invalid, never repaired. A link with none of the keys is
 * `none` (an ordinary visit). A missing `round` alone means round 1; every other absence or malformation is invalid.
 */
export function parseReplayLink(search: string, opts: ReplayLinkOptions = {}): ReplayLink {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return { kind: "none" };
  }
  const read = (key: string): string | null => {
    const v = params.get(key);
    return v === null ? null : v.trim().slice(0, 80);
  };
  const raw: RawReplayLink = { series: read("series"), game: read("game"), round: read("round"), t: read("t") };
  const seriesId = raw.series || null;
  const gameId = raw.game || null;
  if (!seriesId && !gameId) {
    // Round or time without a game cannot point at anything; only call it out when the link is plainly a replay link.
    return raw.round !== null || raw.t !== null ? invalidLink("The link names a round or a time but not which game it belongs to.", raw) : { kind: "none" };
  }
  if (!seriesId || !gameId) return invalidLink("The link names a series or a game but not both, so it cannot say which match to open.", raw);

  let roundNo = 1;
  if (raw.round !== null) {
    if (!WHOLE_ROUND.test(raw.round)) return invalidLink(`"${raw.round}" is not a round number. Rounds are whole numbers starting at 1.`, raw);
    roundNo = Number(raw.round);
  }
  let seekMs: number | null = null;
  if (raw.t !== null) {
    if (!SEEK_MS.test(raw.t)) return invalidLink(`"${raw.t}" is not a time in milliseconds.`, raw);
    seekMs = Number(raw.t);
  }

  if (!opts.judge) {
    const eitherDemo = isDemoId(seriesId) || isDemoId(gameId);
    if (eitherDemo || opts.demoOnly) {
      const problem = demoReplayProblem(seriesId, gameId, roundNo);
      if (problem) return invalidLink(problem, raw);
      if (seekMs !== null && (seekMs < DEMO_REPLAY_MIN_MS || seekMs > DEMO_REPLAY_MAX_MS)) {
        return invalidLink(`The synthetic replay runs from ${DEMO_REPLAY_MIN_MS / 1000}s to ${DEMO_REPLAY_MAX_MS / 1000}s, so ${seekMs / 1000}s is outside it.`, raw);
      }
    }
  }
  return { kind: "ok", target: { seriesId, gameId, roundNo, seekMs, linked: true, ...parseHighlightParams(params) } };
}

const invalidLink = (reason: string, raw: RawReplayLink): ReplayLink => ({ kind: "invalid", reason, raw });

export interface InterpolatedPlayer extends ReplayPlayerMeta, ReplayPlayerFrame {
  damagedRecently: boolean;
}

export interface ActiveCastOverlay {
  event: ReplayCastEvent;
  progress: number; // 0..1 across active window
  highlighted: boolean;
}

export interface ActiveKillOverlay {
  event: ReplayKillEvent;
  progress: number; // 0..1 across active window
}

export interface SpikeOverlayState {
  status: "carried" | "dropped" | "planted" | "defused" | "exploded";
  carrierId: string | null;
  x: number | null;
  y: number | null;
  mx: number;
  my: number;
  plantedAtMs: number | null;
  defusingBy: string | null;
}

export interface InterpolatedSnapshot {
  tMs: number;
  players: InterpolatedPlayer[];
  activeCasts: ActiveCastOverlay[];
  activeKills: ActiveKillOverlay[];
  activeDamages: ReplayDamageEvent[];
  spike: SpikeOverlayState;
  recentEvents: ReplayEvent[];
  aliveCounts: { attack: number; defense: number };
}

export const CAST_LEAD_MS = 200;
export const CAST_WINDOW_MS = 2500;
export const KILL_WINDOW_MS = 2000;
export const DAMAGE_WINDOW_MS = 900;

export function clampTime(tMs: number, minMs: number, maxMs: number): number {
  if (!Number.isFinite(tMs)) return minMs;
  if (maxMs < minMs) return minMs;
  return Math.max(minMs, Math.min(maxMs, tMs));
}

export function formatReplayClock(tMs: number): string {
  if (tMs < 0) {
    const sec = Math.ceil(Math.abs(tMs) / 1000);
    return `Buy -0:${String(sec).padStart(2, "0")}`;
  }
  const sec = Math.floor(tMs / 1000);
  const mins = Math.floor(sec / 60);
  return `${mins}:${String(sec % 60).padStart(2, "0")}`;
}

/**
 * Compute lead-in seek target (2s before the cast). Keeps buy-phase casts inside negative time
 * rather than clamping them away to 0.
 */
export function computeSeekForCast(clockMs?: number | null, freezeStartMs = -30_000): number {
  if (clockMs == null || !Number.isFinite(clockMs)) return 0;
  if (clockMs < 0) return Math.max(freezeStartMs, clockMs - 2000);
  return Math.max(0, clockMs - 2000);
}

/** Binary search for bracketing frames [f0, f1] such that f0.tMs <= tMs <= f1.tMs. */
export function findBracketingFrames(
  frames: ReplayFrame[],
  tMs: number,
): [ReplayFrame | null, ReplayFrame | null] {
  if (frames.length === 0) return [null, null];
  if (tMs <= frames[0].tMs) return [frames[0], frames[0]];
  const last = frames[frames.length - 1];
  if (tMs >= last.tMs) return [last, last];

  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].tMs <= tMs) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return [frames[lo], frames[hi]];
}

function lerp(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}

function lerpNullable(a: number | null, b: number | null, alpha: number): number | null {
  if (a == null && b == null) return null;
  if (a == null) return b;
  if (b == null) return a;
  return lerp(a, b, alpha);
}

function normSlug(value?: string | null): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, "-");
}

function matchesHighlight(
  ev: ReplayCastEvent,
  highlight?: { ability?: string | null; agent?: string | null; castMs?: number | null },
): boolean {
  if (!highlight?.ability) return false;
  const targetAb = normSlug(highlight.ability);
  const evAb = normSlug(ev.ability);
  const evName = normSlug(ev.abilityName);
  if (evAb !== targetAb && evName !== targetAb) return false;
  if (highlight.agent) {
    const targetAg = normSlug(highlight.agent);
    if (normSlug(ev.agent) !== targetAg) return false;
  }
  if (highlight.castMs != null && Number.isFinite(highlight.castMs)) {
    return Math.abs(ev.tMs - highlight.castMs) <= 3000;
  }
  return true;
}

export function interpolateRoundAt(
  replay: RoundReplay,
  rawTimeMs: number,
  highlight?: { ability?: string | null; agent?: string | null; castMs?: number | null },
): InterpolatedSnapshot {
  const tMs = clampTime(rawTimeMs, replay.freezeStartMs, replay.durationMs);
  const [f0, f1] = findBracketingFrames(replay.frames, tMs);

  const p0Map = new Map<string, ReplayPlayerFrame>();
  const p1Map = new Map<string, ReplayPlayerFrame>();
  for (const p of f0?.players ?? []) p0Map.set(p.id, p);
  for (const p of f1?.players ?? []) p1Map.set(p.id, p);

  const span = f0 && f1 ? f1.tMs - f0.tMs : 0;
  const alpha = span > 0 ? Math.max(0, Math.min(1, (tMs - f0!.tMs) / span)) : 0;

  const activeDamages: ReplayDamageEvent[] = [];
  const recentlyDamaged = new Set<string>();
  const activeCasts: ActiveCastOverlay[] = [];
  const activeKills: ActiveKillOverlay[] = [];
  const recentEvents: ReplayEvent[] = [];

  // Track last known death position for any killed player up to tMs
  const deathPos = new Map<string, { x: number | null; y: number | null; mx: number; my: number }>();

  let spike: SpikeOverlayState = {
    status: "dropped",
    carrierId: null,
    x: null,
    y: null,
    mx: 50,
    my: 50,
    plantedAtMs: null,
    defusingBy: null,
  };

  for (const ev of replay.events) {
    if (ev.tMs <= tMs) {
      if (ev.type !== "damage") {
        recentEvents.push(ev);
      }
      if (ev.type === "kill") {
        deathPos.set(ev.victimId, { x: ev.vx, y: ev.vy, mx: ev.vmx, my: ev.vmy });
      } else if (ev.type === "plant") {
        spike = {
          status: "planted",
          carrierId: null,
          x: ev.x,
          y: ev.y,
          mx: ev.mx,
          my: ev.my,
          plantedAtMs: ev.tMs,
          defusingBy: null,
        };
      } else if (ev.type === "defuse_start" && spike.status === "planted") {
        spike = { ...spike, defusingBy: ev.playerId };
      } else if (ev.type === "defuse_stop" && spike.status === "planted") {
        spike = { ...spike, defusingBy: null };
      } else if (ev.type === "defuse_complete") {
        spike = {
          ...spike,
          status: "defused",
          defusingBy: null,
          x: ev.x ?? spike.x,
          y: ev.y ?? spike.y,
          mx: ev.mx ?? spike.mx,
          my: ev.my ?? spike.my,
        };
      } else if (ev.type === "explode") {
        spike = {
          ...spike,
          status: "exploded",
          defusingBy: null,
          x: ev.x ?? spike.x,
          y: ev.y ?? spike.y,
          mx: ev.mx ?? spike.mx,
          my: ev.my ?? spike.my,
        };
      }
    }

    if (ev.type === "cast") {
      if (tMs >= ev.tMs - CAST_LEAD_MS && tMs <= ev.tMs + CAST_WINDOW_MS) {
        const progress = Math.max(0, Math.min(1, (tMs - (ev.tMs - CAST_LEAD_MS)) / (CAST_WINDOW_MS + CAST_LEAD_MS)));
        activeCasts.push({ event: ev, progress, highlighted: matchesHighlight(ev, highlight) });
      }
    } else if (ev.type === "kill") {
      if (tMs >= ev.tMs && tMs <= ev.tMs + KILL_WINDOW_MS) {
        const progress = Math.max(0, Math.min(1, (tMs - ev.tMs) / KILL_WINDOW_MS));
        activeKills.push({ event: ev, progress });
      }
    } else if (ev.type === "damage") {
      if (tMs >= ev.tMs && tMs <= ev.tMs + DAMAGE_WINDOW_MS) {
        activeDamages.push(ev);
        recentlyDamaged.add(ev.victimId);
      }
    }
  }

  let aliveAttack = 0;
  let aliveDefense = 0;
  const players: InterpolatedPlayer[] = replay.players.map((meta) => {
    const a = p0Map.get(meta.id);
    const b = p1Map.get(meta.id) ?? a;
    const deadByEvent = deathPos.has(meta.id);
    const alive = !deadByEvent && (a ? a.alive : true);

    let x: number | null = a?.x ?? null;
    let y: number | null = a?.y ?? null;
    let mx = a?.mx ?? 50;
    let my = a?.my ?? 50;

    if (!alive) {
      const dp = deathPos.get(meta.id);
      if (dp && dp.x != null && dp.y != null) {
        x = dp.x;
        y = dp.y;
        mx = dp.mx;
        my = dp.my;
      }
    } else if (a && b && span > 0) {
      x = lerpNullable(a.x, b.x, alpha);
      y = lerpNullable(a.y, b.y, alpha);
      mx = lerp(a.mx, b.mx, alpha);
      my = lerp(a.my, b.my, alpha);
    }

    if (alive) {
      if (meta.side === "attack") aliveAttack += 1;
      else aliveDefense += 1;
    }

    const hasSpike = alive && spike.status === "dropped" && Boolean(a?.hasSpike);
    if (hasSpike) {
      spike = {
        status: "carried",
        carrierId: meta.id,
        x,
        y,
        mx,
        my,
        plantedAtMs: null,
        defusingBy: null,
      };
    }

    return {
      ...meta,
      x,
      y,
      mx,
      my,
      alive,
      hp: alive ? (a?.hp ?? 100) : 0,
      armor: alive ? (a?.armor ?? 0) : 0,
      weapon: a?.weapon ?? "Classic",
      hasSpike,
      ult: a?.ult ?? 0,
      abilities: a?.abilities ?? [],
      damagedRecently: recentlyDamaged.has(meta.id),
    };
  });

  return {
    tMs,
    players,
    activeCasts,
    activeKills,
    activeDamages,
    spike,
    recentEvents,
    aliveCounts: { attack: aliveAttack, defense: aliveDefense },
  };
}

export type PlaybackSpeed = 0.5 | 1 | 2;

export interface ReplayClockOptions {
  minMs: number;
  maxMs: number;
  initialMs?: number;
  resetKey: string;
}

export function useReplayClock({ minMs, maxMs, initialMs = 0, resetKey }: ReplayClockOptions) {
  const [tMs, setTMs] = useState(() => clampTime(initialMs, minMs, maxMs));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const tRef = useRef(tMs);
  tRef.current = tMs;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const start = clampTime(initialMs, minMs, maxMs);
    tRef.current = start;
    setTMs(start);
    setPlaying(false);
  }, [resetKey, minMs, maxMs, initialMs]);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastNow));
      lastNow = now;
      const next = tRef.current + dt * speed;
      if (next >= maxMs) {
        tRef.current = maxMs;
        setTMs(maxMs);
        setPlaying(false);
        return;
      }
      tRef.current = next;
      setTMs(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, maxMs]);

  const seek = useCallback(
    (targetMs: number) => {
      const clamped = clampTime(targetMs, minMs, maxMs);
      tRef.current = clamped;
      setTMs(clamped);
    },
    [minMs, maxMs],
  );

  const play = useCallback(() => {
    if (tRef.current >= maxMs - 50) {
      tRef.current = minMs;
      setTMs(minMs);
    }
    setPlaying(true);
  }, [minMs, maxMs]);

  const pause = useCallback(() => setPlaying(false), []);

  const toggle = useCallback(() => {
    setPlaying((was) => {
      if (!was && tRef.current >= maxMs - 50) {
        tRef.current = minMs;
        setTMs(minMs);
      }
      return !was;
    });
  }, [minMs, maxMs]);

  const stepEvent = useCallback(
    (events: ReplayEvent[], dir: -1 | 1) => {
      const major = events.filter((e) => e.type !== "damage").map((e) => e.tMs);
      const unique = Array.from(new Set(major)).sort((a, b) => a - b);
      if (unique.length === 0) return;
      const cur = tRef.current;
      if (dir > 0) {
        const next = unique.find((ms) => ms > cur + 150);
        if (next != null) seek(next);
      } else {
        const prev = [...unique].reverse().find((ms) => ms < cur - 150);
        if (prev != null) seek(prev);
        else seek(minMs);
      }
    },
    [seek, minMs],
  );

  return { tMs, playing, speed, reducedMotion, setSpeed, seek, play, pause, toggle, stepEvent };
}
