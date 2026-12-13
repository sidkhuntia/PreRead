// Runs web/src/api.ts in judge mode (VITE_JUDGE=1) against the local rehearsal (deploy/option-b/rehearse.sh), which serves a
// SYNTHETIC league. The assertions assume that league, so this is a rehearsal test, not a check for the real deployment
// (use smoke.mjs for that). Needs LIVE_PASS and optionally LIVE_BASE.
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as api from "../../../../web/src/api";

const realFetch = globalThis.fetch;
const BASE = process.env.LIVE_BASE ?? "http://127.0.0.1:8787";
const AUTH = "Basic " + Buffer.from("judge:" + process.env.LIVE_PASS).toString("base64");

describe("the real judge-build loaders (web/src/api.ts) against a running local rehearsal", () => {
  beforeAll(() => {
    vi.stubEnv("VITE_JUDGE", "1");
    vi.stubGlobal("fetch", (u: string, init: RequestInit = {}) =>
      realFetch(String(u).startsWith("/") ? BASE + u : u, { ...init, headers: { ...(init.headers ?? {}), Authorization: AUTH } }));
  });
  it("walks the same path the web app walks", async () => {
    const maps = await api.loadMaps();
    const leagues = await api.loadLeagues();
    expect(maps).toContain("lotus");
    expect(leagues.map((l) => l.league)).toContain("Game Changers NA");
    const teams = await api.loadTeams("lotus", "Game Changers NA", "2026");
    expect(teams.length).toBeGreaterThan(3);
    const mirror = await api.loadMirror();
    expect(mirror.map((m) => m.name).join()).toContain("Cloud9");
    for (const side of ["attack", "defense"] as const) {
      const p = await api.loadPlacements(teams[0].id, "lotus", side);
      expect(p.synthetic).toBe(false);
      if (side === "attack") expect(p.placements.length).toBeGreaterThan(0);
    }
    const first = (await api.loadPlacements(teams[0].id, "lotus", "attack")).placements[0];
    expect(first.roundRefs.length).toBeGreaterThan(0);
    const interp = await api.loadInterpret("lotus", teams[0].id);
    expect(interp.map).toBe("lotus");
    const wins = await api.loadWindows(teams[0].id, "lotus");
    expect(wins.length).toBeGreaterThanOrEqual(2);
    const radar = await api.loadRadar(teams[0].id, "lotus", "attack", wins[wins.length - 2].id, wins[wins.length - 1].id);
    expect(radar.items.length).toBeGreaterThan(0);
    const { games } = await api.loadGames({ map: "lotus", team: teams[0].id, limit: 40 });
    expect(games.length).toBeGreaterThan(0);
    const detail = await api.loadGameDetail(games[0].gameId);
    expect(detail.detail?.players.length).toBeGreaterThan(0);
    // every round link on a placement opens a scoreboard that exists
    for (const r of first.roundRefs) expect((await api.loadGameDetail(r.gameId!)).detail).not.toBeNull();
    // replay: clear, structured, not synthetic, not an error
    const rep = await api.loadReplay(games[0].seriesId, games[0].gameId, 1);
    expect(rep.replay).toBeNull();
    expect(rep.synthetic).toBe(false);
    expect(rep.unavailableCode).toBe("replay_not_in_snapshot");
    expect(rep.unavailableMessage).toMatch(/not part of the judges' snapshot/);
    // outside the snapshot: the judge build shows an explicit error, never invented data
    await expect(api.loadPlacements("gc-zulu-not-selected", "lotus", "attack")).rejects.toMatchObject({ failure: "missing" });
    await expect(api.loadGameDetail("no-such-game")).rejects.toMatchObject({ failure: "missing" });
  });
});
