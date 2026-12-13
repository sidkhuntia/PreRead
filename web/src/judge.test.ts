import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isSnapshotError, loadGameDetail, loadGames, loadInterpret, loadLeagues, loadMaps, loadMirror, loadPlacements,
  loadRadar, loadReplay, loadTeams, loadWindows, SnapshotError,
} from "./api";

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

async function failure(p: Promise<unknown>): Promise<SnapshotError> {
  try {
    await p;
  } catch (e) {
    expect(isSnapshotError(e)).toBe(true);
    return e as SnapshotError;
  }
  throw new Error("expected a SnapshotError, got a value");
}

describe("judge build (VITE_JUDGE=1) fails closed", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_JUDGE", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("throws a clear error for every loader when the server is unreachable, never returning synthetic data", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const calls: Promise<unknown>[] = [
      loadMaps(), loadLeagues(), loadTeams("lotus"), loadMirror(), loadInterpret("lotus"), loadWindows("t", "lotus"),
      loadRadar("t", "lotus", "attack", "a", "b"), loadPlacements("t", "lotus", "attack"), loadGames({ map: "lotus" }),
      loadGameDetail("1234"), loadReplay("9", "1234", 1),
    ];
    for (const c of calls) {
      const e = await failure(c);
      expect(e.failure).toBe("network");
      expect(e.message).toContain("could not be reached");
    }
  });

  it("names a missing snapshot (404) and includes the request", async () => {
    vi.stubGlobal("fetch", () => json({ detail: "Not Found" }, 404));
    const e = await failure(loadPlacements("t9", "haven", "defense"));
    expect(e.failure).toBe("missing");
    expect(e.status).toBe(404);
    expect(e.url).toBe("/api/scout?team=t9&map=haven&side=defense");
    expect(e.message).toContain("no snapshot was exported");
    expect(e.message).toContain("Nothing is generated or substituted");
  });

  it("treats an HTML 200 (a static host's index fallback) as missing, not as data", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("<!doctype html><title>app</title>", { status: 200, headers: { "Content-Type": "text/html" } })));
    const e = await failure(loadInterpret("lotus", "t1"));
    expect(e.failure).toBe("invalid");
  });

  it("separates auth and server failures", async () => {
    vi.stubGlobal("fetch", () => json({}, 401));
    expect((await failure(loadMaps())).failure).toBe("auth");
    vi.stubGlobal("fetch", () => json({}, 503));
    expect((await failure(loadMaps())).failure).toBe("server");
  });

  it("refuses a payload that is marked synthetic", async () => {
    vi.stubGlobal("fetch", () => json({ synthetic: true, map: "lotus", status: "ok", rounds: 1 }));
    expect((await failure(loadInterpret("lotus"))).failure).toBe("synthetic");
  });

  it("rejects a malformed scout payload", async () => {
    vi.stubGlobal("fetch", () => json({ placements: "nope" }));
    expect((await failure(loadPlacements("t", "lotus", "attack"))).failure).toBe("invalid");
  });

  it("returns real data untouched and not flagged synthetic", async () => {
    vi.stubGlobal("fetch", () => json({ placements: [] }));
    expect(await loadPlacements("t", "lotus", "attack")).toEqual({ placements: [], synthetic: false });
    vi.stubGlobal("fetch", () => json([]));
    expect(await loadGames()).toEqual({ games: [], synthetic: false });
  });

  it("replay: never serves the synthetic replay, not for demo ids, not on server errors", async () => {
    vi.stubGlobal("fetch", () => json({ frames: [], players: [] }));
    expect((await failure(loadReplay("demo-series-1", "demo-lotus-1", 3))).failure).toBe("demo-id");
    expect((await failure(loadGameDetail("demo-lotus-1"))).failure).toBe("demo-id");
    vi.stubGlobal("fetch", () => json({}, 500));
    expect((await failure(loadReplay("9", "1234", 1))).failure).toBe("server");
    vi.stubGlobal("fetch", () => json({ ok: 1 }));
    expect((await failure(loadReplay("9", "1234", 1))).failure).toBe("invalid");
    vi.stubGlobal("fetch", () => json({ synthetic: true, frames: [], players: [] }));
    expect((await failure(loadReplay("9", "1234", 1))).failure).toBe("synthetic");
  });

  it("replay: a structured 404 stays a plain unavailable message with no replay", async () => {
    vi.stubGlobal("fetch", () => json({ detail: { code: "feed_missing", message: "No feed for this round" } }, 404));
    const r = await loadReplay("9", "1234", 2);
    expect(r).toMatchObject({ replay: null, synthetic: false, unavailableCode: "feed_missing", unavailableMessage: "No feed for this round" });
  });

  it("replay: a real replay body passes through", async () => {
    const body = { seriesId: "9", gameId: "1234", frames: [], players: [], events: [] };
    vi.stubGlobal("fetch", () => json(body));
    const r = await loadReplay("9", "1234", 2);
    expect(r.synthetic).toBe(false);
    expect(r.replay).toMatchObject({ gameId: "1234" });
  });

  it("wins over VITE_DEMO so a mixed build cannot show invented numbers", async () => {
    vi.stubEnv("VITE_DEMO", "1");
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect((await failure(loadPlacements("t", "lotus", "attack"))).failure).toBe("network");
  });
});
