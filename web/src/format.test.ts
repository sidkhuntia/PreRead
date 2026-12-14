import { describe, expect, it } from "vitest";
import { demoPlacements } from "./data";
import { gamesLabel, reliability, sentence } from "./format";

describe("format", () => {
  it("grades reliability by games", () => {
    expect(reliability(3)).toBe("reliable");
    expect(reliability(2)).toBe("early signal");
    expect(reliability(1)).toBe("not enough");
  });
  it("puts counts first and never uses an em dash", () => {
    const s = sentence(demoPlacements[0]);
    expect(s.startsWith("Viper Toxic Screen from the same spot: 12 casts")).toBe(true);
    expect(s).toContain("Used in 12 of 30 rounds");
    expect(s).not.toContain(String.fromCharCode(8212));
  });
});

it("spells out the game count in placement and split labels", () => {
  expect(gamesLabel(1)).toBe("1 game");
  expect(gamesLabel(7)).toBe("7 games");
});
