import { describe, expect, it } from "vitest";
import type { League } from "./api";
import { buildViewSearch, parseInitialView, pickLeagueYear, pickMirrorTeam, pickOpponent } from "./selection";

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

describe("parseInitialView", () => {
  it("opens the Cloud9 GC example from mode=mirror alone: Lotus, attack, Audit", () => {
    expect(parseInitialView("?mode=mirror")).toEqual({ mode: "mirror", tab: "brief", side: "Attack", map: "lotus", team: "" });
  });

  it("opens opponent scouting on Lotus attack with no parameters", () => {
    expect(parseInitialView("")).toEqual({ mode: "scout", tab: "brief", side: "Attack", map: "lotus", team: "" });
  });

  it("keeps every explicit parameter next to mode=mirror", () => {
    expect(parseInitialView("?mode=mirror&map=ascent&side=defense&team=t9&tab=radar")).toEqual({
      mode: "mirror",
      tab: "radar",
      side: "Defense",
      map: "ascent",
      team: "t9",
    });
  });

  it("still opens old before-site-hits links", () => {
    expect(parseInitialView("?mode=scout&tab=window&map=lotus&side=attack").tab).toBe("window");
  });

  it("falls back to the Brief for an unknown tab or mode", () => {
    const v = parseInitialView("?tab=nope&mode=other&side=up");
    expect(v).toMatchObject({ tab: "brief", mode: "scout", side: "Attack" });
  });
});

describe("pickMirrorTeam", () => {
  const vct = { id: "v", name: "Cloud9" };
  const gc = { id: "g", name: "Cloud9 GC" };

  it("prefers Cloud9 GC even when the VCT roster has more games and comes first", () => {
    expect(pickMirrorTeam([vct, gc], "")).toBe("g");
  });

  it("keeps a team named in the link when it is on offer", () => {
    expect(pickMirrorTeam([vct, gc], "v")).toBe("v");
  });

  it("ignores a named team that is not on offer", () => {
    expect(pickMirrorTeam([vct, gc], "zzz")).toBe("g");
  });

  it("uses the only roster when none is named Game Changers (synthetic demo)", () => {
    expect(pickMirrorTeam([{ id: "demo", name: "Cloud9 Demo (synthetic)" }], "")).toBe("demo");
  });

  it("returns an empty id when nothing is offered", () => {
    expect(pickMirrorTeam([], "g")).toBe("");
  });
});

describe("pickOpponent", () => {
  it("skips Cloud9 when no team is named", () => {
    expect(pickOpponent([{ id: "c", name: "Cloud9 GC" }, { id: "s", name: "Shopify Rebellion GC" }], "")).toBe("s");
  });

  it("keeps a named team, including Cloud9", () => {
    expect(pickOpponent([{ id: "c", name: "Cloud9 GC" }, { id: "s", name: "Shopify" }], "c")).toBe("c");
  });

  it("falls back to the first team when all are Cloud9", () => {
    expect(pickOpponent([{ id: "c", name: "Cloud9 GC" }], "")).toBe("c");
  });
});

describe("buildViewSearch", () => {
  it("round-trips through parseInitialView", () => {
    const view = { mode: "mirror" as const, tab: "brief" as const, map: "lotus", side: "Attack" as const, team: "t1" };
    expect(parseInitialView(buildViewSearch(view))).toEqual(view);
  });

  it("keeps the old window tab and leaves demo team ids out of the link", () => {
    const s = buildViewSearch({ mode: "scout", tab: "window", map: "lotus", side: "Defense", team: "demo" });
    expect(s).toBe("mode=scout&tab=window&map=lotus&side=defense");
  });

  it("adds the match target only on the match tab", () => {
    const replay = { seriesId: "s1", gameId: "g1", roundNo: 4, seekMs: 1234.6 };
    const base = { mode: "scout" as const, map: "lotus", side: "Attack" as const, team: "t", replay };
    expect(buildViewSearch({ ...base, tab: "replay" })).toContain("series=s1&game=g1&round=4&t=1235");
    expect(buildViewSearch({ ...base, tab: "brief" })).not.toContain("series=");
  });
});
