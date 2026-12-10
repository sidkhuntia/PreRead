import { formatGapPp, gapPp } from "../aim";
import { pct } from "../format";
import { InfoTip } from "./InfoTip";

export interface ComparisonBarProps {
  primaryLabel: string;
  primaryRate: number;
  primaryDetail?: string;
  primaryInterval?: [number, number] | null;
  baselineLabel: string;
  baselineRate: number;
  baselineDetail?: string;
  baselineInterval?: [number, number] | null;
  tone?: "primary" | "new" | "dropped";
  showDelta?: boolean;
}

function clampPct(x: number): number {
  return Math.max(0, Math.min(100, x * 100));
}

function lowerFirst(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}

/** Visual comparison bars with optional 95% Wilson confidence whiskers overlaid directly on the track. */
export function ComparisonBar({
  primaryLabel,
  primaryRate,
  primaryDetail,
  primaryInterval,
  baselineLabel,
  baselineRate,
  baselineDetail,
  baselineInterval,
  tone = "primary",
  showDelta = true,
}: ComparisonBarProps) {
  const diff = gapPp(primaryRate, baselineRate);
  const deltaClass = diff >= 15 ? "delta-strong" : diff > 0 ? "delta-pos" : diff < 0 ? "delta-neg" : "delta-flat";

  return (
    <div className="compare-card">
      <div className="compare-head">
        <span className="compare-title">
          {primaryLabel} vs {lowerFirst(baselineLabel)}
        </span>
        {showDelta && (
          <InfoTip
            align="right"
            tip={`Percentage-point difference between ${lowerFirst(primaryLabel)} (${pct(primaryRate)}) and ${lowerFirst(baselineLabel)} (${pct(baselineRate)}). Larger positive gaps highlight habits unique to this team.`}
          >
            <span className={`delta-pill ${deltaClass}`}>
              {formatGapPp(primaryRate, baselineRate)}
            </span>
          </InfoTip>
        )}
      </div>

      <div className="bar-row">
        <div className="bar-meta">
          <span className="bar-label">{primaryLabel}</span>
          <span className="bar-value">
            <strong>{pct(primaryRate)}</strong>
            {primaryDetail && <span className="bar-sub"> ({primaryDetail})</span>}
          </span>
        </div>
        <div
          className="bar-track"
          aria-label={`${primaryLabel} ${pct(primaryRate)}${primaryInterval ? `, plausible range ${pct(primaryInterval[0])} to ${pct(primaryInterval[1])}` : ""}`}
        >
          <span className={`bar-fill fill-${tone}`} style={{ width: `${clampPct(primaryRate)}%` }} />
          {primaryInterval && (
            <span
              className="bar-ci"
              style={{
                left: `${clampPct(primaryInterval[0])}%`,
                width: `${Math.max(1.5, clampPct(primaryInterval[1]) - clampPct(primaryInterval[0]))}%`,
              }}
              title={`Plausible range: ${pct(primaryInterval[0])} to ${pct(primaryInterval[1])}`}
            />
          )}
        </div>
      </div>

      <div className="bar-row">
        <div className="bar-meta">
          <span className="bar-label muted">{baselineLabel}</span>
          <span className="bar-value muted">
            <strong>{pct(baselineRate)}</strong>
            {baselineDetail && <span className="bar-sub"> ({baselineDetail})</span>}
          </span>
        </div>
        <div className="bar-track" aria-label={`${baselineLabel} ${pct(baselineRate)}`}>
          <span className="bar-fill fill-league" style={{ width: `${clampPct(baselineRate)}%` }} />
          {baselineInterval && (
            <span
              className="bar-ci ci-muted"
              style={{
                left: `${clampPct(baselineInterval[0])}%`,
                width: `${Math.max(1.5, clampPct(baselineInterval[1]) - clampPct(baselineInterval[0]))}%`,
              }}
              title={`Plausible range: ${pct(baselineInterval[0])} to ${pct(baselineInterval[1])}`}
            />
          )}
        </div>
      </div>

      {primaryInterval && (
        <div className="ci-caption">
          <span className="ci-swatch" aria-hidden="true" />
          <span>
            Range bracket: {pct(primaryInterval[0])} to {pct(primaryInterval[1])}
          </span>
          <InfoTip
            align="left"
            label="What is the range bracket?"
            tip="A 95% Wilson interval showing the plausible true rate given how many rounds we observed. More games make the bracket narrower."
          />
        </div>
      )}
    </div>
  );
}
