import { baselineOf, chainOf, checkOf, placeOf, rateOf, type Chain, type Check, type Located } from "./brief";
import type { Placement } from "./data";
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
  key: "league" | "eligible" | "peer";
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
    group("league", "All other teams", p.leagueRate, b?.league),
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

export const WHY_THOSE_TEAMS = "We compare teams that could make the same play on this map and side.";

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
}

const WALL_OR_ABILITY = (p: Placement): string => {
  const known = p.abilitySlug ? ABILITY_PLAIN[p.abilitySlug] : undefined;
  return known?.noun === "wall" ? `${p.ability} wall` : p.ability;
};

/**
 * A short scouting note as plain text, built from the same evidence the finding shows. Aggregate counts only: no
 * identifiers, coordinates, round lists or links. A missing value is said to be missing, never written as zero.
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
    parts.push(`It appeared in ${num(p.teamHits)} of ${num(p.teamTrials)} rounds across ${plural(p.games, "game")}.`);
  } else {
    parts.push(`It was cast ${plural(p.casts, "time")} across ${plural(p.games, "game")}.`);
  }

  const c = primaryComparison(p);
  if (c.rate === null) {
    parts.push("No comparison with other teams was available.");
  } else {
    const who = c.key === "eligible" ? `Other teams playing ${p.agent}` : c.label;
    const count = c.hits !== null && c.rounds !== null ? `${num(c.hits)} of ${num(c.rounds)} rounds` : c.rounds !== null ? `${precisePct(c.rate)} of ${num(c.rounds)} rounds` : precisePct(c.rate);
    parts.push(`${who} used it in ${count}.${c.small ? ` That group is small (${plural(c.rounds ?? 0, "round")}), so a low rate does not prove nobody else does this.` : ""}`);
  }

  const l = laterOf(p);
  if (!l.available) {
    parts.push("Later games could not be checked for this setup.");
  } else {
    const verdict = l.check === "held" ? " It cleared the comparison again." : l.check === "not-held" ? " It did not clear the comparison again." : " We could not verify it against other teams.";
    parts.push(`It appeared in ${num(l.hits)} of ${num(l.rounds)} rounds in ${teamName}'s last ${l.games === 1 ? "game" : `${num(l.games)} games`}.${verdict}${l.few ? ` Only ${plural(l.games, "later game")}, so treat this as limited evidence.` : ""}`);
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

  if (side === "Attack") {
    const chain = input.chain ?? chainOf(p);
    if (chain && input.siteLabel) {
      const { seq } = chain;
      const base = `After ${seq.label}, the spike was planted on ${input.siteLabel} in ${num(seq.hits)} of ${plural(seq.rounds, "planted round")}.`;
      const tail = chain.check === "held" ? " That cleared the comparison again on later games." : chain.check === "not-held" ? " That did not clear the comparison again on later games." : " Later games had too few planted rounds to check it.";
      parts.push(base + tail);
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
