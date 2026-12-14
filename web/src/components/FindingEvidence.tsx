import { baselineOf, chainLaterSentence, chainSentence, repetitionSentence, type Chain } from "../brief";
import { comparisonGroups, groupCount, smallSampleNote } from "../briefNote";
import { pct, reliability } from "../format";
import type { Placement } from "../data";
import { ComparisonBar } from "./ComparisonBar";
import { BADGE_TIPS, LimitBadge } from "./InfoTip";

/**
 * A chain of casts and the site where the spike was planted next, as seen in past planted rounds. It describes what
 * happened; it does not say what will happen. The team's overall plant share is the comparison.
 */
export function ChainSummary({ chain, site }: { chain: Chain; site: string }) {
  return (
    <div className="chain-summary">
      <h4>Where did the attack end?</h4>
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
  const earlier = p.earlierSample;
  const groups = comparisonGroups(p);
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
          <dt>Games with setup</dt>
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
      <p className="quiet">The list uses all games to rank setups. Later results are a check on past play, not a forecast.</p>
      <ul className="evidence-facts">
        {groups.map((g) => {
          const warn = smallSampleNote(g);
          return (
            <li key={g.key}>
              {g.label}: {groupCount(g)}.{warn && <span className="evidence-warn"> {warn}</span>}
            </li>
          );
        })}
      </ul>
      {earlier && (
        <p className="evidence-held">
          We fixed the spot and aim using the first {earlier.games} games ({earlier.hits} of {earlier.rounds} rounds).
          The later check uses that earlier definition, which can differ slightly from the full-history map.
          {p.earlierBenchmark != null && ` Its highest comparison rate was ${pct(p.earlierBenchmark)}.`}
        </p>
      )}
      <p className="evidence-held">{repetitionSentence(p)}</p>
      {!!p.unobservedRounds && <p className="evidence-warn">Excluded {p.unobservedRounds} rounds from games without ability data.</p>}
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
