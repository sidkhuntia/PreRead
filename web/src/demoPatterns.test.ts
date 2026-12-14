import { describe, expect, it } from "vitest";
import { emptyFilters } from "./components/PatternsTab";
import { demoPatterns } from "./demoPatterns";
import { DEMO_C9_ID, DEMO_RIVALS_ID, demoRounds } from "./demoRounds";

describe("synthetic Patterns", () => {
  it("counts each ability once per team round and compares with everyone when no team is chosen", () => {
    const r = demoPatterns("lotus", "attack", emptyFilters);
    expect(r.rows.length).toBeGreaterThan(0);
    for (const row of r.rows) {
      expect(row.rounds).toBe(demoRounds.length);
      expect(row.hits).toBeLessThanOrEqual(row.rounds);
      expect(row.otherRounds).toBe(row.rounds);
      expect(row.refs.length).toBeLessThanOrEqual(3);
    }
  });

  it("compares a chosen team with the other team only", () => {
    const r = demoPatterns("lotus", "defense", { ...emptyFilters, teams: [DEMO_RIVALS_ID] });
    const own = demoRounds.filter((x) => x.defenderId === DEMO_RIVALS_ID).length;
    const other = demoRounds.filter((x) => x.defenderId === DEMO_C9_ID).length;
    expect(r.rows[0].rounds).toBe(own);
    expect(r.rows[0].otherRounds).toBe(other);
    expect(r.rows.every((row) => row.teamCount === 1)).toBe(true);
  });

  it("links every example to a synthetic round and is empty off Lotus", () => {
    const r = demoPatterns("lotus", "attack", emptyFilters);
    for (const row of r.rows) for (const ref of row.refs) expect(demoRounds.some((x) => x.gameId === ref.game && x.roundNo === ref.round)).toBe(true);
    expect(demoPatterns("haven", "attack", emptyFilters).rows).toEqual([]);
  });
});
