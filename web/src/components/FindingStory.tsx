import { useId, useState, type ReactNode } from "react";
import type { Check } from "../brief";
import {
  LATER_LABEL, comparisonScope, everyoneLine, explainer, keptDoingLine, laterLine, laterOf, laterRangeLine, laterVerdictLine, limitedLaterLine,
  primaryComparison, smallSampleNote, standoutLine,
} from "../briefNote";
import type { Placement } from "../data";
import { CopyNote } from "./CopyNote";

type Tone = "ok" | "warn" | "neutral" | "bad";

/** One horizontal bar on a shared 0 to 100% scale. A missing rate draws an empty hatched track, never a zero bar. */
function Bar({ rate, kind, label }: { rate: number | null; kind: "team" | "others" | "later"; label: string }) {
  const width = rate === null ? 0 : Math.max(0, Math.min(100, rate * 100));
  return (
    <div className="story-bar">
      <div className={`story-track ${rate === null ? "missing" : ""}`} aria-hidden="true">
        <span className={`story-fill fill-${kind}`} style={{ width: `${width}%` }} />
      </div>
      <span className="story-value" aria-label={rate === null ? `${label}: not available` : undefined}>
        {rate === null ? "n/a" : `${Math.round(rate * 1000) / 10}%`}
      </span>
    </div>
  );
}

export function Verdict({ label, tone }: { label: string; tone: Tone }) {
  return <span className={`verdict verdict-${tone}`}>{label}</span>;
}

const LATER_TONE: Record<Check, Tone> = { held: "ok", "not-held": "warn", unchecked: "neutral" };
/** In the mirror view, a habit that cleared the comparison again is something an opponent can read: shown as a warning. */
const LATER_TONE_MIRROR: Record<Check, Tone> = { held: "bad", "not-held": "ok", unchecked: "warn" };

/**
 * The three questions every finding answers first, in everyday words: what the team kept doing, whether everyone does
 * that, and whether it happened again. Counts come before any technical label. The first finding on a page is
 * rendered larger (`lead`).
 */
export function FindingStory({ p, teamName, lead = false, mirror = false }: { p: Placement; teamName: string; lead?: boolean; mirror?: boolean }) {
  const standout = standoutLine(p);
  const compare = primaryComparison(p);
  const later = laterOf(p);
  const small = smallSampleNote(compare);
  const range = laterRangeLine(p);
  const verdictLine = laterVerdictLine(p);
  const rate = p.teamTrials > 0 ? p.teamHits / p.teamTrials : null;
  const tone = (mirror ? LATER_TONE_MIRROR : LATER_TONE)[later.check];
  return (
    <div className={`story ${lead ? "story-lead" : ""}`}>
      {standout && <p className="story-standout">{standout}</p>}

      <section className="story-row" aria-label={`What ${teamName} kept doing`}>
        <h4>What did {teamName} keep doing?</h4>
        <p>{keptDoingLine(p)}</p>
        <Bar rate={rate} kind="team" label={teamName} />
      </section>

      <section className="story-row" aria-label="Does everyone do that">
        <h4>Does everyone do that?</h4>
        <p>{everyoneLine(p)}</p>
        <Bar rate={compare.rate} kind="others" label={compare.label} />
        <p className="story-why">{comparisonScope(compare.rate === null ? null : compare.key)}</p>
        {small && <p className="story-warn">{small}</p>}
      </section>

      <section className="story-row" aria-label="Did it happen again">
        <h4>Did it happen again?</h4>
        <p>{laterLine(p)}</p>
        <Bar rate={later.rate} kind="later" label="Later games" />
        <p className="story-verdict">
          <Verdict label={LATER_LABEL[later.check]} tone={tone} />
          {later.few && <span className="story-warn-inline">{limitedLaterLine(later.games)}</span>}
        </p>
        {range && <p className="story-why story-range">{range}</p>}
        {verdictLine && <p className="story-why story-benchmark">{verdictLine}</p>}
      </section>
    </div>
  );
}

/** What the ability is and what the map picture can and cannot say. Kept beside the map so it reads with the sound off. */
export function MapExplainer({ p }: { p: Placement }) {
  const e = explainer(p);
  return (
    <div className="map-explainer">
      <h4>What you are looking at</h4>
      <p>{e.plain}</p>
      <p>{e.limit}</p>
    </div>
  );
}

/** Said once under the list for attacks, so no finding carries a second verdict about where the attack ended. */
export function AttackEndNote({ children }: { children: ReactNode }) {
  return (
    <aside className="attack-end" aria-label="Where did the attack end?">
      <h4>Where did the attack end?</h4>
      <p>{children}</p>
    </aside>
  );
}

/** Copy the scouting note, and open the rounds behind the finding. The round list stays collapsed until asked for. */
export function FindingActions({ note, rounds }: { note: string; rounds: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className="finding-actions">
      <div className="finding-action-row">
        <CopyNote text={note} />
        <button type="button" className="btn-secondary" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)}>
          {open ? "Hide supporting rounds" : "View supporting rounds"}
        </button>
      </div>
      <div id={panel} hidden={!open}>
        {open && rounds}
      </div>
    </div>
  );
}
