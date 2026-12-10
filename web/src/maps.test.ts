import { describe, expect, it } from "vitest";
import {
  formatCalloutLabel,
  formatSiteName,
  nearestCallout,
  parseMapsPayload,
  projectGamePoint,
  resolveMap,
  resolvePoint,
  resolveSiteLabels,
} from "./maps";

const SAMPLE_PAYLOAD = {
  data: [
    {
      displayName: "Gauntlet",
      displayIcon: null,
      xMultiplier: 0,
      yMultiplier: 0,
      xScalarToAdd: 0,
      yScalarToAdd: 0,
      callouts: [],
    },
    {
      displayName: "Lotus",
      displayIcon: "https://media.valorant-api.com/maps/lotus/displayicon.png",
      xMultiplier: 0.000072,
      yMultiplier: -0.000072,
      xScalarToAdd: 0.454789,
      yScalarToAdd: 0.917752,
      callouts: [
        { regionName: "Site", superRegionName: "A", location: { x: 7736, y: 5557, z: 0 } },
        { regionName: "Main", superRegionName: "A", location: { x: 5288, y: 4160, z: 0 } },
        { regionName: "Site", superRegionName: "B", location: { x: 6368, y: 668, z: 0 } },
        { regionName: "Site", superRegionName: "C", location: { x: 6677, y: -4266, z: 0 } },
      ],
    },
  ],
};

describe("maps catalog and official minimap projection", () => {
  it("parses playable maps and skips maps without minimaps or transforms", () => {
    const catalog = parseMapsPayload(SAMPLE_PAYLOAD);
    expect(resolveMap(catalog, "gauntlet")).toBeNull();
    const lotus = resolveMap(catalog, "lotus");
    expect(lotus).not.toBeNull();
    expect(lotus?.name).toBe("Lotus");
    expect(lotus?.minimapUrl).toContain("displayicon.png");
    expect(lotus?.callouts.length).toBe(4);
  });

  it("projects game coordinates onto the 0..100 official minimap box with VALORANT orientation", () => {
    const catalog = parseMapsPayload(SAMPLE_PAYLOAD);
    const lotus = resolveMap(catalog, "lotus")!;
    const aSite = projectGamePoint(lotus, 7736, 5557);
    const cSite = projectGamePoint(lotus, 6677, -4266);
    const aMain = projectGamePoint(lotus, 5288, 4160);

    // Screen right is game +y (A site is right of C site on Lotus)
    expect(aSite.mx).toBeGreaterThan(cSite.mx);
    // Screen up is game +x (A site is higher on screen than A main)
    expect(aSite.my).toBeLessThan(aMain.my);
    expect(aSite.mx).toBeCloseTo(85.49, 1);
    expect(aSite.my).toBeCloseTo(36.08, 1);
  });

  it("uses official projection when game coords are present and falls back otherwise", () => {
    const catalog = parseMapsPayload(SAMPLE_PAYLOAD);
    const lotus = resolveMap(catalog, "lotus")!;
    const projected = resolvePoint(lotus, 10, 10, 7736, 5557);
    expect(projected.mx).toBeCloseTo(85.49, 1);
    expect(resolvePoint(null, 22, 33, 7736, 5557)).toEqual({ mx: 22, my: 33 });
    expect(resolvePoint(lotus, 22, 33, null, null)).toEqual({ mx: 22, my: 33 });
  });

  it("formats callout labels without repeating the region name", () => {
    expect(formatCalloutLabel("A", "Main")).toBe("A Main");
    expect(formatCalloutLabel("Mid", "Mid")).toBe("Mid");
    expect(formatCalloutLabel("B", "B Site")).toBe("B Site");
  });

  it("resolves nearest callout and unique A/B/C site letters", () => {
    const catalog = parseMapsPayload(SAMPLE_PAYLOAD);
    const lotus = resolveMap(catalog, "lotus")!;

    expect(nearestCallout(lotus, 5300, 4100)).toBe("A Main");
    expect(nearestCallout(lotus, 50000, 50000)).toBeNull();

    const labels = resolveSiteLabels(lotus, [
      { site: 1, x: 6600, y: -4200 },
      { site: 2, x: 6400, y: 700 },
      { site: 3, x: 7700, y: 5500 },
    ]);
    expect(labels).toEqual({ 1: "C", 2: "B", 3: "A" });
    expect(formatSiteName(1, labels[1])).toBe("Site C");
    expect(formatSiteName(1, "S1")).toBe("Site 1");
  });

  it("does not assign duplicate site letters when an outlier cluster exists", () => {
    const catalog = parseMapsPayload(SAMPLE_PAYLOAD);
    const lotus = resolveMap(catalog, "lotus")!;
    const labels = resolveSiteLabels(lotus, [
      { site: 1, x: 6600, y: -4200 },
      { site: 2, x: 25000, y: -25000 },
    ]);
    expect(labels).toEqual({ 1: "C", 2: "S2" });
  });
});
