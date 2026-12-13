// Unit tests for the Worker with a hand-made snapshot. Run: node --test deploy/option-b/test/
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { entryKey, esc, resetIndexCache, route } from "../lib.js";
import { ACTIVE_KEY, chunkKey, indexKey, manifestKey } from "../kv-layout.js";
import worker from "../worker.js";
import { buildSnapshot, mockKv } from "./mock-kv.mjs";

const AUTH = "Basic " + Buffer.from("judge:s3cret-pass").toString("base64");
const games = Array.from({ length: 5 }, (_, i) => ({ gameId: `g${i}`, seriesId: "s", map: "lotus" }));

function makeEnv(overrides = {}) {
  const objects = buildSnapshot({
    leagues: [{ league: "Game Changers NA", years: ["2026"], teams: 2 }],
    maps: ["lotus"],
    mirror: [],
    snapshot: { version: 1, replays: false },
    "teams/map=lotus&league=Game%20Changers%20NA&year=2026": [{ id: "t1", name: "One", games: 3 }],
    "teams/map=lotus": [{ id: "t1", name: "One", games: 3 }],
    "scout/team=t1&map=lotus&side=attack": { team: "t1", map: "lotus", side: "attack", placements: [] },
    "scout/team=t1&map=lotus&side=defense": { team: "t1", map: "lotus", side: "defense", placements: [] },
    "interpret/map=lotus": { map: "lotus", status: "too few rounds", rounds: 0 },
    "windows/team=t1&map=lotus": [{ id: "Split 1 2026", games: 3, first: "2026-02-01" }],
    "radar/team=t1&map=lotus&side=attack&ref=Split%201%202026&cur=Split%202%202026": { items: [], tooThin: true },
    "games/map=lotus": games,
    "games/all": games,
    "game/g0": { summary: { gameId: "g0" }, players: [], rounds: [] },
    "game/caf%C3%A9": { summary: { gameId: "café" } },
    // big enough to span several 4 KiB test chunks
    "game/big": { summary: { gameId: "big" }, players: [], rounds: Array.from({ length: 400 }, (_, i) => ({ round: i, note: "x".repeat(40) })) },
  });
  const bucket = mockKv(objects);
  const assetCalls = [];
  return {
    bucket, objects, assetCalls,
    env: {
      JUDGE_PASS: "s3cret-pass", SNAPSHOT: bucket,
      ASSETS: { fetch: async (req) => { assetCalls.push(req.url); return new Response("<html>app</html>", { headers: { "content-type": "text/html" } }); } },
      ...overrides,
    },
  };
}

const get = (env, path, headers = { Authorization: AUTH }, method = "GET") =>
  worker.fetch(new Request(`https://judge.example${path}`, { method, headers }), env);

describe("password gate", () => {
  beforeEach(resetIndexCache);

  it("rejects every path without credentials and never touches KV or assets", async () => {
    const { env, bucket, assetCalls } = makeEnv();
    for (const path of ["/", "/index.html", "/assets/app.js", "/api/health", "/api/leagues", "/api/replay/s/g/1", "/api/games/g0"]) {
      const res = await get(env, path, {});
      assert.equal(res.status, 401, path);
      assert.match(res.headers.get("www-authenticate"), /^Basic /);
    }
    assert.equal(bucket.calls.length, 0);
    assert.equal(assetCalls.length, 0);
  });

  it("rejects wrong user, wrong password and malformed headers", async () => {
    const { env } = makeEnv();
    for (const h of [
      "Basic " + Buffer.from("judge:wrong").toString("base64"),
      "Basic " + Buffer.from("other:s3cret-pass").toString("base64"),
      "Basic " + Buffer.from("s3cret-pass").toString("base64"),
      "Basic !!!not-base64!!!", "Bearer s3cret-pass", "",
    ]) {
      assert.equal((await get(env, "/api/maps", { Authorization: h })).status, 401, h);
    }
  });

  it("fails closed with 503 when JUDGE_PASS is not configured, even for a matching empty password", async () => {
    const { env, bucket } = makeEnv({ JUDGE_PASS: undefined });
    for (const headers of [{ Authorization: AUTH }, { Authorization: "Basic " + Buffer.from("judge:").toString("base64") }, {}]) {
      assert.equal((await get(env, "/api/maps", headers)).status, 503);
    }
    assert.equal(bucket.calls.length, 0);
  });

  it("honours JUDGE_USER and serves the web app only after authentication", async () => {
    const { env, assetCalls } = makeEnv({ JUDGE_USER: "ml-judge" });
    assert.equal((await get(env, "/api/maps")).status, 401);
    const ok = await get(env, "/", { Authorization: "Basic " + Buffer.from("ml-judge:s3cret-pass").toString("base64") });
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "<html>app</html>");
    assert.equal(ok.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.match(ok.headers.get("cache-control"), /private/);
    assert.equal(assetCalls.length, 1);
  });

  it("allows only GET and HEAD", async () => {
    const { env } = makeEnv();
    for (const m of ["POST", "PUT", "DELETE", "PATCH"]) assert.equal((await get(env, "/api/maps", { Authorization: AUTH }, m)).status, 405);
  });
});

describe("api", () => {
  beforeEach(resetIndexCache);

  it("answers the endpoints the web app calls", async () => {
    const { env } = makeEnv();
    const ok = async (path) => { const r = await get(env, path); assert.equal(r.status, 200, path); return r.json(); };
    assert.deepEqual(await ok("/api/health"), { ok: true });
    assert.equal((await ok("/api/leagues"))[0].league, "Game Changers NA");
    assert.deepEqual(await ok("/api/maps"), ["lotus"]);
    assert.equal((await ok("/api/teams?map=lotus&league=Game+Changers+NA&year=2026"))[0].id, "t1");
    assert.equal((await ok("/api/teams?map=lotus&league=Game%20Changers%20NA&year=2026")).length, 1);
    assert.equal((await ok("/api/scout?team=t1&map=lotus&side=defense")).side, "defense");
    assert.equal((await ok("/api/scout?team=t1&map=lotus")).side, "attack", "side defaults to attack");
    assert.equal((await ok("/api/interpret?map=lotus")).status, "too few rounds");
    assert.equal((await ok("/api/windows?team=t1&map=lotus"))[0].games, 3);
    assert.equal((await ok("/api/radar?team=t1&map=lotus&side=attack&ref=Split+1+2026&cur=Split+2+2026")).tooThin, true);
    assert.equal((await ok("/api/games/g0")).summary.gameId, "g0");
    assert.equal((await ok("/api/games/caf%C3%A9")).summary.gameId, "café");
    assert.equal((await get(env, "/api/games/a%2Fb")).status, 404, "a slash in the id never matches, as in FastAPI");
  });

  it("ignores year without league and an empty league, like the API", async () => {
    const { env } = makeEnv();
    const a = await (await get(env, "/api/teams?map=lotus&year=2026")).json();
    const b = await (await get(env, "/api/teams?map=lotus&league=&year=2026")).json();
    assert.deepEqual(a, b);
    assert.equal(a[0].id, "t1");
    assert.deepEqual(await (await get(env, "/api/teams?map=lotus&league=Game+Changers+NA&year=")).json(), []);
  });

  it("slices the games list to limit and validates it like FastAPI", async () => {
    const { env } = makeEnv();
    assert.equal((await (await get(env, "/api/games?map=lotus&limit=2")).json()).length, 2);
    assert.equal((await (await get(env, "/api/games?map=lotus")).json()).length, 5);
    assert.equal((await (await get(env, "/api/games?limit=40")).json()).length, 5);
    for (const bad of ["0", "201", "abc", "1.5"]) {
      const r = await get(env, `/api/games?limit=${bad}`);
      assert.equal(r.status, 422, bad);
      assert.equal((await r.json()).detail[0].loc[1], "limit");
    }
  });

  it("returns 422 for missing required parameters and a bad side", async () => {
    const { env } = makeEnv();
    for (const [path, field] of [
      ["/api/scout?map=lotus", "team"], ["/api/scout?team=t1", "map"], ["/api/interpret", "map"],
      ["/api/windows", "team"], ["/api/radar?team=t1&map=lotus&ref=a", "cur"],
    ]) {
      const r = await get(env, path);
      assert.equal(r.status, 422, path);
      assert.equal((await r.json()).detail[0].loc[1], field);
    }
    assert.equal((await get(env, "/api/scout?team=t1&map=lotus&side=middle")).status, 422);
  });

  it("answers 404 not_in_snapshot, with a message, for anything outside the snapshot", async () => {
    const { env } = makeEnv();
    for (const path of ["/api/scout?team=zzz&map=lotus&side=attack", "/api/games/does-not-exist", "/api/teams?map=bind",
      "/api/radar?team=t1&map=lotus&side=attack&ref=a&cur=b"]) {
      const r = await get(env, path);
      assert.equal(r.status, 404, path);
      const body = await r.json();
      assert.equal(body.detail.code, "not_in_snapshot");
      assert.match(body.detail.message, /snapshot/);
    }
  });

  it("never serves replays: 404 replay_not_in_snapshot in the shape the web app already handles", async () => {
    const { env, bucket } = makeEnv();
    const r = await get(env, "/api/replay/s1/g1/3");
    assert.equal(r.status, 404);
    const body = await r.json();
    assert.equal(body.detail.code, "replay_not_in_snapshot");
    assert.match(body.detail.message, /replay/i);
    assert.equal(bucket.calls.length, 0);
    assert.equal((await get(env, "/api/replay/s1/g1/not-a-number")).status, 404);
  });

  it("unknown endpoints are 404 and the snapshot-missing case is 503", async () => {
    const { env } = makeEnv();
    assert.equal((await get(env, "/api/mapshape?map=lotus")).status, 404);
    assert.equal((await get(env, "/api/nothing")).status, 404);
    resetIndexCache();
    const empty = { ...env, SNAPSHOT: mockKv(new Map()) };
    const r = await get(empty, "/api/maps");
    assert.equal(r.status, 503);
    assert.equal((await r.json()).detail.code, "snapshot_unavailable");
  });

  it("reads only the chunks an answer needs, never the whole pack", async () => {
    const { env, bucket, objects } = makeEnv();
    await get(env, "/api/maps");
    const chunkReads = bucket.calls.filter((c) => /\/c\d+$/.test(c.key));
    assert.ok(chunkReads.length >= 1 && chunkReads.length <= 2, `read ${chunkReads.length} chunks`);
    const total = [...objects.keys()].filter((k) => /\/c\d+$/.test(k)).length;
    assert.ok(total > 3, "the test snapshot should be several chunks");
  });

  it("reassembles an entry that spans several chunks and checks it byte for byte", async () => {
    const { env, bucket } = makeEnv();
    const body = await (await get(env, "/api/games/big")).json();
    assert.equal(body.rounds.length, 400);
    assert.equal(body.rounds[399].note, "x".repeat(40));
    assert.ok(bucket.calls.filter((c) => /\/c\d+$/.test(c.key)).length > 2, "should have read several chunks");
  });

  it("serves repeat requests from the isolate cache without asking KV again", async () => {
    const { env, bucket } = makeEnv();
    await get(env, "/api/games/big");
    const before = bucket.calls.length;
    await get(env, "/api/games/big");
    await get(env, "/api/maps");
    assert.equal(bucket.calls.length - before, 0, "second round of requests should not touch KV");
  });
});

describe("snapshot integrity (fails closed)", () => {
  beforeEach(resetIndexCache);
  const unavailable = async (env, path = "/api/games/big") => {
    const r = await get(env, path);
    assert.equal(r.status, 503, path);
    assert.equal((await r.json()).detail.code, "snapshot_unavailable");
    assert.equal(r.headers.get("cache-control"), "no-store");
  };

  it("503 when the active pointer is missing, malformed or points at a missing snapshot", async () => {
    let { env, objects } = makeEnv(); objects.delete(ACTIVE_KEY); await unavailable(env);
    resetIndexCache(); ({ env, objects } = makeEnv()); objects.set(ACTIVE_KEY, new TextEncoder().encode("not json")); await unavailable(env);
    resetIndexCache(); ({ env, objects } = makeEnv()); objects.set(ACTIVE_KEY, new TextEncoder().encode('{"version":1,"id":"../../etc"}')); await unavailable(env);
    resetIndexCache(); ({ env, objects } = makeEnv()); objects.set(ACTIVE_KEY, new TextEncoder().encode('{"version":1,"id":"0123456789abcdef"}')); await unavailable(env);
  });

  it("503 when the manifest, the index or any chunk is missing", async () => {
    for (const pick of [(id) => manifestKey(id), (id) => indexKey(id), (id) => chunkKey(id, 1)]) {
      resetIndexCache();
      const { env, objects } = makeEnv();
      objects.delete(pick(objects.snapshotId));
      await unavailable(env, pick(objects.snapshotId).endsWith("c1") ? "/api/games/big" : "/api/maps");
    }
  });

  it("503 when a chunk or the index was altered (hash check) or truncated", async () => {
    let { env, objects } = makeEnv();
    const k = chunkKey(objects.snapshotId, 1);
    const bad = objects.get(k).slice(); bad[10] ^= 0xff; objects.set(k, bad);
    await unavailable(env);
    resetIndexCache(); ({ env, objects } = makeEnv());
    objects.set(k, objects.get(k).slice(0, 100));
    await unavailable(env);
    resetIndexCache(); ({ env, objects } = makeEnv());
    const ik = indexKey(objects.snapshotId); const idx = objects.get(ik).slice(); idx[idx.length - 3] ^= 0x01; objects.set(ik, idx);
    await unavailable(env, "/api/maps");
  });

  it("503 when the KV binding is absent, and the gate still answers 401 first", async () => {
    const { env } = makeEnv({ SNAPSHOT: undefined });
    await unavailable(env, "/api/maps");
    assert.equal((await get(env, "/api/maps", {})).status, 401);
  });

  it("a view outside the snapshot stays a 404, not a 503, when the snapshot is healthy", async () => {
    const { env } = makeEnv();
    assert.equal((await get(env, "/api/games/__proto__")).status, 404);
    assert.equal((await get(env, "/api/games/constructor")).status, 404);
  });

  it("keeps serving the complete old snapshot until the new one is activated, then switches cleanly", async () => {
    const { env, objects } = makeEnv();
    assert.equal((await get(env, "/api/maps")).status, 200);
    // A newer upload lands: its immutable keys appear first, `active` has not moved yet.
    const next = buildSnapshot({ maps: ["bind"], leagues: [], mirror: [], snapshot: {} });
    for (const [k, v] of next) objects.set(k, v);
    assert.deepEqual(await (await get(env, "/api/maps")).json(), ["lotus"]);
    // Activation: after this isolate's 30 s pointer window it moves to the new snapshot as a whole.
    objects.set(ACTIVE_KEY, next.get(ACTIVE_KEY));
    resetIndexCache();
    assert.deepEqual(await (await get(env, "/api/maps")).json(), ["bind"]);
  });
});

describe("keys", () => {
  it("escapes everything outside [A-Za-z0-9._-] per UTF-8 byte", () => {
    assert.equal(esc("Game Changers NA - Split 1"), "Game%20Changers%20NA%20-%20Split%201");
    assert.equal(esc("a/b&c=d%"), "a%2Fb%26c%3Dd%25");
    assert.equal(esc("café"), "caf%C3%A9");
    assert.equal(esc("日本"), "%E6%97%A5%E6%9C%AC");
    assert.equal(entryKey("games", []), "games/all");
    assert.equal(entryKey("teams", [["map", "lotus"], ["league", undefined], ["year", undefined]]), "teams/map=lotus");
  });

  it("route() returns a key without touching storage", () => {
    assert.equal(route("/api/scout", new URLSearchParams("team=a&map=b&side=defense")).key, "scout/team=a&map=b&side=defense");
    assert.equal(route("/api/scout/", new URLSearchParams("team=a&map=b")).key, "scout/team=a&map=b&side=attack");
  });
});

describe("module shape", () => {
  it("worker.js exports only the default handler (the Workers runtime rejects other exports)", async () => {
    const mod = await import("../worker.js");
    assert.deepEqual(Object.keys(mod), ["default"]);
  });
});
