import { isJudge, isSnapshotError } from "../api";

/** Blocking, honest error for a snapshot the judges' build could not load. Never replaced by invented data. */
export function SnapshotNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const known = isSnapshotError(error);
  return (
    <div className="snapshot-notice" role="alert">
      <h2>{known ? "This view needs data that is not available" : "Something went wrong loading this view"}</h2>
      <p>{known ? error.message : error instanceof Error ? error.message : "The data request failed."}</p>
      {known && isJudge() && (
        <p className="snapshot-url">
          Request: <code>{error.url}</code>
          {error.status !== null && <> (HTTP {error.status})</>}
        </p>
      )}
      {isJudge() && <p className="snapshot-hint">
        This build shows exported snapshots only. It never fills a gap with synthetic numbers or a synthetic replay.
      </p>}
      {onRetry && (
        <button type="button" className="btn-primary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
