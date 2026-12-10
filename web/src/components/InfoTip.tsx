import { useId, type ReactNode } from "react";

export interface InfoTipProps {
  tip: string;
  children?: ReactNode;
  align?: "left" | "center" | "right";
  label?: string;
}

/** Hover and keyboard-focusable tooltip without cluttering the base layout with prose. */
export function InfoTip({ tip, children, align = "center", label = "More info" }: InfoTipProps) {
  const id = useId();
  return (
    <span className={`tip-wrap tip-${align}`}>
      {children ? (
        <span className="tip-trigger" tabIndex={0} aria-describedby={id}>
          {children}
        </span>
      ) : (
        <button type="button" className="tip-icon" aria-label={label} aria-describedby={id}>
          ?
        </button>
      )}
      <span role="tooltip" id={id} className="tip-bubble">
        {tip}
      </span>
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
  return (
    <span className="tip-wrap tip-left">
      <span className={`limit-badge tone-${tone}`} tabIndex={0} aria-describedby={id}>
        <span className="limit-dot" aria-hidden="true" />
        <span>{label}</span>
      </span>
      <span role="tooltip" id={id} className="tip-bubble">
        {tip}
      </span>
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
