import { describe, expect, it } from "vitest";
import { aimRayEndpoint, aimToScreenVector, formatGapPp, groupRoundsByGame } from "./aim";

describe("aim and tactical helpers", () => {
  it("maps game aim vectors to screen orientation (+y right, +x up)", () => {
    const right = aimToScreenVector([0, 1, 0]);
    expect(right?.dx).toBeCloseTo(1);
    expect(right?.dy).toBeCloseTo(0);

    const up = aimToScreenVector([1, 0, 0]);
    expect(up?.dx).toBeCloseTo(0);
    expect(up?.dy).toBeCloseTo(-1);
  });

  it("classifies high lineup pitch vs level aim", () => {
    const high = aimToScreenVector([0.6, 0.3, 0.74]);
    expect(high?.pitchDeg).toBeGreaterThanOrEqual(40);
    expect(high?.pitchLabel).toContain("High lineup");

    const level = aimToScreenVector([0.9, 0.4, 0.05]);
    expect(level?.pitchLabel).toBe("Level aim");
  });

  it("clips ray endpoints cleanly inside the map box", () => {
    const ray = aimRayEndpoint(95, 5, [1, 1, 0], 15);
    expect(ray).not.toBeNull();
    expect(ray!.x2).toBeLessThanOrEqual(97);
    expect(ray!.y2).toBeGreaterThanOrEqual(3);
  });

  it("formats signed percentage-point gaps and groups rounds by game", () => {
    expect(formatGapPp(0.87, 0.02)).toBe("+85 pp");
    expect(formatGapPp(0.1, 0.25)).toBe("-15 pp");

    const grouped = groupRoundsByGame([
      { game: "Game 1", round: 9, clock: "0:44" },
      { game: "Game 2", round: 5, clock: "0:39" },
      { game: "Game 1", round: 3, clock: "0:41" },
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].game).toBe("Game 1");
    expect(grouped[0].rounds.map((r) => r.round)).toEqual([3, 9]);
  });
});
