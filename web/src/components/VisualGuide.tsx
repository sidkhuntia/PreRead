import { useEffect, useRef } from "react";
import { focusableWithin, trapFocusIndex } from "../a11y";
import { isJudge, replaysAvailable } from "../api";
import { BADGE_TIPS } from "./InfoTip";

/** Compact visual reading ribbon shown above the workspace; dismissible so returning coaches stay fast. */
export function QuickCueStrip({
  tab,
  onDismiss,
  onOpenGuide,
}: {
  tab: "scout" | "window" | "radar" | "replay" | "patterns";
  onDismiss: () => void;
  onOpenGuide: () => void;
}) {
  const replays = replaysAvailable();

  const cues =
    tab === "scout"
      ? [
          { glyph: "pin", text: "Dot + ray = cast spot and aim (size = casts, color = role)" },
          { glyph: "bar", text: "40% vs 25% is a gap of 15 percentage points (pp)" },
          {
            glyph: "tip",
            text: replays
              ? "Click any round chip under Rounds to watch to open its 2D replay"
              : "Click any round chip under Rounds to review to open its match stats",
          },
        ]
      : tab === "window"
        ? [
            { glyph: "site", text: "A / B / C = plant sites from past spikes" },
            { glyph: "pin", text: "Pins = casts 10 to 20s before site contact" },
            { glyph: "bar", text: "Compare site share vs other rounds" },
          ]
        : tab === "replay" && !replays
          ? [
              { glyph: "bar", text: "Pick a match on the left to see its scoreboard" },
              { glyph: "pin", text: "The round strip shows who won each round; click one to select it" },
              { glyph: "tip", text: "Casts is the number of ability casts each player made" },
            ]
          : tab === "replay"
          ? [
              { glyph: "pin", text: "Red = Attack, cyan = Defense, gold ring = scouted cast or spike" },
              { glyph: "bar", text: "Ticks: cyan cast, red kill, gold plant or detonation, green defuse" },
              { glyph: "tip", text: "Space pauses or plays. Arrow keys move 2s. Select a player to focus." },
            ]
          : tab === "patterns"
            ? [
                { glyph: "pin", text: "Same map and side, compared across teams and events" },
                { glyph: "bar", text: "Choose a team or event to compare rates" },
                { glyph: "tip", text: replays ? "Select a round number to watch the cast" : "Open an example game to see its scoreboard" },
              ]
            : [
              { glyph: "new", text: "Solid green = new setup in current split" },
              { glyph: "drop", text: "Dashed red = dropped since reference split" },
              { glyph: "tip", text: "Click status counters to filter map and list" },
            ];

  return (
    <div className="cue-strip" role="region" aria-label="Quick visual guide">
      <div className="cue-items">
        {cues.map((c, idx) => (
          <span key={idx} className="cue-item">
            <CueGlyph kind={c.glyph} />
            <span>{c.text}</span>
          </span>
        ))}
      </div>
      <div className="cue-actions">
        <button type="button" className="cue-link" onClick={onOpenGuide}>
          Full guide
        </button>
        <button type="button" className="cue-close" onClick={onDismiss} aria-label="Hide quick visual guide">
          Dismiss
        </button>
      </div>
    </div>
  );
}

function CueGlyph({ kind }: { kind: string }) {
  if (kind === "pin") {
    return (
      <svg className="cue-svg" viewBox="0 0 24 16" aria-hidden="true">
        <line x1="8" y1="8" x2="21" y2="4" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="8" cy="8" r="4.5" fill="var(--accent)" />
      </svg>
    );
  }
  if (kind === "bar") {
    return (
      <svg className="cue-svg" viewBox="0 0 24 16" aria-hidden="true">
        <rect x="2" y="3" width="18" height="4" rx="1" fill="var(--accent)" />
        <rect x="2" y="9" width="7" height="4" rx="1" fill="var(--text-muted)" />
      </svg>
    );
  }
  if (kind === "site") {
    return (
      <svg className="cue-svg" viewBox="0 0 20 16" aria-hidden="true">
        <rect x="3" y="2" width="12" height="12" rx="2" fill="var(--bg-elevated)" stroke="var(--accent-intel)" strokeWidth="1.5" />
        <text x="9" y="11" textAnchor="middle" fontSize="8" fill="var(--text-primary)" fontWeight="700">A</text>
      </svg>
    );
  }
  if (kind === "new") {
    return (
      <svg className="cue-svg" viewBox="0 0 18 16" aria-hidden="true">
        <circle cx="9" cy="8" r="5" fill="var(--signal-new)" />
      </svg>
    );
  }
  if (kind === "drop") {
    return (
      <svg className="cue-svg" viewBox="0 0 18 16" aria-hidden="true">
        <circle cx="9" cy="8" r="5" fill="none" stroke="var(--signal-dropped)" strokeWidth="2" strokeDasharray="3 2" />
      </svg>
    );
  }
  return (
    <svg className="cue-svg" viewBox="0 0 18 16" aria-hidden="true">
      <circle cx="9" cy="8" r="6" fill="none" stroke="var(--accent-intel)" strokeWidth="1.5" />
      <text x="9" y="11" textAnchor="middle" fontSize="9" fill="var(--accent-intel)" fontWeight="700">?</text>
    </svg>
  );
}

export function VisualGuideModal({
  open,
  onClose,
  onOpenResearch,
  onNavigate,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  onOpenResearch: () => void;
  onNavigate: (view: "brief" | "scout" | "patterns" | "window" | "radar" | "replay" | "mirror") => void;
  /** Carries the mirror accent colour, because the dialog sits outside the app shell. */
  mode?: "scout" | "mirror";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Move focus into the dialog when it opens. The app gives focus back to whatever opened it once the page is live
  // again (App sets and clears `inert` on the page behind), because a control cannot take focus while it is inert.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  /** Keep Tab and Shift+Tab inside the dialog. The page behind is also inert, so this only wraps the ends. */
  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const panel = panelRef.current;
    if (!panel) return;
    const controls = focusableWithin(panel);
    if (controls.length === 0) {
      e.preventDefault();
      panel.focus();
      return;
    }
    const at = controls.indexOf(document.activeElement as HTMLElement);
    const next = trapFocusIndex(at, controls.length, e.shiftKey);
    if (next !== null) {
      e.preventDefault();
      controls[next].focus();
    }
  };

  return (
    <div className="modal-backdrop" data-mode={mode} onClick={onClose}>
      <div
        ref={panelRef}
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trapTab}
      >
        <div className="modal-head">
          <div>
            <h2 id="guide-title">How to read PreRead</h2>
            <p className="modal-sub">Choose a page below to open it directly.</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="guide-badges">
          <h3>Where to look</h3>
          <dl className="guide-dl">
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("brief")}>Brief</button></dt>
              <dd>Start here. What to prepare for, one setup at a time, with the rounds to watch.</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("scout")}>All placements</button></dt>
              <dd>Every repeated lineup for the team, ranked against the league.</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("window")}>Before site hits</button></dt>
              <dd>Casts that showed up 10 to 20 seconds before past site hits on this map.</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("radar")}>Split changes</button></dt>
              <dd>Setups added or dropped between two tournament events (splits).</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("replay")}>{replaysAvailable() ? "Replay and stats" : "Match stats"}</button></dt>
              <dd>{replaysAvailable() ? "Open a match and pick a round for the 2D replay." : "Open a match to review its scoreboard and rounds."}</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("patterns")}>Patterns</button></dt>
              <dd>{isJudge()
                ? "Combine teams, events and games from the judging sample. Open an example scoreboard."
                : "Choose a map and side. Select teams, events or games to combine their rounds and compare ability use."}</dd>
            </div>
            <div>
              <dt><button type="button" className="btn-link" onClick={() => onNavigate("mirror")}>Audit Cloud9</button></dt>
              <dd>Use the Audit Cloud9 switch at the top to see the same scout sheet an opponent would build on Cloud9.</dd>
            </div>
          </dl>
        </div>

        <div className="guide-badges">
          <h3>Reading the numbers</h3>
          <dl className="guide-dl">
            <div>
              <dt>pp (percentage points)</dt>
              <dd>The plain gap between two shares. If a team uses a setup in 40% of rounds and the league in 25%, that is +15 pp. It is not 15% more.</dd>
            </div>
            <div>
              <dt>Plausible range (Wilson)</dt>
              <dd>
                The thin bracket on a bar. With few rounds the true rate could be higher or lower than shown, and this is the
                95% Wilson interval. A wider range means a less precise estimate.
              </dd>
            </div>
            <div>
              <dt>Setup timing</dt>
              <dd>Pre-round means most matching casts came before the barriers dropped. Ties count as live.</dd>
            </div>
            <div>
              <dt>Splits</dt>
              <dd>A split is one tournament event, named as in the match data and ordered by first match date. Game counts are for the chosen map.</dd>
            </div>
          </dl>
        </div>

        {replaysAvailable() && <div className="guide-badges">
          <h3>Replay colours and timeline</h3>
          <dl className="guide-dl">
            <div>
              <dt>Players</dt>
              <dd>Red is Attack, cyan is Defense. A gold ring marks the scouted cast or the spike.</dd>
            </div>
            <div>
              <dt>Timeline ticks</dt>
              <dd>
                Cyan is an ability cast, red a kill, gold a spike plant or detonation, green a defuse start, stop or finish.
                The tallest gold tick is the scouted cast you opened. Damage is not ticked.
              </dd>
            </div>
          </dl>
        </div>}

        <div className="guide-grid">
          <div className="guide-block">
            <div className="guide-diagram">
              <svg viewBox="0 0 120 52" aria-hidden="true">
                <rect x="6" y="6" width="108" height="40" rx="4" fill="#0D1117" stroke="#263142" />
                <line x1="34" y1="32" x2="82" y2="16" stroke="#FF4655" strokeWidth="2.5" strokeDasharray="4 2" />
                <polygon points="86,15 77,14 80,21" fill="#FF4655" />
                <circle cx="34" cy="32" r="8" fill="#2ED598" stroke="#0D1117" strokeWidth="2" />
                <text x="34" y="35" textAnchor="middle" fontSize="9" fill="#0D1117" fontWeight="700">1</text>
              </svg>
            </div>
            <h3>Rehearsed placements</h3>
            <p>
              Finds spots where an opponent stops, aims the same direction, and repeats the ability across at least 2 games.
              Spots every team uses are hidden by default so unique team habits rise to the top.
            </p>
          </div>

          <div className="guide-block">
            <div className="guide-diagram">
              <svg viewBox="0 0 120 52" aria-hidden="true">
                <rect x="6" y="6" width="108" height="40" rx="4" fill="#0D1117" stroke="#263142" />
                <rect x="18" y="16" width="18" height="18" rx="3" fill="#1C2431" stroke="#2CC8E8" strokeWidth="1.5" />
                <text x="27" y="28" textAnchor="middle" fontSize="9" fill="#ECEFF4" fontWeight="700">A</text>
                <line x1="40" y1="25" x2="76" y2="30" stroke="#2CC8E8" strokeWidth="1.5" strokeDasharray="3 2" />
                <circle cx="82" cy="31" r="7" fill="#2CC8E8" />
                <text x="82" y="34" textAnchor="middle" fontSize="8" fill="#0D1117" fontWeight="700">1</text>
              </svg>
            </div>
            <h3>Before site hits</h3>
            <p>
              Shows which casts appeared in the 10 to 20 seconds before past attacks reached each site. This was useful close to the attack, but weak at fixed times in a round. It cannot give an early warning.
            </p>
            <button type="button" className="btn-link" onClick={onOpenResearch}>
              Open Before site hits
            </button>
          </div>

          <div className="guide-block">
            <div className="guide-diagram">
              <svg viewBox="0 0 120 52" aria-hidden="true">
                <rect x="6" y="6" width="108" height="40" rx="4" fill="#0D1117" stroke="#263142" />
                <circle cx="38" cy="26" r="8" fill="#2ED598" />
                <text x="38" y="42" textAnchor="middle" fontSize="8" fill="#2ED598">New</text>
                <circle cx="82" cy="26" r="8" fill="none" stroke="#FF6B6B" strokeWidth="2.5" strokeDasharray="3 2" />
                <text x="82" y="42" textAnchor="middle" fontSize="8" fill="#FF6B6B">Dropped</text>
              </svg>
            </div>
            <h3>Split changes and Audit Cloud9</h3>
            <p>
              Compares two tournament splits to surface brand-new or abandoned setups. Switch to Audit Cloud9 to view
              the exact same scout sheet an opponent sees about Cloud9.
            </p>
          </div>
        </div>

        <div className="guide-badges">
          <h3>Data limits and badges</h3>
          <dl className="guide-dl">
            <div>
              <dt>Reliable / Early signal</dt>
              <dd>{BADGE_TIPS.reliable} Early signal means 2 games.</dd>
            </div>
            <div>
              <dt>Landing: aim only / estimated</dt>
              <dd>{BADGE_TIPS.aimOnly}</dd>
            </div>
            <div>
              <dt>Cast position only</dt>
              <dd>{BADGE_TIPS.castOnly}</dd>
            </div>
            <div>
              <dt>1 Hz positions (VCT 2025)</dt>
              <dd>{BADGE_TIPS.lowRate}</dd>
            </div>
            <div>
              <dt>Window too thin</dt>
              <dd>{BADGE_TIPS.windowThin}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
