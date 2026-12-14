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
    const link = new URLSearchParams({ game: "replay" });
    writeFilters(link, filters);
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

  it("asks the snapshot for one team at most and never for events or single games", () => {
    vi.stubEnv("VITE_JUDGE", "1");
    const filters = { teams: ["a", "b"], events: ["E"], games: ["g"], search: "" };
    const query = new URL(patternQuery("lotus", "attack", filters), "https://example.test").searchParams;
    expect(query.getAll("team")).toEqual(["a"]);
    expect(query.has("event")).toBe(false);
    expect(query.has("game_id")).toBe(false);
    const link = new URLSearchParams({ patternTeam: "a", event: "E", patternGame: "g", ability: "Viper" });
    link.append("patternTeam", "b");
    expect(readFilters(link)).toEqual({ teams: ["a"], events: [], games: [], search: "Viper" });
  });
});
