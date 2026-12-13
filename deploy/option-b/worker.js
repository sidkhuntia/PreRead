// PreRead judges' snapshot (docs/DEPLOYMENT.md, Option B).
//
// One Cloudflare Worker that:
//   1. Gates EVERYTHING (the built web app and /api/*) behind HTTP Basic Auth. Secrets: JUDGE_PASS (required),
//      JUDGE_USER (optional, default "judge"). If JUDGE_PASS is not set the Worker serves nothing (503).
//   2. Answers /api/* from a private Workers KV namespace holding a precomputed snapshot: index.json plus one pack of
//      JSON documents cut into verified chunks (kv-layout.js, src/preread/service/snapshot.py). Nothing is
//      computed here, no raw data exists here. A missing or damaged snapshot answers 503, never partial data.
//   3. Serves the static web build (binding ASSETS, built with VITE_JUDGE=1) only after step 1.
//
// Query handling mirrors the FastAPI app so the web app needs no changes: same parameters, same defaults,
// same 422 for bad input. A request outside the snapshot gets 404 {"detail":{"code":"not_in_snapshot"}}.
// Replays are not part of the snapshot: /api/replay/* always answers 404 {"detail":{"code":"replay_not_in_snapshot"}},
// the same shape the local API uses when a replay is unavailable.
//
// Keep `esc` and `entryKey` in step with `esc` and `entry_key` in src/preread/service/snapshot.py.

import { BASE_HEADERS, credsOk, handleApi } from "./lib.js";

// ---------------------------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------------------------

export default {
  async fetch(request, env) {
    if (!env.JUDGE_PASS) {
      return new Response("This site is not configured.", { status: 503, headers: { ...BASE_HEADERS, "cache-control": "no-store" } });
    }
    if (!(await credsOk(request.headers.get("Authorization"), env))) {
      return new Response("Judges only.", {
        status: 401,
        headers: { ...BASE_HEADERS, "cache-control": "no-store", "WWW-Authenticate": 'Basic realm="PreRead judges", charset="UTF-8"' },
      });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed.", { status: 405, headers: { ...BASE_HEADERS, allow: "GET, HEAD" } });
    }
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return handleApi(url, env);
    if (!env.ASSETS) return new Response("Web build is not attached.", { status: 500, headers: BASE_HEADERS });
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(BASE_HEADERS)) out.headers.set(k, v);
    out.headers.set("cache-control", "private, no-cache");
    return out;
  },
};
