import { describe, expect, it } from "vitest";
import type { League } from "./api";
import { pickLeagueYear } from "./selection";

const GC = { league: "Game Changers NA", years: ["2026"], teams: 11 };
const VCT = { league: "VCT Americas", years: ["2025"], teams: 9 };

describe("pickLeagueYear", () => {
  it("keeps the wanted league and season when the snapshot offers them", () => {
    expect(pickLeagueYear([GC, VCT], { league: "VCT Americas", year: "2025" })).toEqual({ league: "VCT Americas", year: "2025" });
  });

  it("keeps the league but moves to its first season when the season is missing", () => {
    const gc: League = { ...GC, years: ["2026", "2025"] };
    expect(pickLeagueYear([gc], { league: "Game Changers NA", year: "2024" })).toEqual({ league: "Game Changers NA", year: "2026" });
  });

  it("falls back to the first offered league when the default is not in the snapshot", () => {
    expect(pickLeagueYear([VCT], { league: "Game Changers NA", year: "2026" })).toEqual({ league: "VCT Americas", year: "2025" });
  });

  it("leaves the wish alone when nothing is offered", () => {
    expect(pickLeagueYear([], { league: "Game Changers NA", year: "2026" })).toEqual({ league: "Game Changers NA", year: "2026" });
  });
});
