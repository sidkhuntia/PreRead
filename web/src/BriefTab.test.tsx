import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BriefTab } from "./components/BriefTab";
import { demoOpponentPlacements, type Placement } from "./data";

function render(items: Placement[]) {
  return renderToStaticMarkup(
    <BriefTab items={items} teamName="Test team" map="lotus" side="Attack" catalog={{}} mapMeta={null}
      sites={[]} lowRate={false} onOpenRound={vi.fn()} onExplore={vi.fn()} />,
  );
}

const sample = { ...demoOpponentPlacements[0], distinctive: true, teamHits: 7, teamTrials: 12,
  leagueRate: 0.02, eligibleRate: 0.125, peerRate: null, baselineRounds: { league: 400, eligible: 80, peer: null } };

describe("visual Brief", () => {
  it("pairs the selected setup with the strictest available comparison", () => {
    const html = render([sample]);
    expect(html).toContain("7 of 12 rounds");
    expect(html).toContain("Other teams with this agent");
    expect(html).toContain("across 80 rounds");
    expect(html).toContain("12.5%");
    expect(html).toContain("Watch a round");
    expect(html).not.toContain("<details open");
  });

  it("never uses a chain replay in place of a missing setup round", () => {
    const html = render([{ ...sample, roundRefs: [] }]);
    expect(html).not.toContain("setup-watch");
    expect(html).toContain("No linked rounds");
    expect(html).toContain("Planted rounds with this chain");
  });

  it("keeps the empty state usable without a comparison", () => {
    const html = render([{ ...sample, leagueRate: null, eligibleRate: null }]);
    expect(html).toContain("Browse every placement");
    expect(html).not.toContain("setup-frequency");
  });
});
