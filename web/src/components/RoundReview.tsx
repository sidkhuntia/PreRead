import { replaysAvailable } from "../api";
import { curateRounds } from "../brief";
import type { Placement, RoundRef } from "../data";

/**
 * A short, varied watch list of rounds. Each row opens the 2D replay at the cast, or the game's match stats in the
 * judges' build, where replays are not part of the snapshot. Without replays no replay wording or control is shown.
 */
export function RoundReview({
  refs,
  placement,
  onOpenRound,
  onSeeAll,
  heading = "Rounds to watch",
}: {
  refs: RoundRef[];
  placement: Placement;
  onOpenRound: (p: Placement, ref: RoundRef) => void;
  onSeeAll?: () => void;
  heading?: string;
}) {
  const picks = curateRounds(refs);
  const replays = replaysAvailable();
  return (
    <div className="round-review">
      <h4>{replays ? heading : heading.replace("Rounds to watch", "Rounds to review")}</h4>
      {picks.length === 0 ? (
        <p className="quiet">No rounds are linked to this one.</p>
      ) : (
        <ul>
          {picks.map((r) => (
            <li key={`${r.gameId ?? r.game}-${r.round}`}>
              <button type="button" className="round-pick" onClick={() => onOpenRound(placement, r)}>
                <span className="round-pick-main">
                  {r.gameLabel ?? r.game}, round {r.round}
                </span>
                <span className="round-pick-sub">{r.clockMs !== undefined && r.clockMs < 0 ? "Set up before the round starts" : `Cast at ${r.clock}`}</span>
                <span className="round-pick-go" aria-hidden="true">
                  {replays ? "Watch replay" : "Open match stats"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {refs.length > picks.length && (
        <p className="quiet">
          {picks.length} of {refs.length} rounds.{" "}
          {onSeeAll && (
            <button type="button" className="btn-link inline" onClick={onSeeAll}>
              See every round
            </button>
          )}
        </p>
      )}
    </div>
  );
}
