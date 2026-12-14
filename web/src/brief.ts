import type { Placement, RoundRef, SequenceEvidence } from "./data";
import { pct } from "./format";

/**
 * Pure logic behind the coach brief and the Mirror audit. No React, no network.
 *
 * Every verdict here comes from the backend: `distinctive`, `repeated` (does the setup show up again on later
 * games) and `sequence.validated` (does the chain's site hold on later games). True and false are taken as sent,
 * and null or a missing field means "not checked", never "held". The UI adds no thresholds of its own.
 */

/** A placement with its map point projected and the nearest official callout, when known. */
export type Located = Placement & { callout?: string | null };

/** Plain place name for headlines: official callout first, then the demo's own name. */
export const placeOf = (p: Located): string | null => p.callout ?? p.place ?? null;

export const MAX_FINDINGS = 3;
export const MAX_REVIEW_ROUNDS = 3;

/** The backend's answer on later games: true, false, or null when it could not be checked. */
export type Check = "held" | "not-held" | "unchecked";

export const checkOf = (verdict: boolean | null | undefined): Check =>
  verdict === true ? "held" : verdict === false ? "not-held" : "unchecked";

export type Baseline = { rate: number | null; label: string; rounds: number | null };

/**
 * The strictest comparison rate we have, the same rule the backend uses to mark a setup distinctive. Up to three
 * baselines from other teams: all rounds, rounds where the other team had the same agent, and the same within the
 * team's own competitions. A null rate means that baseline could not be built; it is never treated as zero.
 */
export function baselineOf(p: Placement): Baseline {
  const options: Baseline[] = [
    { rate: p.leagueRate, label: "All other teams, any agent", rounds: p.baselineRounds?.league ?? null },
    { rate: p.eligibleRate ?? null, label: "Other teams with this agent", rounds: p.baselineRounds?.eligible ?? null },
    { rate: p.peerRate ?? null, label: "Comparable teams, same competitions", rounds: p.baselineRounds?.peer ?? null },
  ];
  let best: Baseline = { rate: null, label: "All other teams, any agent", rounds: null };
  for (const o of options) {
    if (o.rate !== null && (best.rate === null || o.rate >= best.rate)) best = o;
  }
  return best;
}

export const rateOf = (p: Placement): number | null => (p.teamTrials > 0 ? p.teamHits / p.teamTrials : null);

/** "of 340 rounds" when the denominator is known, else nothing. */
const ofRounds = (n: number | null): string => (n === null ? "" : ` of ${n} rounds`);

export interface Repetition {
  check: Check;
  rate: number | null;
  baseline: Baseline;
  /** Counts on the later games, for display only. */
  heldOutRate: number | null;
}

/** Does the setup show up again on games that were not used to find it? The verdict is the backend's `repeated`. */
export function assessRepetition(p: Placement): Repetition {
  const h = p.heldOut ?? null;
  return {
    check: checkOf(p.repeated),
    rate: rateOf(p),
    baseline: baselineOf(p),
    heldOutRate: h && h.rounds > 0 ? h.hits / h.rounds : null,
  };
}

/**
 * A chain of casts and the site where the spike was then planted, as observed in past planted rounds. `key` is
 * shared by every setup in the chain, so one chain is counted once however many setups it touches.
 */
export interface Chain {
  seq: SequenceEvidence;
  check: Check;
  key: string;
  /** Share of the chain's planted rounds that were on its site. */
  rate: number;
}

const chainKey = (s: SequenceEvidence): string => `${s.label}|${s.site}|${[...s.members].sort((a, b) => a - b).join(",")}`;

export function chainOf(p: Placement): Chain | null {
  const seq = p.sequence ?? null;
  if (!seq || seq.rounds <= 0) return null;
  return { seq, check: checkOf(seq.validated), key: chainKey(seq), rate: seq.hits / seq.rounds };
}

export interface Finding {
  placement: Placement;
  /** "chain" when this finding carries the cast chain, else a plain habit. */
  kind: "chain" | "habit";
  rate: number;
  baseline: number;
  gapPp: number;
  repetition: Repetition;
  /** The chain, shown on one finding only. */
  chain: Chain | null;
  /** Placement id of the finding that carries this setup's chain, when it is not this one. */
  chainElsewhere: number | null;
  score: number;
}

const CHAIN_BONUS: Record<Check, number> = { held: 0.2, unchecked: 0, "not-held": -0.1 };
const REPEAT_BONUS: Record<Check, number> = { held: 0.1, unchecked: 0, "not-held": -0.1 };

/**
 * Up to three findings worth a coach's time. A habit qualifies when the backend marks it distinctive (its interval
 * clears the strictest baseline). Ordering is a presentation choice: bigger gap first, then chains and repeats that
 * cleared the comparison again on later games. Fewer than three is fine: the brief never pads. A chain is attached to the best-ranked setup
 * that belongs to it and is not repeated on the others.
 */
export function rankFindings(items: Placement[], limit = MAX_FINDINGS): Finding[] {
  const draft: Finding[] = [];
  for (const p of items) {
    const rate = rateOf(p);
    const base = baselineOf(p).rate;
    if (rate === null || base === null || !p.distinctive) continue;
    const repetition = assessRepetition(p);
    const chain = chainOf(p);
    const lower = p.interval ? p.interval[0] : rate;
    const steadiness = p.games >= 3 ? 0 : -0.05;
    draft.push({
      placement: p, kind: chain ? "chain" : "habit", rate, baseline: base, gapPp: Math.round((rate - base) * 100),
      repetition, chain, chainElsewhere: null,
      score: lower - base + REPEAT_BONUS[repetition.check] + (chain ? CHAIN_BONUS[chain.check] : 0) + steadiness,
    });
  }
  const byScore = (a: Finding, b: Finding) => b.score - a.score || b.placement.games - a.placement.games;
  draft.sort(byScore);

  const seenAbility = new Set<string>();
  const unique: Finding[] = [];
  for (const f of draft) {
    const key = `${f.placement.agentSlug ?? f.placement.agent}|${f.placement.abilitySlug ?? f.placement.ability}`;
    if (seenAbility.has(key)) continue;
    seenAbility.add(key);
    unique.push(f);
  }

  const owner = new Map<string, Finding>();
  for (const f of unique) {
    if (!f.chain) continue;
    const first = owner.get(f.chain.key);
    if (!first) {
      owner.set(f.chain.key, f);
      continue;
    }
    f.score -= CHAIN_BONUS[f.chain.check];
    f.chainElsewhere = first.placement.id;
    f.chain = null;
    f.kind = "habit";
  }
  unique.sort(byScore);
  return unique.slice(0, limit);
}

const gameKey = (r: RoundRef): string => r.gameId ?? r.game;

/** Compare ids as numbers when both are numeric (GRID ids grow with time), else as text. Newest first. */
function newestFirst(a: string, b: string): number {
  const na = Number(a), nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return nb - na;
  return b.localeCompare(a, undefined, { numeric: true });
}

/**
 * Pick a short, varied watch list: one round from each game (newest game first), then extra rounds from the games
 * that have them, so three clips never come from one blowout.
 */
export function curateRounds(refs: RoundRef[], limit = MAX_REVIEW_ROUNDS): RoundRef[] {
  const byGame = new Map<string, RoundRef[]>();
  for (const r of refs) {
    const list = byGame.get(gameKey(r)) ?? [];
    list.push(r);
    byGame.set(gameKey(r), list);
  }
  const games = [...byGame.entries()].sort((a, b) => newestFirst(a[0], b[0]));
  for (const [, list] of games) list.sort((a, b) => a.round - b.round);
  // Within a game take the middle round first, then the first, then the last, then the rest.
  const order = (n: number): number[] => {
    const mid = Math.floor((n - 1) / 2);
    return [mid, ...[...Array(n).keys()].filter((i) => i !== mid)];
  };
  const out: RoundRef[] = [];
  for (let depth = 0; out.length < limit; depth++) {
    let added = false;
    for (const [, list] of games) {
      const pick = list[order(list.length)[depth]];
      if (pick && out.length < limit) {
        out.push(pick);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

/** Number of distinct games behind a list of round refs. */
export const gamesIn = (refs: RoundRef[]): number => new Set(refs.map(gameKey)).size;

export function siteName(site: number, label?: string): string {
  return label && !/^S\d+$/.test(label) ? `Site ${label}` : `Site ${site}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Used in 12 of 30 attack rounds (40%). Comparable teams: 20% of 340 rounds." */
export function habitSentence(p: Placement): string {
  const rate = rateOf(p);
  const side = p.side.toLowerCase();
  if (rate === null) return `${plural(p.casts, "cast")} in ${plural(p.games, "game")}.`;
  const b = baselineOf(p);
  const used = `Used in ${p.teamHits} of ${p.teamTrials} ${side} rounds (${pct(rate)}).`;
  return b.rate === null ? `${used} No other-team comparison was available.` : `${used} ${b.label}: ${pct(b.rate)}${ofRounds(b.rounds)}.`;
}

/** What the later games showed for the setup itself. */
export function repetitionSentence(p: Placement): string {
  const h = p.heldOut ?? null;
  const counts = h && h.rounds > 0 ? ` It appeared in ${h.hits} of ${h.rounds} rounds (${pct(h.hits / h.rounds)}) over ${plural(h.games, "later game")}.` : "";
  switch (checkOf(p.repeated)) {
    case "held":
      return `Cleared the comparison again on later games.${counts}`;
    case "not-held":
      return `Did not clear the comparison again on later games.${counts}`;
    default:
      return h && h.rounds > 0 ? `We could not verify this against other teams.${counts}` : "Later games could not be checked for this setup.";
  }
}

/** "After Toxic Screen then Recon Bolt, the spike was planted on Site B in 10 of 12 planted rounds (83%). ..." */
export function chainSentence(chain: Chain, site: string): string {
  const { seq } = chain;
  const lead = `After ${seq.label}, the spike was planted on ${site} in ${seq.hits} of ${plural(seq.rounds, "planted round")} with this chain (${pct(chain.rate)}).`;
  const team = seq.teamRate === null ? "" : ` Across all of its planted rounds this team plants on ${site} ${pct(seq.teamRate)} of the time.`;
  return lead + team;
}

/** What the later games showed for the chain: the backend's chain check (a binomial test) plus the support behind it. */
export function chainLaterSentence(chain: Chain, site: string): string {
  const l = chain.seq.later;
  const counts = l && l.rounds > 0 ? ` ${l.hits} of ${plural(l.rounds, "planted round")} with the chain over ${plural(l.games, "later game")} went to ${site}.` : "";
  switch (chain.check) {
    case "held":
      return `Passed the chain check on later games.${counts}`;
    case "not-held":
      return `Did not pass the chain check on later games.${counts}`;
    default:
      return l && l.rounds > 0 ? `Too few later rounds to check.${counts}` : "Could not check: no later planted round had this chain.";
  }
}

export interface AuditRow {
  placement: Placement;
  repetition: Repetition;
  /** The chain, shown on one row only. */
  chain: Chain | null;
  chainElsewhere: number | null;
  /** Rounds to review: the chain's rounds when this row carries one that did not fail, else the setup rounds. */
  refs: RoundRef[];
  weight: number;
}

const CHECK_WEIGHT: Record<Check, number> = { held: 3, unchecked: 1, "not-held": 0 };

export function auditRows(items: Placement[]): AuditRow[] {
  const rows: AuditRow[] = items
    .filter((p) => p.distinctive)
    .map((placement) => {
      const repetition = assessRepetition(placement);
      const chain = chainOf(placement);
      return { placement, repetition, chain, chainElsewhere: null, refs: placement.roundRefs, weight: 0 };
    });
  const rank = (r: AuditRow) => (r.chain ? CHECK_WEIGHT[r.chain.check] * 10 : 0) + CHECK_WEIGHT[r.repetition.check];
  rows.forEach((r) => (r.weight = rank(r)));
  const byWeight = (a: AuditRow, b: AuditRow) => b.weight - a.weight || (b.repetition.rate ?? 0) - (a.repetition.rate ?? 0);
  rows.sort(byWeight);

  const owner = new Map<string, AuditRow>();
  for (const r of rows) {
    if (!r.chain) continue;
    const first = owner.get(r.chain.key);
    if (!first) {
      owner.set(r.chain.key, r);
      continue;
    }
    r.chainElsewhere = first.placement.id;
    r.chain = null;
    r.weight = rank(r);
  }
  rows.sort(byWeight);
  for (const r of rows) {
    if (r.chain && r.chain.check !== "not-held" && r.chain.seq.roundRefs.length > 0) r.refs = r.chain.seq.roundRefs;
  }
  return rows;
}

export interface AuditSummary {
  setups: number;
  repeatHeld: number;
  repeatNotHeld: number;
  repeatUnchecked: number;
  /** Distinct chains, each counted once. */
  chains: number;
  chainsHeld: number;
  chainsNotHeld: number;
  chainsUnchecked: number;
  hidden: number;
  /** Plain headline separating the two questions. */
  headline: string;
}

export function summariseAudit(items: Placement[], rows: AuditRow[], side: "Attack" | "Defense" = "Attack"): AuditSummary {
  const count = (c: Check) => rows.filter((r) => r.repetition.check === c).length;
  const repeatHeld = count("held"), repeatNotHeld = count("not-held"), repeatUnchecked = count("unchecked");
  const owned = rows.flatMap((r) => (r.chain ? [r.chain] : []));
  const chainCount = (c: Check) => owned.filter((x) => x.check === c).length;
  const chainsHeld = chainCount("held"), chainsNotHeld = chainCount("not-held"), chainsUnchecked = chainCount("unchecked");
  const chains = owned.length;
  const n = (k: number, one: string, many: string) => (k === 1 ? one : many);
  let headline: string;
  if (chainsHeld > 0) {
    headline = `In past rounds, ${plural(chainsHeld, "chain of casts was", "chains of casts were")} followed by a plant on the same site more often than usual for this team, and that passed the chain check on later games.`;
  } else if (chainsUnchecked > 0) {
    headline = `In past rounds, ${plural(chainsUnchecked, "chain of casts was", "chains of casts were")} followed by a plant on the same site more often than usual, but later games had too few rounds to check ${n(chainsUnchecked, "it", "them")}.`;
  } else if (chainsNotHeld > 0) {
    headline = `${plural(chainsNotHeld, "chain of casts", "chains of casts")} looked linked to a site in earlier games, but ${n(chainsNotHeld, "it", "none")} did not pass the chain check on later games.`;
  } else if (repeatHeld > 0 && side === "Defense") {
    headline = `${plural(repeatHeld, "setup")} repeat${repeatHeld === 1 ? "s" : ""} and cleared the comparison again on later games. Chains that lead to a site are only checked for attacks.`;
  } else if (repeatHeld > 0) {
    headline = `${plural(repeatHeld, "setup")} repeat${repeatHeld === 1 ? "s" : ""} and cleared the comparison again on later games, but no chain of casts was followed by one site often enough to count.`;
  } else if (repeatUnchecked > 0) {
    headline = `No setup is confirmed as clearing the comparison again. ${plural(repeatUnchecked, "setup")} could not be checked on later games.`;
  } else {
    headline = "Nothing here is confirmed as clearing the comparison again.";
  }
  return {
    setups: rows.length, repeatHeld, repeatNotHeld, repeatUnchecked, chains, chainsHeld, chainsNotHeld, chainsUnchecked,
    hidden: items.length - rows.length, headline,
  };
}
