import { afterEach, describe, expect, it, vi } from "vitest";
import { forceDemo, loadPlacements, loadReplay, replaysAvailable } from "./api";
import { patternQuery, patternReplay } from "./components/PatternsTab";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Patterns", () => {
  it("requests the entire map side unless the user selects filters", () => {
    expect(patternQuery("lotus", "attack", "", "")).toBe("/api/patterns?map=lotus&side=attack");
    const url = new URL(patternQuery("lotus", "defense", "T1", "A & B"), "https://example.test");
    expect(Object.fromEntries(url.searchParams)).toEqual({ map: "lotus", side: "defense", team: "T1", event: "A & B" });
  });

  it("seeks just before the matching cast, including during the buy phase", () => {
    const ref = { series: "s", game: "g", round: 4, clockMs: -3000 };
    const target = patternReplay({ agent: "Omen", ability: "Dark Cover", hits: 1, rounds: 2,
      otherHits: 0, otherRounds: 0, teamCount: 1, refs: [ref] }, ref);
    expect(target).toEqual({ seriesId: "s", gameId: "g", roundNo: 4, seekMs: -5000,
      highlightCastMs: -3000, highlightAbility: "Dark Cover", highlightAgent: "Omen" });
  });

  it("keeps local replays enabled without substituting demo results on failure", async () => {
    vi.stubEnv("VITE_REAL_ONLY", "1");
    vi.stubEnv("VITE_DEMO", "1");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(replaysAvailable()).toBe(true);
    expect(forceDemo()).toBe(false);
    await expect(loadPlacements("T1", "lotus", "attack")).rejects.toMatchObject({ failure: "network" });
    await expect(loadReplay("s", "g", 1)).rejects.toMatchObject({ failure: "network" });
  });
});
