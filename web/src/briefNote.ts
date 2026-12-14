import { baselineOf, chainOf, checkOf, curateRounds, placeOf, rateOf, type Chain, type Check, type Located } from "./brief";
import type { ComparisonKey, HeldOut, Placement, RoundRef } from "./data";
import { pct } from "./format";

/**
 * Plain-language copy for one finding, shared by the Brief and the Mirror audit: the three questions (what did the
 * team keep doing, does everyone do that, did it happen again), the comparison groups, the map explainer and the
 * copyable scouting note. Pure functions, no React. Every number comes from the placement as sent. A missing value
 * stays missing: it is never turned into zero and never shown as a result.
 */

/** A comparison group with fewer rounds than this is flagged as small. A display caveat, not a verdict. */
export const SMALL_SAMPLE_ROUNDS = 100;
/** Fewer later games than this is described as limited evidence. A display caveat, not a verdict. */
export const FEW_LATER_GAMES = 3;

export const num = (n: number): string => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const precisePct = (rate: number) => `${Math.round(rate * 1000) / 10}%`;
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Rounds in which a comparison group did the play, recovered from its rate and round count. Only returned when the
 * product is a whole number, so a rounded rate never invents a count.
 */
export function hitsOf(rate: number | null | undefined, rounds: number | null | undefined): number | null {
  if (typeof rate !== "number" || typeof rounds !== "number" || rounds <= 0) return null;
  const raw = rate * rounds;
  const whole = Math.round(raw);
  return Math.abs(raw - whole) < 1e-8 ? whole : null;
}

export interface Group {
  key: ComparisonKey;
  label: string;
  rate: number | null;
  rounds: number | null;
  hits: number | null;
  /** True when the group has a rate but fewer than SMALL_SAMPLE_ROUNDS rounds behind it. */
  small: boolean;
}

function group(key: Group["key"], label: string, rate: number | null | undefined, rounds: number | null | undefined): Group {
  const r = typeof rate === "number" ? rate : null;
  const n = typeof rounds === "number" ? rounds : null;
  return { key, label, rate: r, rounds: n, hits: hitsOf(r, n), small: r !== null && n !== null && n < SMALL_SAMPLE_ROUNDS };
}

/** The three comparison groups, in a fixed order, each with the rounds behind it. */
export function comparisonGroups(p: Placement): Group[] {
  const b = p.baselineRounds ?? null;
  return [
    group("league", "All other teams, any agent", p.leagueRate, b?.league),
    group("eligible", "Other teams that had this agent", p.eligibleRate, b?.eligible),
    group("peer", "Comparable teams in the same competitions", p.peerRate, b?.peer),
  ];
}

/** "149 of 3,201 rounds (5%)", "5% of 3,201 rounds" when the count is not exact, or a plain note when missing. */
export function groupCount(g: Group): string {
  if (g.rate === null) return "no comparison available";
  if (g.rounds === null) return precisePct(g.rate);
  if (g.hits !== null) return `${num(g.hits)} of ${num(g.rounds)} rounds (${precisePct(g.rate)})`;
  return `${precisePct(g.rate)} of ${num(g.rounds)} rounds`;
}

export interface Comparison {
  /** Short noun phrase, e.g. "Other teams with Viper". */
  label: string;
  rate: number | null;
  rounds: number | null;
  hits: number | null;
  small: boolean;
  /** Which group this is, or the strictest one when other teams with this agent could not be built. */
  key: Group["key"];
}

/**
 * The comparison shown in the story: other teams that had the same agent, because only they could make the same
 * play. When that group could not be built, the strictest group that exists, never a zero.
 */
export function primaryComparison(p: Placement): Comparison {
  const eligible = comparisonGroups(p).find((g) => g.key === "eligible")!;
  if (eligible.rate !== null) {
    return { key: "eligible", label: `Other teams with ${p.agent}`, rate: eligible.rate, rounds: eligible.rounds, hits: eligible.hits, small: eligible.small };
  }
  const b = baselineOf(p);
  const g = comparisonGroups(p).find((x) => x.rate === b.rate && x.rounds === b.rounds) ?? comparisonGroups(p).find((x) => x.rate === b.rate);
  return { key: g?.key ?? "league", label: b.label, rate: b.rate, rounds: b.rounds, hits: g?.hits ?? null, small: g?.small ?? false };
}

/** Where a comparison group's rounds come from, said plainly and kept with every comparison. */
export const COMPARISON_SCOPE =
  "Other teams' rounds on this map and side, counted over their full history in this data and only in games with ability data.";

/** What the shown comparison covers. Narrower or broader than the same-agent group is said out loud. */
export function comparisonScope(key: ComparisonKey | null): string {
  switch (key) {
    case "eligible":
      return "Full history, so it describes what teams did and is not a test. Only teams with this agent in the game count: only they could make the same play.";
    case "peer":
      return "Full history, so it describes what teams did and is not a test. Only teams with this agent, in the same competitions as this team, count.";
    case "league":
      return "Full history, so it describes what teams did and is not a test. This is the broadest group: every other team on this map and side, with or without this agent.";
    default:
      return "Without a comparison, we cannot say how unusual this is.";
  }
}

export interface Later {
  available: boolean;
  hits: number;
  rounds: number;
  games: number;
  rate: number | null;
  check: Check;
  /** True when the later games are too few to lean on. */
  few: boolean;
}

/** What the later games showed. `available` is false when there were no later rounds to count. */
export function laterOf(p: Placement): Later {
  const h = p.heldOut ?? null;
  const available = !!h && h.rounds > 0;
  return {
    available,
    hits: available ? h.hits : 0,
    rounds: available ? h.rounds : 0,
    games: available ? h.games : 0,
    rate: available ? h.hits / h.rounds : null,
    check: checkOf(p.repeated),
    few: available && h.games < FEW_LATER_GAMES,
  };
}

/** Verdict labels, shared by the Brief and the audit. A setup can appear again without clearing the comparison. */
export const LATER_LABEL: Record<Check, string> = {
  held: "Cleared the comparison again",
  "not-held": "Did not clear the comparison again",
  unchecked: "Could not check",
};

/** Same labels for a chain of casts, wording kept parallel. */
export const CHAIN_LABEL: Record<Check, string> = {
  held: "Cleared the comparison again",
  "not-held": "Did not clear the comparison again",
  unchecked: "Too few later rounds to check",
};

/** "10 of 20 rounds in the last 2 games", or why there is nothing to show. */
export function laterLine(p: Placement): string {
  const l = laterOf(p);
  if (!l.available) return "Later games could not be checked for this setup.";
  return `${num(l.hits)} of ${num(l.rounds)} rounds in the last ${l.games === 1 ? "game" : `${num(l.games)} games`}.`;
}

/** The group of other teams a benchmark comes from, in a phrase that follows "for". */
const COHORT_PHRASE: Record<ComparisonKey, string> = {
  league: "all other teams, any agent",
  eligible: "other teams that had this agent",
  peer: "comparable teams in the same competitions",
};

const rate01 = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);

export interface LaterBenchmark {
  /** The highest comparison rate under the earlier definition, or null when none could be built. */
  rate: number | null;
  /** Its group. Null when the data predates the group being recorded. */
  cohort: ComparisonKey | null;
  rounds: number | null;
  hits: number | null;
  /** True when the group has fewer than SMALL_SAMPLE_ROUNDS rounds behind it. */
  small: boolean;
}

/** The benchmark the later games were checked against. Older data carries only a bare rate, or nothing. */
export function laterBenchmarkOf(p: Placement): LaterBenchmark {
  const lc = p.laterCheck ?? null;
  const rate = rate01(lc?.benchmark) ?? rate01(p.earlierBenchmark);
  const rounds = typeof lc?.benchmarkRounds === "number" && lc.benchmarkRounds >= 0 ? lc.benchmarkRounds : null;
  const cohort = rate !== null ? lc?.cohort ?? null : null;
  return { rate, cohort, rounds, hits: hitsOf(rate, rounds), small: rate !== null && rounds !== null && rounds < SMALL_SAMPLE_ROUNDS };
}

/** The 95% range of the later rate, as sent. Never recomputed here. A malformed pair counts as missing. */
export function laterRangeOf(p: Placement): [number, number] | null {
  const r = p.laterCheck?.laterInterval;
  if (!Array.isArray(r) || r.length !== 2) return null;
  const [lo, hi] = [rate01(r[0]), rate01(r[1])];
  return lo !== null && hi !== null && lo <= hi ? [lo, hi] : null;
}

/** The setup as defined on the earlier games: rounds with it, the team's rounds there, and the games. */
export const earlierSampleOf = (p: Placement): HeldOut | null => p.laterCheck?.earlierSample ?? p.earlierSample ?? null;

/** "20% for comparable teams in the same competitions (44 of 220 rounds)". Empty when there is no benchmark. */
export function benchmarkPhrase(b: LaterBenchmark): string {
  if (b.rate === null) return "";
  const who = b.cohort ? COHORT_PHRASE[b.cohort] : "the other-team group with the highest rate";
  const count = b.hits !== null && b.rounds !== null ? ` (${num(b.hits)} of ${num(b.rounds)} rounds)` : b.rounds !== null ? ` (${num(b.rounds)} rounds)` : "";
  return `${precisePct(b.rate)} for ${who}${count}`;
}

/** Said beside the verdict whenever the later games are few. A display caveat, not a verdict. */
export const limitedLaterLine = (games: number): string => `Only ${plural(games, "later game")}, so treat this as limited evidence.`;

/** "95% range for the later rate: 30% to 70%.", or null when the backend sent no range. */
export function laterRangeLine(p: Placement): string | null {
  const r = laterRangeOf(p);
  return r ? `95% range for the later rate: ${precisePct(r[0])} to ${precisePct(r[1])}.` : null;
}


/**
 * What the later games were compared with, and how that came out. The lower 95% bound of the later rate must be above
 * the highest other-team rate for this setup. That rate is counted over all available games, later dates included.
 * Null when no later rounds exist.
 */
export function laterVerdictLine(p: Placement): string | null {
  const l = laterOf(p);
  if (!l.available) return null;
  const b = laterBenchmarkOf(p);
  if (b.rate === null) {
    return l.check === "unchecked"
      ? "No other-team rate was available, so the later rate has nothing to be compared with."
      : "The other-team rate was not included in this data.";
  }
  const against = `the highest other-team rate: ${benchmarkPhrase(b)}`;
  switch (l.check) {
    case "held":
      return `The lower 95% bound of the later rate is above ${against}.`;
    case "not-held":
      return `The lower 95% bound of the later rate is not above ${against}.`;
    default:
      return `Highest other-team rate: ${benchmarkPhrase(b)}. It could not be compared with the later rate.`;
  }
}

/** Why the later check can differ from the full-history numbers above it. Null when there is nothing to explain. */
export function earlierDefinitionLine(p: Placement): string | null {
  const s = earlierSampleOf(p);
  if (!s && !laterOf(p).available) return null;
  const sample = s ? ` (${num(s.hits)} of ${num(s.rounds)} rounds in ${plural(s.games, "game")})` : "";
  return `The later check defines the setup from earlier team games${sample} and counts it again in later games, so it can differ slightly from the full-history setup above. ` +
    "The other-team rate uses all available games, including later dates: it checks the setup against today's data, not what was known then.";
}

/** The sentence that leads the first question. Counts first. */
export function keptDoingLine(p: Placement): string {
  const side = p.side.toLowerCase();
  if (p.teamTrials <= 0) return `${plural(p.casts, "cast")} in ${plural(p.games, "game")}.`;
  return `Same spot, same aim in ${num(p.teamHits)} of ${num(p.teamTrials)} ${side} rounds (${pct(p.teamHits / p.teamTrials)}), across ${plural(p.games, "game")}.`;
}

/** The sentence for the second question: the comparison, and why those teams. */
export function everyoneLine(p: Placement): string {
  const c = primaryComparison(p);
  if (c.rate === null) return "No other-team comparison was available.";
  const count = c.hits !== null && c.rounds !== null ? `${num(c.hits)} of ${num(c.rounds)} rounds (${precisePct(c.rate)})` : c.rounds !== null ? `${precisePct(c.rate)} of ${num(c.rounds)} rounds` : precisePct(c.rate);
  return `${c.label}: ${count}.`;
}

export const WHY_THOSE_TEAMS = comparisonScope("eligible");

/** How much more often than the comparison, in everyday words. Null when either side is missing or there is no gap. */
export function standoutLine(p: Placement): string | null {
  const rate = rateOf(p);
  const c = primaryComparison(p);
  if (rate === null || c.rate === null) return null;
  if (c.rate > 0 && rate / c.rate >= 2) {
    const ratio = rate / c.rate;
    const x = ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10;
    return `About ${x} times as often as ${lowerFirst(c.label)}.`;
  }
  const gap = Math.round((rate - c.rate) * 100);
  return gap > 0 ? `${gap} percentage points more often than ${lowerFirst(c.label)}.` : null;
}

/** Notes shown under the comparison when a group is small. A low rate in a small group proves nothing. */
export function smallSampleNote(g: { rounds: number | null; small: boolean }): string | null {
  if (!g.small || g.rounds === null) return null;
  return `Small sample: ${plural(g.rounds, "round")}. A low rate here does not prove nobody else does this.`;
}

const ABILITY_PLAIN: Record<string, { plain: string; noun: string }> = {
  "toxic-screen": { plain: "puts up a long wall of gas that blocks vision.", noun: "wall" },
  "snake-bite": { plain: "throws an acid pool that damages anyone standing in it.", noun: "pool" },
  "dark-cover": { plain: "sends out a smoke that blocks vision.", noun: "smoke" },
  "recon-bolt": { plain: "fires a scouting arrow that reveals enemies it sees.", noun: "arrow" },
  alarmbot: { plain: "drops a bot that chases enemies and exposes them.", noun: "bot" },
  trapwire: { plain: "sets a tripwire that reveals and slows enemies who touch it.", noun: "tripwire" },
  haunt: { plain: "sends out an eye that reveals nearby enemies.", noun: "eye" },
};

export interface Explainer {
  /** What the ability does, one sentence. */
  plain: string;
  /** What the data does and does not show about it. */
  limit: string;
}

/** Plain-English explanation to keep beside the map: what the ability is, and what the picture can and cannot say. */
export function explainer(p: Placement): Explainer {
  const known = p.abilitySlug ? ABILITY_PLAIN[p.abilitySlug] : undefined;
  const plain = known ? `${p.agent}'s ${p.ability} ${known.plain}` : `${p.agent}'s ${p.ability}.`;
  const noun = known ? `finished ${known.noun}` : "effect";
  let limit: string;
  switch (p.landing) {
    case "damage-confirmed":
      limit = `The dot is where the player stood and the line is where they aimed. In some rounds, damage events confirm where it landed.`;
      break;
    case "estimated":
      limit = `The dot is where the player stood and the line is where they aimed. Where it landed is an estimate, not a recording.`;
      break;
    default:
      limit = `The dot is where the player stood and the line is where they aimed. The data does not show where the ${noun} ended up.`;
  }
  return { plain, limit };
}

/** Whether to treat the data as synthetic: an explicit flag wins, else a "synthetic" team name. */
export const isSynthetic = (teamName: string, flag?: boolean): boolean => flag ?? /\bsynthetic\b/i.test(teamName);

export interface NoteInput {
  teamName: string;
  map: string;
  side: "Attack" | "Defense";
  placement: Located;
  /** The chain of casts attached to this finding, when it carries one. Attack only. */
  chain?: Chain | null;
  /** Display name of the chain's site, e.g. "Site B". */
  siteLabel?: string;
  synthetic?: boolean;
  /** Rounds to cite for the setup. Defaults to the placement's own rounds. */
  refs?: RoundRef[];
}

const WALL_OR_ABILITY = (p: Placement): string => {
  const known = p.abilitySlug ? ABILITY_PLAIN[p.abilitySlug] : undefined;
  return known?.noun === "wall" ? `${p.ability} wall` : p.ability;
};

/** Cited rounds in a note. Short on purpose: a pointer to where to look, not the whole list. */
export const NOTE_MAX_REFS = 5;

/**
 * "Example rounds (5 of 14): Game 3 R13, R14; Game 2 R17." A varied pick, grouped by game. Game labels and round
 * numbers only: no series or game ids, no links. Null when there are no rounds to cite.
 */
export function refsLine(title: string, refs: RoundRef[] | undefined | null, limit: number = NOTE_MAX_REFS): string | null {
  const seen = new Set<string>();
  const list = (Array.isArray(refs) ? refs : []).filter((r) => {
    const key = `${r.gameId ?? r.game}|${r.round}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
  if (list.length === 0) return null;
  const picked = curateRounds(list, limit);
  const games = new Map<string, { label: string; rounds: number[] }>();
  for (const r of picked) {
    const key = r.gameId ?? r.game;
    const entry = games.get(key) ?? { label: r.gameLabel ?? r.game, rounds: [] };
    entry.rounds.push(r.round);
    games.set(key, entry);
  }
  const body = [...games.values()].map((g) => `${g.label} ${[...new Set(g.rounds)].sort((a, b) => a - b).map((n) => `R${n}`).join(", ")}`).join("; ");
  return `${title} (${picked.length} of ${list.length}): ${body}.`;
}

/** Who a comparison counts, in the words a note uses. */
const COMPARISON_WHO = (key: ComparisonKey, p: Placement): string =>
  key === "eligible" ? `Other teams playing ${p.agent} used it in` : key === "peer" ? "Comparable teams in the same competitions used it in" : "All other teams, whatever their agents, used it in";

/** What the chain's later games were compared with: the earlier, smoothed rate of the site without the chain. */
export function chainBenchmarkLine(chain: Chain, site: string): string | null {
  const b = chain.seq.benchmark;
  if (!b || b.rate === null) return null;
  const earlier = `${num(b.hits)} of ${plural(b.rounds, "earlier planted round")}`;
  return `Compared with: planted rounds without this chain went to ${site} in ${earlier}${b.smoothed ? `, smoothed to ${precisePct(b.rate)}` : ` (${precisePct(b.rate)})`}.`;
}

/** What the chain check is, and that it is not the 95% bound used for setups. */
export const CHAIN_CHECK_NOTE =
  "The chain check is a one-sided binomial test of the later planted rounds against the earlier rate without the chain. It is not the lower 95% bound used for setups.";

/** A review question for the chain's own rounds: the order and spots of the casts, then where the team plants. */
export function chainReviewQuestion(chain: Chain, site: string): string {
  return `Are ${chain.seq.label} thrown in that order from the same spots before the team plants on ${site}? Then watch one planted round without the chain: where does the team plant?`;
}

/** The limited-evidence line for a chain, when its later rounds come from few games. */
export function chainLimitedLine(chain: Chain): string | null {
  const l = chain.seq.later;
  return l && l.rounds > 0 && l.games < FEW_LATER_GAMES ? limitedLaterLine(l.games) : null;
}

/** Said under every chain so a pattern in past rounds is not read as a cause or a forecast. */
export const CHAIN_ASSOCIATION_NOTE = "This is a pattern in past rounds, not a cause or a forecast.";

/**
 * A short scouting note as plain text, built from the same evidence the finding shows. Aggregate counts and game and
 * round numbers only: no ids, coordinates or links. Full-history counts are labelled descriptive and kept apart from
 * the later check, which names the benchmark and its group. A missing value is said to be missing, never zero.
 */
export function scoutingNote(input: NoteInput): string {
  const { teamName, side, placement: p } = input;
  const map = cap(input.map);
  const sideWord = side.toLowerCase();
  const parts: string[] = [];
  if (isSynthetic(teamName, input.synthetic)) parts.push("Synthetic demo data, not real match results.");
  parts.push(`${teamName}, ${map}, ${sideWord}.`);

  const place = placeOf(p);
  parts.push(`Review ${p.agent}'s repeated ${WALL_OR_ABILITY(p)} setup from the same position and aim${place ? ` (near ${place})` : ""}.`);

  if (p.teamTrials > 0) {
    parts.push(`Over its full history it appeared in ${num(p.teamHits)} of ${num(p.teamTrials)} rounds across ${plural(p.games, "game")}.`);
  } else {
    parts.push(`It was cast ${plural(p.casts, "time")} across ${plural(p.games, "game")}.`);
  }

  const c = primaryComparison(p);
  if (c.rate === null) {
    parts.push("No comparison with other teams was available.");
  } else {
    const count = c.hits !== null && c.rounds !== null ? `${num(c.hits)} of ${num(c.rounds)} rounds` : c.rounds !== null ? `${precisePct(c.rate)} of ${num(c.rounds)} rounds` : precisePct(c.rate);
    const broad = c.key === "league" ? " That group is every other team on this map and side, not only teams with this agent." : "";
    const small = c.small ? ` That group is small (${plural(c.rounds ?? 0, "round")}), so a low rate does not prove nobody else does this.` : "";
    parts.push(`${COMPARISON_WHO(c.key, p)} ${count}. This full-history comparison is descriptive.${broad}${small}`);
  }

  const l = laterOf(p);
  if (!l.available) {
    parts.push("Later games could not be checked for this setup.");
  } else {
    const range = laterRangeOf(p);
    const b = laterBenchmarkOf(p);
    const head = `Later check: the setup is defined from earlier team games and counted again in ${teamName}'s last ${l.games === 1 ? "game" : `${num(l.games)} games`}, where it appeared in ${num(l.hits)} of ${num(l.rounds)} rounds${range ? ` (95% range ${precisePct(range[0])} to ${precisePct(range[1])})` : ""}.`;
    let verdict: string;
    if (b.rate !== null && l.check !== "unchecked") {
      const against = `the highest other-team rate: ${benchmarkPhrase(b)}`;
      verdict = l.check === "held"
        ? ` The lower 95% bound is above ${against}, so it cleared the comparison again.`
        : ` The lower 95% bound is not above ${against}, so it did not clear the comparison again.`;
    } else if (l.check === "held") {
      verdict = " It cleared the comparison again.";
    } else if (l.check === "not-held") {
      verdict = " It did not clear the comparison again.";
    } else {
      verdict = b.rate !== null ? ` Highest other-team rate: ${benchmarkPhrase(b)}. We could not verify it against other teams.` : " We could not verify it against other teams.";
    }
    const scope = b.rate !== null ? " Other-team rates use all available games, including later dates." : "";
    parts.push(`${head}${verdict}${scope}${l.few ? ` ${limitedLaterLine(l.games)}` : ""}`);
  }

  switch (p.landing) {
    case "aim only":
      parts.push("The data shows aim only.");
      break;
    case "estimated":
      parts.push("Where it landed is an estimate.");
      break;
    default:
      parts.push("Damage events confirm the landing in some rounds only.");
  }
  if (p.lowRate) parts.push("Positions were recorded once per second, so the spot and aim are less exact.");

  const setupRefs = refsLine("Example rounds", input.refs ?? p.roundRefs);
  if (setupRefs) parts.push(setupRefs);

  if (side === "Attack") {
    const chain = input.chain ?? chainOf(p);
    if (chain && input.siteLabel) {
      const { seq } = chain;
      const site = input.siteLabel;
      let text = `After ${seq.label}, the spike was planted on ${site} in ${num(seq.hits)} of ${plural(seq.rounds, "planted round")} across all games.`;
      const later = seq.later;
      if (later && later.rounds > 0) {
        const bench = seq.benchmark && seq.benchmark.rate !== null
          ? `, against ${precisePct(seq.benchmark.rate)} for planted rounds without the chain on earlier games (smoothed from ${num(seq.benchmark.hits)} of ${num(seq.benchmark.rounds)})`
          : "";
        text += ` In later games, ${num(later.hits)} of ${plural(later.rounds, "planted round")} with the chain went to ${site}${bench}.`;
      }
      text += chain.check === "held" ? " That passed the chain check on later games, a one-sided binomial test that is separate from the setup's 95% bound." : chain.check === "not-held" ? " That did not pass the chain check on later games, a one-sided binomial test that is separate from the setup's 95% bound." : " Later games had too few planted rounds to run the chain check.";
      const few = chainLimitedLine(chain);
      parts.push(`${text}${few ? ` ${few}` : ""} ${CHAIN_ASSOCIATION_NOTE}`);
      parts.push(`Chain question: ${chainReviewQuestion(chain, site)}`);
      const chainRefs = refsLine("Chain rounds", seq.roundRefs, 4);
      if (chainRefs) parts.push(chainRefs);
    } else {
      parts.push("No link to a particular attack destination was established.");
    }
  }
  return parts.join(" ");
}

/** The once-per-list explanation for attacks that have no chain of casts behind them. */
export const NO_DESTINATION_NOTE =
  "No link to a particular plant site was established for these setups. A plant site is where the attacking team placed the objective, the spike. Where a setup does have a chain of casts followed by a site, it is described on its own card.";

/** Outcome of an explicit copy click. */
export type CopyResult = "copied" | "failed";

/** How long to wait for the clipboard before offering selectable text. A permission prompt can leave the promise pending. */
export const COPY_TIMEOUT_MS = 3000;

/** Copy text to the clipboard. Resolves "failed" when the clipboard is missing, refuses or does not answer in time, so the caller can offer selectable text. */
export async function copyText(
  text: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined = typeof navigator === "undefined" ? undefined : navigator.clipboard,
  timeoutMs: number = COPY_TIMEOUT_MS,
): Promise<CopyResult> {
  if (!clipboard || typeof clipboard.writeText !== "function") return "failed";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("clipboard timeout")), timeoutMs);
    });
    await Promise.race([clipboard.writeText(text), timeout]);
    return "copied";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
