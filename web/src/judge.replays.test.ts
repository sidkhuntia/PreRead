import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaysAvailable } from "./api";
import { RoundReview } from "./components/RoundReview";
import type { Placement, RoundRef } from "./data";

const refs: RoundRef[] = [{ game: "Game 1234", gameId: "1234", seriesId: "9", round: 4, clock: "0:06", clockMs: 6000 }];
const placement = { id: 1, label: "Viper Toxic Screen" } as Placement;
const render = () => renderToStaticMarkup(createElement(RoundReview, { refs, placement, onOpenRound: () => undefined }));

describe("the judges' snapshot has no replays", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("offers replays in the local build", () => {
    expect(replaysAvailable()).toBe(true);
    const html = render();
    expect(html).toContain("Watch replay");
    expect(html).not.toContain("Open match stats");
  });

  it("offers match stats, never a replay link, in the judge build", () => {
    vi.stubEnv("VITE_JUDGE", "1");
    expect(replaysAvailable()).toBe(false);
    const html = render();
    expect(html).toContain("Open match stats");
    expect(html).toContain("Game 1234, round 4");
    expect(html).not.toContain("Watch replay");
  });

  it("the judge flag wins over the demo flag", () => {
    vi.stubEnv("VITE_JUDGE", "1");
    vi.stubEnv("VITE_DEMO", "1");
    expect(replaysAvailable()).toBe(false);
  });
});
