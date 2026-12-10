import { describe, expect, it, vi } from "vitest";
import { fromApi, loadInterpret, loadMirror, loadPlacements, loadRadar, loadWindows } from "./api";

describe("fromApi", () => {
  it("maps an API placement to the UI shape with counts and readable clocks", () => {
    const base = {
      id: 1, ability: "toxic-screen", agent: "viper", side: "attack", x: 5288, y: 4160, mx: 40, my: 60, casts: 9, games: 3,
      rounds: 9, buyPhase: false, landing: "aim only", teamRounds: 20, leagueRate: 0.1,
      rounds_refs: [{ series: "s", game: "g0001", round: 4, clockMs: 61000 }, { series: "s", game: "g0001", round: 5, clockMs: -500 }],
    } as const;
    const p = fromApi({ ...base, rounds_refs: [...base.rounds_refs] });
    expect(p.label).toBe("viper toxic screen");
    expect(p.gx).toBe(5288);
    expect(p.gy).toBe(4160);
    expect(fromApi({ ...base, rounds_refs: [...base.rounds_refs], agentName: "Viper", abilityName: "Toxic Screen" }).label).toBe("Viper Toxic Screen");
    expect(p.teamHits).toBe(9);
    expect(p.teamTrials).toBe(20);
    expect(p.roundRefs.map((r) => r.clock)).toEqual(["1:01", "Buy phase"]);
  });
});

describe("demo mode without the API", () => {
  it("falls back to labelled synthetic data for every view when the API is unreachable", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const scout = await loadPlacements("demo", "lotus", "attack");
    expect(scout.synthetic).toBe(true);
    expect(scout.placements.length).toBeGreaterThan(0);
    const win = await loadInterpret("lotus");
    expect(win.synthetic).toBe(true);
    expect(win.evidence?.length).toBeGreaterThan(0);
    const wins = await loadWindows("demo", "lotus");
    const radar = await loadRadar("demo", "lotus", "attack", wins[0].id, wins[1].id);
    expect(radar.synthetic).toBe(true);
    expect(new Set(radar.items.map((i) => i.status))).toEqual(new Set(["new", "dropped", "kept"]));
    expect((await loadMirror())[0].lowRate).toBe(true);
    vi.unstubAllGlobals();
  });
});
