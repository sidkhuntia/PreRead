import { judgePatterns } from "./judgePatterns";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forceDemo, loadPlacements, loadReplay, replaysAvailable } from "./api";
import { emptyFilters, matchingGames, patternQuery, patternReplay, readFilters, writeFilters } from "./components/PatternsTab";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Patterns", () => {
  it("requests the entire map side unless the user selects filters", () => {
    expect(patternQuery("lotus", "attack", emptyFilters)).toBe("/api/patterns?map=lotus&side=attack");
    const url = new URL(patternQuery("lotus", "defense", { ...emptyFilters, teams: ["T1"], events: ["A & B"] }), "https://example.test");
    expect(Object.fromEntries(url.searchParams)).toEqual({ map: "lotus", side: "defense", team: "T1", event: "A & B" });
  });

  it("keeps all selections in links and separates replay game IDs from filter choices", () => {
    const filters = { teams: ["T1", "T2"], events: ["A & B", "C"], games: ["G1", "G2"], search: "Viper" };
    const link = new URLSearchParams({ game: "replay", tab: "replay", ability: "toxic-screen" });
    expect(readFilters(link).search).toBe("");
    writeFilters(link, filters);
    expect(link.get("ability")).toBe("toxic-screen");
    expect(readFilters(link)).toEqual(filters);
    const query = new URL(patternQuery("lotus", "attack", filters), "https://example.test").searchParams;
    expect(query.getAll("team")).toEqual(filters.teams);
    expect(query.getAll("game_id")).toEqual(filters.games);
    expect(query.getAll("event")).toEqual(filters.events);
  });

  it("offers games matching any selected team and any selected event", () => {
    const options = [
      { id: "g1", name: "A", teams: ["1", "2"], event: "Fall" },
      { id: "g2", name: "B", teams: ["3", "4"], event: "Fall" },
      { id: "g3", name: "C", teams: ["1", "2"], event: "Spring" },
    ];
    expect(matchingGames(options, emptyFilters)).toEqual(options);
    expect(matchingGames(options, { ...emptyFilters, teams: ["1", "2"], events: ["Fall"] })).toEqual([options[0]]);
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

describe("judges' Patterns scope", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fetches one map-side aggregate and preserves every filter in shared links", () => {
    vi.stubEnv("VITE_JUDGE", "1");
    const filters = { teams: ["a", "b"], events: ["E"], games: ["g"], search: "Viper" };
    expect(patternQuery("lotus", "attack", filters)).toBe("/api/patterns?map=lotus&side=attack");
    const link = new URLSearchParams();
    expect(readFilters(link).search).toBe("");
    writeFilters(link, filters);
    expect(readFilters(link)).toEqual(filters);
  });

  it("pools only matching game counts and compares other teams across the chosen events", () => {
    const pooled = judgePatterns({ teams: [], buckets: [
      { gameId: "g1", name: "First", team: "a", event: "E", rounds: 10, counts: [["Viper", "Wall", 4]] },
      { gameId: "g1", name: "First", team: "b", event: "E", rounds: 12, counts: [] },
      { gameId: "g2", name: "Second", team: "c", event: "E", rounds: 8, counts: [["Viper", "Wall", 1]] },
      { gameId: "g3", name: "Third", team: "c", event: "F", rounds: 11, counts: [] },
    ] }, { teams: ["a", "b"], events: ["E"], games: ["g1"], search: "" });
    expect(pooled.rows[0]).toMatchObject({ hits: 4, rounds: 22, otherHits: 1, otherRounds: 8, exampleGame: "g1", refs: [] });
    expect(pooled.games[0].teams).toEqual(["a", "b"]);
    expect(pooled.events).toEqual(["E", "F"]);
  });
});
