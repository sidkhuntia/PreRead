#!/usr/bin/env node
// Smoke test for a running judges' deployment (local `wrangler dev` or the live site).
//   JUDGE_PASS=... node deploy/option-b/smoke.mjs --base http://127.0.0.1:8787 --requests <export-dir>/requests.json
// Checks the password gate (page, built assets, API), every snapshot request, the replay behaviour and the web app shell. The password
// is read from the JUDGE_PASS environment variable (user from JUDGE_USER, default "judge"); it is never printed.
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const base = (args.base || "").replace(/\/$/, "");
if (!base || !args.requests || !process.env.JUDGE_PASS) {
  console.error("usage: JUDGE_PASS=... node smoke.mjs --base URL --requests requests.json [--sample N]");
  process.exit(2);
}
const auth = "Basic " + Buffer.from(`${process.env.JUDGE_USER || "judge"}:${process.env.JUDGE_PASS}`).toString("base64");
const requests = JSON.parse(readFileSync(args.requests, "utf8"));
const sample = args.sample ? Number(args.sample) : requests.length;
const step = Math.max(1, Math.floor(requests.length / sample));
let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.error("FAIL", msg); } };

const anon = await fetch(`${base}/`, { redirect: "manual" });
check(anon.status === 401, `anonymous GET / should be 401, got ${anon.status}`);
const anonApi = await fetch(`${base}/api/leagues`);
check(anonApi.status === 401, `anonymous /api/leagues should be 401, got ${anonApi.status}`);
const wrong = await fetch(`${base}/api/leagues`, { headers: { Authorization: "Basic " + Buffer.from("judge:wrong-password").toString("base64") } });
check(wrong.status === 401, `wrong password should be 401, got ${wrong.status}`);

const get = (path) => fetch(`${base}${path}`, { headers: { Authorization: auth } });
const page = await get("/");
check(page.status === 200 && /<div id="root"/.test(await page.text()), "web app shell should load after login");

// The built files the page references must be served after login and refused without it.
const html = await (await get("/")).text();
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
check(assets.length > 0, "index.html should reference built assets");
for (const a of assets) {
  check((await get(a)).status === 200, `asset ${a} should load after login`);
  check((await fetch(`${base}${a}`)).status === 401, `asset ${a} should be refused without login`);
}

// Compare the actual responses with the export, without logging match identifiers or bodies.
const dir = dirname(args.requests);
const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
const pack = readFileSync(join(dir, index.pack));
let n = 0;
let cursor = 0;
async function verify() {
  while (cursor < requests.length) {
    const i = cursor;
    cursor += step;
    const { path, entry } = requests[i];
    const [offset, length] = index.entries[entry];
    let expected = JSON.parse(pack.subarray(offset, offset + length));
    const url = new URL(path, base);
    if (url.pathname === "/api/games") expected = expected.slice(0, Number(url.searchParams.get("limit") ?? 50));
    let ok = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await get(path);
        const body = await res.json();
        ok = res.ok && isDeepStrictEqual(body, expected);
        if (ok || res.status < 500) break;
      } catch { /* Retry transport failures without logging the request. */ }
    }
    check(ok, "snapshot response " + (i + 1));
    n++;
  }
}
await Promise.all(Array.from({ length: 6 }, verify));
const replay = await get("/api/replay/any-series/any-game/1");
const rb = await replay.json().catch(() => ({}));
check(replay.status === 404 && rb.detail?.code === "replay_not_in_snapshot", `replay should be 404 replay_not_in_snapshot, got ${replay.status}`);
console.log(failures ? `${failures} check(s) failed` : `ok: gate, app shell, ${assets.length} assets, ${n} snapshot requests, replay 404`);
process.exit(failures ? 1 : 0);
