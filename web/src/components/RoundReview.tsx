import { useId, useState } from "react";
import { replaysAvailable } from "../api";
import { curateRounds, type Chain } from "../brief";
import type { Placement, RoundRef } from "../data";

/** One labelled list of rounds. Each list is built from one set of backend refs and never mixed with another. */
export interface RoundSet {
  id: "setup" | "chain";
  heading: string;
  refs: RoundRef[];
  /** A plain sentence about what the list is, shown under the heading. */
  intro?: string;
}

export const SETUP_HEADING = "Rounds with this setup";
export const CHAIN_HEADING = "Planted rounds with this chain";

/**
 * The separate round lists behind a finding. The setup list is always the placement's own refs. The chain list is
 * the chain's own refs, and it is kept even when the chain did not pass the chain check on later games, so a
 * failed later check never hides or swaps the evidence. A list with no refs is left out rather than invented.
 */
export function roundSets(p: Placement, chain: Chain | null): RoundSet[] {
  const sets: RoundSet[] = [];
  if (p.roundRefs.length > 0) {
    sets.push({ id: "setup", heading: SETUP_HEADING, refs: p.roundRefs, intro: "Rounds where this team cast this setup from this spot and aim." });
  }
  if (chain && chain.seq.roundRefs.length > 0) {
    sets.push({
      id: "chain",
      heading: CHAIN_HEADING,
      refs: chain.seq.roundRefs,
      intro:
        chain.check === "not-held"
          ? "The chain did not pass the chain check in later games. Review the cast order and plant site in these rounds."
          : "Planted rounds where the casts in this chain came before the plant.",
    });
  }
  return sets;
}

/** One practical thing to look for in the round. It asks about the setup itself and says nothing about how the round ended. */
export function reviewQuestion(p: Placement): string {
  return `Is ${p.agent}'s ${p.ability} thrown from the same spot and aimed the same way as the pin on the map?`;
}

/** The rounds a list shows: the short varied pick, or every ref of that list once "See every round" is chosen. */
export const roundsShown = (refs: RoundRef[], all: boolean): RoundRef[] => (all ? refs : curateRounds(refs));

const roundTitle = (r: RoundRef) => `${r.gameLabel ?? r.game}, round ${r.round}`;
const castLine = (r: RoundRef) => (r.clockMs !== undefined && r.clockMs < 0 ? "Set up before the round starts" : `Cast at ${r.clock}`);
const refKey = (r: RoundRef, i: number) => `${r.gameId ?? r.game}-${r.round}-${i}`;

function RoundButton({ r, placement, onOpenRound }: { r: RoundRef; placement: Placement; onOpenRound: (p: Placement, ref: RoundRef) => void }) {
  const replays = replaysAvailable();
  return (
    <button type="button" className="round-pick" onClick={() => onOpenRound(placement, r)}>
      <span className="round-pick-main">{roundTitle(r)}</span>
      <span className="round-pick-sub">{castLine(r)}</span>
      <span className="round-pick-go" aria-hidden="true">
        {replays ? "Watch replay" : "Open match stats"}
      </span>
    </button>
  );
}

/**
 * A short, varied watch list of rounds. Each row opens the 2D replay at the cast, or the game's match stats in the
 * judges' build, where replays are not part of the snapshot. Without replays no replay wording or control is shown.
 * "See every round" lists every ref of this one list in place; `onSeeAll` is an optional second route to the
 * All placements view, which shows the setup's rounds only.
 */
export function RoundReview({
  refs,
  placement,
  onOpenRound,
  onSeeAll,
  heading = SETUP_HEADING,
  intro,
}: {
  refs: RoundRef[];
  placement: Placement;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll?: () => void;
  heading?: string;
  intro?: string;
}) {
  const [all, setAll] = useState(false);
  const list = useId();
  const picks = curateRounds(refs);
  const shown = roundsShown(refs, all);
  const more = refs.length > picks.length;
  return (
    <div className="round-review">
      <h4>{heading}</h4>
      {intro && <p className="quiet">{intro}</p>}
      {shown.length === 0 ? (
        <p className="quiet">No rounds are linked to this one.</p>
      ) : (
        <ul id={list}>
          {shown.map((r, i) => (
            <li key={refKey(r, i)}>
              <RoundButton r={r} placement={placement} onOpenRound={onOpenRound} />
            </li>
          ))}
        </ul>
      )}
      {more && (
        <p className="quiet">
          {all ? `All ${refs.length} rounds.` : `${picks.length} of ${refs.length} rounds.`}{" "}
          <button type="button" className="btn-link inline" aria-expanded={all} aria-controls={list} onClick={() => setAll((v) => !v)}>
            {all ? "Show fewer rounds" : "See every round"}
          </button>
          {onSeeAll && (
            <>
              {" "}
              <button type="button" className="btn-link inline" onClick={onSeeAll}>
                Open in All placements
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/** Separate labelled lists, one per evidence set, so the chain's rounds are never shown as the setup's or the reverse. */
export function RoundLists({
  sets,
  placement,
  onOpenRound,
  onSeeAll,
}: {
  sets: RoundSet[];
  placement: Placement;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll?: () => void;
}) {
  if (sets.length === 0) return <p className="quiet">No rounds are linked to this one.</p>;
  return (
    <div className="round-lists">
      {sets.map((s) => (
        <RoundReview
          key={s.id}
          refs={s.refs}
          placement={placement}
          heading={s.heading}
          intro={s.intro}
          onOpenRound={s.id === "chain" ? (p, ref) => onOpenRound(p, { ...ref, chainEnd: true }) : onOpenRound}
          onSeeAll={s.id === "setup" ? onSeeAll : undefined}
        />
      ))}
    </div>
  );
}

/**
 * One supporting round, shown without opening anything, and one question to ask while watching it. The round is the
 * first of the setup's own curated rounds, so it always comes from the setup list. Nothing here says how the round
 * ended.
 */
export function StartHere({
  refs,
  placement,
  onOpenRound,
}: {
  refs: RoundRef[];
  placement: Placement;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
}) {
  const [first] = curateRounds(refs, 1);
  if (!first) return null;
  return (
    <div className="start-here">
      <h4>Start with one round</h4>
      <RoundButton r={first} placement={placement} onOpenRound={onOpenRound} />
      <p className="review-question">
        <strong>Question to ask:</strong> {reviewQuestion(placement)}
      </p>
    </div>
  );
}
