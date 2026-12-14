// SYNTHETIC demo data. Not from GRID. The real app reads aggregates from the local API.
// One story across every screen: Cloud9 Demo vs Rivals Demo on Lotus, three games (see demoRounds.ts, the one round model every count and link here is read from).
// Cloud9 attacks rounds 1-12 and defends 13-22; Rivals attacks 13-22 and defends 1-12.
import type { Interpret, League, MirrorTeam, Radar, Team, WindowOpt } from "./api";
import {
  DEMO_C9_ID,
  DEMO_CASTS,
  DEMO_LATER_GAME,
  DEMO_RIVALS_ID,
  DEMO_SITES,
  castRounds,
  chainRounds,
  demoGameId,
  demoRounds,
  sideRoundCount,
  type DemoRound,
  type DemoSite,
} from "./demoRounds";
import { clockLabel } from "./format";
export type Reliability = "reliable" | "early signal" | "not enough";

export interface RoundRef {
  /** Chain links seek to the final cast, which may belong to a different placement. */
  chainEnd?: true;
  game: string;
  gameLabel?: string;
  seriesId?: string;
  gameId?: string;
  round: number;
  clock: string;
  clockMs?: number;
}

export interface Placement {
  id: number;
  label: string;
  agent: string;
  ability: string;
  agentSlug?: string;
  abilitySlug?: string;
  side: "Attack" | "Defense";
  x: number; // 0..100 on the map canvas
  y: number;
  gx?: number | null; // raw game-space x in cm (projected onto the official minimap)
  gy?: number | null; // raw game-space y in cm
  aim?: [number, number, number] | null;
  casts: number;
  games: number;
  rounds: number;
  buyPhase: boolean;
  landing: "damage-confirmed" | "estimated" | "aim only";
  teamHits: number;
  teamTrials: number;
  /** Other teams' rate over all their rounds on this map and side. Null when the backend has no rounds to count. */
  leagueRate: number | null;
  interval: [number, number] | null;
  distinctive: boolean;
  lowRate?: boolean;
  leadSeconds: number | null;
  visibleFrom: string | null;
  roundRefs: RoundRef[];
  /** Plain place name for synthetic demo rows; real rows resolve a callout from the map catalogue. */
  place?: string;
  /** Rate for peer teams (fraction) when the API provides it. */
  peerRate?: number | null;
  /** Rate among rounds where the setup was possible (fraction) when the API provides it. */
  eligibleRate?: number | null;
  /** Rounds behind each baseline rate (denominators). A null entry means that baseline could not be built. */
  baselineRounds?: BaselineRounds | null;
  /** Counts on the later games that were not used to find the spot. Null when there is no later game. */
  heldOut?: HeldOut | null;
  /** Local-only check using the setup defined on earlier games, independent of the all-game centre. */
  earlierSample?: HeldOut | null;
  earlierBenchmark?: number | null;
  /**
   * Aggregate summary of the later check, safe to travel in a snapshot: the highest earlier comparison rate, its
   * group, and the range of the later rate. Older data has only `earlierSample` and `earlierBenchmark`.
   */
  laterCheck?: LaterCheck | null;
  unobservedRounds?: number | null;
  /** Backend verdict on the later games: true, false, or null when it was not checked. The UI never recomputes it. */
  repeated?: boolean | null;
  /** The cast chain this spot belongs to and the site the spike was then planted on. */
  sequence?: SequenceEvidence | null;
}

export interface BaselineRounds {
  league: number | null;
  eligible: number | null;
  peer: number | null;
}

export interface HeldOut {
  hits: number;
  rounds: number;
  games: number;
}

export type ComparisonKey = "league" | "eligible" | "peer";

/**
 * The later check for one setup. The setup is fixed on the earlier games, counted on the later games, and the lower
 * end of the later 95% range is compared with `benchmark`: the highest comparison rate available under that same
 * earlier definition. `cohort` names the group that rate comes from. A null is "not available", never zero.
 */
export interface LaterCheck {
  benchmark: number | null;
  cohort: ComparisonKey | null;
  /** Rounds behind the benchmark group. */
  benchmarkRounds: number | null;
  /** 95% range of the later rate. The backend compares its lower end with `benchmark`. */
  laterInterval: [number, number] | null;
  /** The setup on the earlier games: rounds with it, the team's rounds there, and the games. */
  earlierSample: HeldOut | null;
}

/**
 * What the chain's later games were tested against: the earlier rate of the same site in planted rounds WITHOUT the
 * chain, smoothed as (hits + 1) / (rounds + 2). `hits` and `rounds` are the raw earlier counts behind it.
 */
export interface ChainBenchmark {
  rate: number | null;
  hits: number;
  rounds: number;
  smoothed: boolean;
}

/** Later-games support for a chain: planted rounds that had the chain, and how many of them were on `site`. */
export interface LaterSupport {
  hits: number;
  rounds: number;
  games: number;
}

/**
 * A bounded chain of rehearsed casts (a pair or triple, in cast order) and the site the spike was then planted on.
 * `rounds` counts planted rounds that had the chain before the plant, `hits` those planted on `site`. `teamRate`
 * is the team's baseline: its share of ALL planted rounds on `site`, not the chain's own rate.
 * `validated` is the backend's verdict on the later games: true, false, or null when too few later rounds had the chain.
 */
export interface SequenceEvidence {
  label: string;
  hits: number;
  rounds: number;
  site: number;
  teamRate: number | null;
  validated: boolean | null;
  adjustedP: number | null;
  later: LaterSupport | null;
  /** The earlier non-chain benchmark the later games were tested against. Absent in older data. */
  benchmark?: ChainBenchmark | null;
  /** Ids of the placements that make up the chain. The same chain is attached to each member. */
  members: number[];
  roundRefs: RoundRef[];
}

/** The backend's chain test settings (SeqParams): fewest later planted rounds for a verdict, and the one-sided level. */
const MIN_LATER_CHAIN_ROUNDS = 3;
const CHAIN_TEST_ALPHA = 0.05;

/** P(X >= h) for X ~ Binomial(n, p0), as in the backend's `binom_sf`. */
function binomSf(h: number, n: number, p0: number): number {
  if (h <= 0) return 1;
  if (h > n) return 0;
  let sum = 0;
  for (let i = h; i <= n; i++) {
    let comb = 1;
    for (let j = 1; j <= i; j++) comb = comb * (n - i + j) / j;
    sum += comb * p0 ** i * (1 - p0) ** (n - i);
  }
  return Math.min(1, sum);
}

/** A link to one round, at the clock time a cast happened. Round links come only from the round model. */
function refOf(round: DemoRound, clockMs: number): RoundRef {
  const game = `Game ${round.gameNo}`;
  return { game, gameLabel: game, seriesId: round.seriesId, gameId: round.gameId, round: round.roundNo, clock: clockLabel(clockMs), clockMs };
}

/** 95% Wilson range, the same formula the backend uses. Demo data only: real ranges come from the API. */
function wilson(hits: number, rounds: number): [number, number] {
  const z = 1.96, p = hits / rounds, d = 1 + z * z / rounds;
  const c = (p + z * z / (2 * rounds)) / d, h = z * Math.sqrt(p * (1 - p) / rounds + z * z / (4 * rounds * rounds)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** The later check for a demo setup, from the same rule as the backend: the highest comparison rate, in its group. */
function demoLaterCheck(p: Placement): LaterCheck | null {
  if (!p.heldOut || !p.earlierSample) return null;
  const groups: [ComparisonKey, number | null | undefined, number | null | undefined][] = [
    ["peer", p.peerRate, p.baselineRounds?.peer], ["eligible", p.eligibleRate, p.baselineRounds?.eligible], ["league", p.leagueRate, p.baselineRounds?.league],
  ];
  let best: [ComparisonKey, number, number | null] | null = null;
  for (const [key, rate, rounds] of groups) {
    if (typeof rate === "number" && (best === null || rate > best[1])) best = [key, rate, rounds ?? null];
  }
  return {
    benchmark: best?.[1] ?? null, cohort: best?.[0] ?? null, benchmarkRounds: best?.[2] ?? null,
    laterInterval: wilson(p.heldOut.hits, p.heldOut.rounds), earlierSample: p.earlierSample,
  };
}

/** What a demo placement takes from outside the round model: baselines, copy and whether the later check was run. */
type Extra = Partial<Pick<Placement, "peerRate" | "eligibleRate" | "baselineRounds" | "distinctive" | "visibleFrom" | "leadSeconds" | "sequence">> & {
  /** False when the later games were not checked (for example no peer baseline), even though the setup appears in them. */
  checked: boolean;
};

/**
 * One demo placement. The round links, counts, team rounds, range, later split, earlier definition and verdict are all
 * read from the round model, so a placement can never cite a round where its cast did not happen.
 */
function make(id: number, leagueRate: number, extra: Extra): Placement {
  const spec = DEMO_CASTS[id];
  const { checked, ...rest } = extra;
  const refList = castRounds(id).map(({ round, cast }) => refOf(round, cast.tMs));
  const teamTrials = sideRoundCount(spec.teamId, spec.side);
  const laterId = demoGameId(DEMO_LATER_GAME);
  const laterRefs = refList.filter((r) => r.gameId === laterId);
  const heldOut: HeldOut | null = checked
    ? { hits: laterRefs.length, rounds: sideRoundCount(spec.teamId, spec.side, [DEMO_LATER_GAME]), games: 1 }
    : null;
  const out: Placement = {
    id, label: spec.label, agent: spec.agent, ability: spec.ability, agentSlug: spec.agentSlug, abilitySlug: spec.abilitySlug, side: spec.side,
    place: spec.place, x: spec.x, y: spec.y, gx: spec.gx, gy: spec.gy, aim: spec.aim, buyPhase: spec.buyPhase, landing: spec.landing,
    casts: refList.length, games: new Set(refList.map((r) => r.gameId)).size, rounds: refList.length,
    teamHits: refList.length, teamTrials, leagueRate, interval: wilson(refList.length, teamTrials), distinctive: true,
    leadSeconds: null, visibleFrom: null, roundRefs: refList,
    heldOut,
    earlierSample: heldOut ? { hits: refList.length - laterRefs.length, rounds: teamTrials - heldOut.rounds, games: DEMO_LATER_GAME - 1 } : null,
    repeated: null,
    ...rest,
  };
  out.laterCheck = demoLaterCheck(out);
  if (out.laterCheck?.benchmark != null && out.laterCheck.laterInterval) out.repeated = out.laterCheck.laterInterval[0] > out.laterCheck.benchmark;
  return out;
}

/**
 * A cast chain read from the round model: the planted rounds where the members were cast in order before the plant,
 * how many of them went to `site`, the later split, and the benchmark (the same site in earlier planted rounds without
 * the chain, smoothed). The verdict is the backend's: with at least 3 later planted rounds, a one-sided binomial test of
 * the later hits against the benchmark at the 5% level, and a later rate above the benchmark.
 * The demo does not run the candidate search or Holm correction, so it has no adjusted p-value.
 */
function chainFor(members: number[], site: DemoSite): SequenceEvidence {
  const specs = members.map((id) => DEMO_CASTS[id]);
  const team = specs[0].teamId;
  if (specs.some((s) => s.teamId !== team || s.side !== "Attack")) throw new Error("a chain is made of one team's attack setups");
  const had = chainRounds(members);
  const planted = demoRounds.filter((r) => r.attackerId === team && r.planted);
  const onSite = (r: DemoRound) => r.site === site;
  const later = had.filter((r) => r.gameNo === DEMO_LATER_GAME);
  const plain = planted.filter((r) => r.gameNo < DEMO_LATER_GAME && !had.includes(r));
  const benchHits = plain.filter(onSite).length;
  const benchmark: ChainBenchmark = { rate: (benchHits + 1) / (plain.length + 2), hits: benchHits, rounds: plain.length, smoothed: true };
  const laterSupport: LaterSupport | null = later.length ? { hits: later.filter(onSite).length, rounds: later.length, games: 1 } : null;
  const validated = laterSupport && laterSupport.rounds >= MIN_LATER_CHAIN_ROUNDS
    ? binomSf(laterSupport.hits, laterSupport.rounds, benchmark.rate!) <= CHAIN_TEST_ALPHA && laterSupport.hits / laterSupport.rounds > benchmark.rate!
    : null;
  const clockMs = specs[specs.length - 1].clockMs;
  return {
    label: specs.map((s) => s.ability).join(" then "), hits: had.filter(onSite).length, rounds: had.length, site,
    teamRate: planted.length ? planted.filter(onSite).length / planted.length : null,
    validated, adjustedP: null, later: laterSupport, benchmark, members, roundRefs: had.map((r) => refOf(r, clockMs)),
  };
}

const darkCoverThenToxic = chainFor([5, 1], 2);
const toxicThenRecon = chainFor([1, 4], 2);

/** Scouting story: Rivals Demo. */
export const demoOpponentPlacements: Placement[] = [
  make(1, 0.14, {
    checked: true, peerRate: 0.2, eligibleRate: 0.18, baselineRounds: { league: 640, eligible: 410, peer: 220 },
    visibleFrom: "B site", leadSeconds: 14, sequence: darkCoverThenToxic,
  }),
  make(4, 0.06, {
    checked: true, peerRate: 0.14, eligibleRate: 0.1, baselineRounds: { league: 640, eligible: 380, peer: 220 },
    visibleFrom: "A main", leadSeconds: 11, sequence: toxicThenRecon,
  }),
  make(5, 0.4, { checked: true, distinctive: false, baselineRounds: { league: 640, eligible: 300, peer: 220 }, sequence: darkCoverThenToxic }),
  make(2, 0.04, { checked: true, peerRate: 0.09, eligibleRate: 0.07, baselineRounds: { league: 700, eligible: 520, peer: 240 } }),
  make(3, 0.03, { checked: false, peerRate: null, eligibleRate: 0.05, baselineRounds: { league: 700, eligible: 330, peer: null } }),
];

/** Mirror story: Cloud9 Demo as seen by an opponent. */
export const demoCloud9Placements: Placement[] = [
  make(11, 0.06, { checked: true, peerRate: 0.1, eligibleRate: 0.08, baselineRounds: { league: 700, eligible: 450, peer: 240 } }),
  make(12, 0.04, { checked: true, peerRate: 0.1, eligibleRate: 0.075, baselineRounds: { league: 700, eligible: 480, peer: 240 } }),
  make(13, 0.3, { checked: false, distinctive: false, baselineRounds: { league: 700, eligible: 320, peer: 240 } }),
  make(14, 0.11, { checked: true, peerRate: 0.22, eligibleRate: 0.18, baselineRounds: { league: 700, eligible: 410, peer: 240 } }),
  make(15, 0.04, { checked: false, peerRate: 0.09, eligibleRate: 0.06, baselineRounds: { league: 700, eligible: 360, peer: 240 } }),
];

/** Every demo placement, for tests and tooling. */
export const demoPlacements: Placement[] = [...demoOpponentPlacements, ...demoCloud9Placements];

/** Synthetic placements for a demo team id; unknown ids get the opponent story. */
export function demoPlacementsFor(team: string, side: "attack" | "defense"): Placement[] {
  const set = team === DEMO_C9_ID ? demoCloud9Placements : demoOpponentPlacements;
  return set.filter((p) => p.side.toLowerCase() === side);
}

export const demoLeagues: League[] = [{ league: "Game Changers NA", years: ["2026"], teams: 2 }];
export const demoTeams: Team[] = [{ id: DEMO_RIVALS_ID, name: "Rivals Demo (synthetic)", games: 3 }];
export const demoMaps: string[] = ["lotus"];

const opponent = (id: number): Placement => demoOpponentPlacements.find((p) => p.id === id)!;

const wc = (rounds: number, teamRounds: number) => ({
  rounds, games: Math.min(rounds, 3), casts: rounds, teamRounds, rate: teamRounds ? rounds / teamRounds : null,
  interval: teamRounds ? ([Math.max(0, rounds / teamRounds - 0.15), Math.min(1, rounds / teamRounds + 0.15)] as [number, number]) : null,
});

export const demoWindows: WindowOpt[] = [
  { id: "Demo Kickoff", games: 3, first: "2026-02-01" },
  { id: "Demo Split 1", games: 3, first: "2026-04-01" },
];

export const demoRadar: Radar = {
  synthetic: true, lowRate: false, tooThin: false,
  reference: { rounds: 30, games: 3, thin: false }, current: { rounds: 30, games: 3, thin: false },
  items: [
    { ability: "recon-bolt", agent: "sova", abilityName: "Recon Bolt", agentName: "Sova", status: "new", x: 4401, y: 4918, mx: 81, my: 60, aim: [0.76, 0.34, 0.55], ref: wc(0, 30), cur: wc(opponent(4).rounds, 30), thin: false },
    { ability: "nanoswarm", agent: "killjoy", abilityName: "Nanoswarm", agentName: "Killjoy", status: "dropped", x: 5311, y: -3148, mx: 23, my: 54, aim: [-0.3, 0.92, -0.15], ref: wc(8, 30), cur: wc(0, 30), thin: false },
    { ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", status: "kept", x: 4877, y: -48, mx: 45, my: 57, aim: [0.85, -0.45, 0.04], ref: wc(11, 30), cur: wc(opponent(1).rounds, 30), thin: false },
  ],
};

export const demoMirror: MirrorTeam[] = [{ id: DEMO_C9_ID, name: "Cloud9 Demo (synthetic)", games: 3, lowRate: false }];

/** The team's own count for a setup, read from the placement it lines up with. */
const teamEvidence = (p: Placement) => ({
  teamRounds: p.teamTrials, teamWith: p.teamHits, teamRate: p.teamHits / p.teamTrials, interval: p.interval, thin: false, games: p.games,
});

/** Pre-site window for the Rivals Demo story: each setup lines up with a placement above. */
export const demoInterpret: Interpret = {
  synthetic: true, map: "lotus", status: "ok", rounds: 600, games: 40, windowFrom: 20, windowTo: 10, reliable: true,
  gain: { gainMap: 0.08, ciMap: [0.05, 0.11], gainTeam: 0.09, ciTeam: [0.06, 0.12] },
  sites: [
    { site: 1, ...DEMO_SITES[1], rounds: 200 },
    { site: 2, ...DEMO_SITES[2], rounds: 180 },
    { site: 3, ...DEMO_SITES[3], rounds: 220 },
  ],
  evidence: [
    { feature: "d|1|attacker", site: 1, ability: "dark-cover", agent: "omen", abilityName: "Dark Cover", agentName: "Omen", side: "attacker", x: 3864, y: -1577, mx: 34, my: 64,
      roundsAtSite: 200, withUtility: 60, rateAtSite: 0.3, roundsElsewhere: 400, withUtilityElsewhere: 20, rateElsewhere: 0.05, uplift: 0.25,
      team: teamEvidence(opponent(5)) },
    { feature: "e|2|attacker", site: 2, ability: "toxic-screen", agent: "viper", abilityName: "Toxic Screen", agentName: "Viper", side: "attacker", x: 4877, y: -48, mx: 45, my: 57,
      roundsAtSite: 180, withUtility: 36, rateAtSite: 0.2, roundsElsewhere: 420, withUtilityElsewhere: 17, rateElsewhere: 0.04, uplift: 0.16,
      team: teamEvidence(opponent(1)) },
    { feature: "f|3|attacker", site: 3, ability: "recon-bolt", agent: "sova", abilityName: "Recon Bolt", agentName: "Sova", side: "attacker", x: 4401, y: 4918, mx: 81, my: 60,
      roundsAtSite: 220, withUtility: 55, rateAtSite: 0.25, roundsElsewhere: 380, withUtilityElsewhere: 19, rateElsewhere: 0.05, uplift: 0.2,
      team: teamEvidence(opponent(4)) },
  ],
};
