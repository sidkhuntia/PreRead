import { baselineOf, chainLaterSentence, chainSentence, repetitionSentence, type Chain } from "../brief";
import { pct, reliability } from "../format";
import type { Placement } from "../data";
import { ComparisonBar } from "./ComparisonBar";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";

/** One baseline line: the rate and the rounds behind it, or a plain note when it could not be built. */
function baselineLine(label: string, rate: number | null | undefined, rounds: number | null | undefined): string {
  if (typeof rate !== "number") return `${label}: no comparison available.`;
  return `${label}: ${pct(rate)}${typeof rounds === "number" ? ` of ${rounds} rounds` : ""}.`;
}

/**
 * A chain of casts and the site where the spike was planted next, as seen in past planted rounds. It describes what
 * happened; it does not say what will happen. The team's overall plant share is the comparison.
 */
export function ChainSummary({ chain, site }: { chain: Chain; site: string }) {
  return (
    <div className="chain-summary">
      <h4>Chain of casts</h4>
      <p className="chain-label">{chain.seq.label}</p>
      <p>{chainSentence(chain, site)}</p>
      <p className={`chain-later chain-${chain.check}`}>{chainLaterSentence(chain, site)}</p>
    </div>
  );
}

/** The numbers behind a finding, kept behind a disclosure so the first read stays short. */
export function FindingEvidence({ p, showLeague = true }: { p: Placement; showLeague?: boolean }) {
  const rate = p.teamTrials ? p.teamHits / p.teamTrials : null;
  const rel = reliability(p.games);
  const base = baselineOf(p);
  const h = p.heldOut;
  return (
    <div className="evidence-body">
      <dl className="evidence-counts">
        <div>
          <dt>Casts</dt>
          <dd>{p.casts}</dd>
        </div>
        <div>
          <dt>Rounds</dt>
          <dd>{p.rounds}</dd>
        </div>
        <div>
          <dt>Games</dt>
          <dd>{p.games}</dd>
        </div>
      </dl>
      {showLeague && rate !== null && base.rate !== null && (
        <ComparisonBar
          primaryLabel="This team"
          primaryRate={rate}
          primaryDetail={`${p.teamHits} of ${p.teamTrials} rounds`}
          primaryInterval={p.interval}
          baselineLabel={base.label}
          baselineRate={base.rate}
          baselineDetail={base.rounds === null ? undefined : `${base.rounds} rounds`}
        />
      )}
      <ul className="evidence-facts">
        <li>{baselineLine("All other teams", p.leagueRate, p.baselineRounds?.league)}</li>
        <li>{baselineLine("Other teams that had this agent", p.eligibleRate, p.baselineRounds?.eligible)}</li>
        <li>{baselineLine("Comparable teams in the same competitions", p.peerRate, p.baselineRounds?.peer)}</li>
      </ul>
      <p className="evidence-held">
        {h && h.rounds > 0 ? `Later games kept aside: ${h.hits} of ${h.rounds} rounds over ${h.games} ${h.games === 1 ? "game" : "games"}. ` : ""}
        {repetitionSentence(p)}
      </p>
      <div className="badge-row">
        <LimitBadge
          label={rel === "reliable" ? `Reliable (${p.games} games)` : `Early signal (${p.games} games)`}
          tip={rel === "reliable" ? BADGE_TIPS.reliable : BADGE_TIPS.earlySignal}
          tone={rel === "reliable" ? "ok" : "warn"}
        />
        {p.buyPhase && <LimitBadge label="Placed before the round" tip={BADGE_TIPS.buyPhase} tone="info" />}
        <LimitBadge label="Cast position only" tip={BADGE_TIPS.castOnly} />
        {p.lowRate && <LimitBadge label="1 Hz positions (VCT 2025)" tip={BADGE_TIPS.lowRate} tone="warn" />}
      </div>
    </div>
  );
}
