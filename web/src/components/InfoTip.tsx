import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type RefObject,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type TipAlign = "left" | "center" | "right";

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const TIP_GAP = 8;
const VIEWPORT_MARGIN = 8;

interface TipPosition {
  top: number;
  left: number;
}

/**
 * Shared tooltip behaviour. The bubble is rendered in a portal on document.body with fixed
 * positioning, so ancestors with overflow clipping (map panels, replay stages) cannot cut it off.
 * It is always in the DOM so aria-describedby resolves; visibility is toggled by state.
 */
function useTip<T extends HTMLElement = HTMLSpanElement>(align: TipAlign) {
  const wrapRef = useRef<T>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<TipPosition>({ top: 0, left: 0 });

  const place = useCallback(() => {
    const wrap = wrapRef.current;
    const bubble = bubbleRef.current;
    if (!wrap || !bubble) return;
    const anchor = wrap.getBoundingClientRect();
    const tip = bubble.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;

    let left =
      align === "left" ? anchor.left : align === "right" ? anchor.right - tip.width : anchor.left + anchor.width / 2 - tip.width / 2;
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - tip.width - VIEWPORT_MARGIN));

    let top = anchor.top - tip.height - TIP_GAP;
    if (top < VIEWPORT_MARGIN) top = anchor.bottom + TIP_GAP;
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - tip.height - VIEWPORT_MARGIN));
    setPos({ top, left });
  }, [align]);

  useBrowserLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, place]);

  const handlers = {
    onMouseEnter: () => setOpen(true),
    onMouseLeave: () => setOpen(false),
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
  };
  const style: CSSProperties = { top: pos.top, left: pos.left };
  return { wrapRef, bubbleRef, open, handlers, style, dismiss: () => setOpen(false) };
}

function TipBubble({
  id,
  open,
  style,
  bubbleRef,
  children,
}: {
  id: string;
  open: boolean;
  style: CSSProperties;
  bubbleRef: RefObject<HTMLSpanElement>;
  children: ReactNode;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <span role="tooltip" id={id} ref={bubbleRef} className={`tip-bubble${open ? " is-open" : ""}`} style={style}>
      {children}
    </span>,
    document.body,
  );
}

export function ViewTab({ tip, selected, onSelect, tabId, controls, tabIndex, buttonRef, children }: {
  tip: string;
  selected: boolean;
  onSelect: () => void;
  /** Id of the tab button, so the panel it controls can name it. */
  tabId?: string;
  /** Id of the panel this tab controls. */
  controls?: string;
  /** Roving focus: 0 for the one tab in the Tab order, -1 for the rest. Leave unset for a plain button. */
  tabIndex?: number;
  /** Lets the tab list move focus between tabs with the arrow keys. */
  buttonRef?: (el: HTMLButtonElement | null) => void;
  children: ReactNode;
}) {
  const id = useId();
  const { wrapRef, bubbleRef, open, handlers, style, dismiss } = useTip<HTMLButtonElement>("center");
  return (
    <>
      <button
        ref={(el) => {
          (wrapRef as MutableRefObject<HTMLButtonElement | null>).current = el;
          buttonRef?.(el);
        }}
        type="button"
        role="tab"
        id={tabId}
        aria-selected={selected}
        aria-controls={controls}
        aria-describedby={id}
        tabIndex={tabIndex}
        {...handlers}
        onClick={() => { dismiss(); onSelect(); }}
      >
        {children}
      </button>
      <TipBubble id={id} open={open} style={style} bubbleRef={bubbleRef}>{tip}</TipBubble>
    </>
  );
}

export interface InfoTipProps {
  tip: string;
  children?: ReactNode;
  align?: TipAlign;
  label?: string;
}

/** Hover and keyboard-focusable tooltip without cluttering the base layout with prose. */
export function InfoTip({ tip, children, align = "center", label = "More info" }: InfoTipProps) {
  const id = useId();
  const { wrapRef, bubbleRef, open, handlers, style } = useTip(align);
  return (
    <span className="tip-wrap" ref={wrapRef} {...handlers}>
      {children ? (
        <span className="tip-trigger" tabIndex={0} aria-describedby={id}>
          {children}
        </span>
      ) : (
        <button type="button" className="tip-icon" aria-label={label} aria-describedby={id}>
          ?
        </button>
      )}
      <TipBubble id={id} open={open} style={style} bubbleRef={bubbleRef}>
        {tip}
      </TipBubble>
    </span>
  );
}

export type BadgeTone = "neutral" | "info" | "warn" | "ok" | "danger";

export interface LimitBadgeProps {
  label: string;
  tip: string;
  tone?: BadgeTone;
}

/** Data-honesty badge required by docs/PLAN.md section 5, with a plain-language hover explanation. */
export function LimitBadge({ label, tip, tone = "neutral" }: LimitBadgeProps) {
  const id = useId();
  const { wrapRef, bubbleRef, open, handlers, style } = useTip("left");
  return (
    <span className="tip-wrap" ref={wrapRef} {...handlers}>
      <span className={`limit-badge tone-${tone}`} tabIndex={0} aria-describedby={id}>
        <span className="limit-dot" aria-hidden="true" />
        <span>{label}</span>
      </span>
      <TipBubble id={id} open={open} style={style} bubbleRef={bubbleRef}>
        {tip}
      </TipBubble>
    </span>
  );
}

export const BADGE_TIPS = {
  reliable: "Seen in 3 or more separate games, so this is a repeatable team habit rather than a one-match fluke.",
  earlySignal: "Seen in 2 games so far. Worth flagging for review, but watch a few more rounds before locking a counter.",
  buyPhase: "Cast before the barrier drops (buy phase). Defending setups and pre-round walls often show up here.",
  aimOnly: "We show where the player stood and aimed, not an exact landing circle, because this ability has no validated landing model.",
  estimated: "Landing zone is estimated by a per-ability model validated on held-out damage events.",
  damageConfirmed: "Confirmed by recorded ability damage in these rounds (only a share of casts deal damage).",
  castOnly: "Telemetry logs where and when the ability was cast, not whether a trap triggered or stayed intact.",
  lowRate: "VCT 2025 positions are sampled at 1 Hz (once per second), so exact spot and aim direction are softer than 5 Hz GC data.",
  pastRounds: "Measures what appeared 10 to 20 seconds before past site hits. It is scouting evidence, not a live in-game alert.",
  windowThin: "Under 40 rounds or under 3 games in at least one window. Treat this row as an early lead to check on VOD.",
  synthetic: "Local API is offline or demo mode is active. Numbers and map shapes are synthetic placeholders for layout preview.",
} as const;
