import { useEffect, useRef } from "react";

/** One way back to something that exists, named so the person knows exactly what will open. */
export interface ReplayRoute {
  label: string;
  onChoose: () => void;
}

/**
 * Shown instead of a replay when the link names a game and round that cannot be opened. It says what was wrong and
 * offers explicit routes; it never opens a different game on its own.
 */
export function ReplayLinkProblem({
  reason,
  example,
  loadingExample,
  onLeave,
  leaveLabel = "Back to the Brief",
}: {
  reason: string;
  example: ReplayRoute | null;
  loadingExample: boolean;
  onLeave: () => void;
  leaveLabel?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="tab-body replay-link-problem" aria-labelledby="replay-link-problem-title">
      <div role="alert" className="replay-link-box">
        <h2 id="replay-link-problem-title" ref={heading} tabIndex={-1}>
          This replay link can&apos;t be opened
        </h2>
        <p>{reason}</p>
        <p className="quiet">Nothing was opened in its place. Pick a match to continue.</p>
        <div className="replay-link-actions">
          {example ? (
            <button type="button" className="btn-primary" onClick={example.onChoose}>
              {example.label}
            </button>
          ) : (
            <span className="quiet">{loadingExample ? "Loading the match list..." : "No matches are available to open instead."}</span>
          )}
          <button type="button" className="btn-link" onClick={onLeave}>
            {leaveLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
