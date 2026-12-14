// Helpers for the judges' snapshot Worker (see worker.js). Kept apart because a Worker module may export
// only handlers; tests import these directly.
//
// What lives here: the password check, the mapping from an API request to a snapshot entry key, and the
// verified chunk reads from private Workers KV. Query handling mirrors the FastAPI app (same parameters, defaults and 422s). Anything outside
// the snapshot is 404 {"detail":{"code":"not_in_snapshot"}}; /api/replay/* is always 404 "replay_not_in_snapshot",
// the shape the web app already shows as an unavailable replay.
//
// Keep `esc` and `entryKey` in step with `esc` and `entry_key` in src/preread/service/snapshot.py.

import { ACTIVE_KEY, ID_PATTERN, KV_LAYOUT_VERSION, chunkKey, indexKey, manifestKey } from "./kv-layout.js";

const enc = new TextEncoder();
const SAFE = /^[A-Za-z0-9._-]$/;
const SIDE = /^(attack|defense)$/;
const GAMES_DEFAULT_LIMIT = 50;

export const REPLAY_MESSAGE =
  "2D replays are not part of the judges' snapshot. Scoreboards and round results are shown; replay frames are " +
  "only available in the local build.";

export function esc(value) {
  let out = "";
  for (const ch of String(value)) {
    if (SAFE.test(ch)) out += ch;
    else for (const b of enc.encode(ch)) out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}

/** pairs: [[name, value|undefined], ...] in the endpoint's fixed parameter order. */
export function entryKey(endpoint, pairs = []) {
  const parts = pairs.filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${esc(v)}`);
  return `${endpoint}/${parts.length ? parts.join("&") : "all"}`;
}

// ---------------------------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------------------------

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export async function credsOk(header, env) {
  if (!header || !header.startsWith("Basic ")) return false;
  let given;
  try {
    given = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0)));
  } catch (_) {
    return false;
  }
  const want = `${env.JUDGE_USER || "judge"}:${env.JUDGE_PASS}`;
  const [a, b] = await Promise.all([sha256(given), sha256(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// ---------------------------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------------------------

export const BASE_HEADERS = {
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

function json(body, status = 200, extra = {}) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, "content-type": "application/json", "cache-control": "private, max-age=300", ...extra },
  });
}

function problem(status, detail) {
  return json({ detail }, status, { "cache-control": "no-store" });
}

const miss = (what) =>
  problem(404, { code: "not_in_snapshot", message: `${what} is not part of this judges' snapshot.` });

function invalid(loc, type, msg) {
  return problem(422, [{ type, loc: ["query", loc], msg }]);
}

function required(params, ...names) {
  for (const n of names) {
    if (last(params, n) === undefined) return invalid(n, "missing", "Field required");
  }
  return null;
}

/** FastAPI keeps the last value when a parameter repeats. */
function last(params, name) {
  const all = params.getAll(name);
  return all.length ? all[all.length - 1] : undefined;
}

function sideOf(params) {
  const side = last(params, "side") ?? "attack";
  return SIDE.test(side) ? { side } : { error: invalid("side", "string_pattern_mismatch", "String should match pattern '^(attack|defense)$'") };
}

// ---------------------------------------------------------------------------------------------
// Snapshot access (private Workers KV, layout in kv-layout.js)
// ---------------------------------------------------------------------------------------------

const ACTIVE_TTL_MS = 30_000;   // how long this isolate trusts the `active` pointer before asking KV again
const MAX_CHUNKS_CACHED = 16;   // 16 x 256 KiB = 4 MiB per isolate
const EDGE_TTL_ACTIVE = 60;     // KV cacheTtl (seconds, minimum 60)
const EDGE_TTL_IMMUTABLE = 3600;

/** The snapshot is missing, half uploaded, or fails its integrity check. The API answers 503 and nothing is guessed. */
export class SnapshotUnavailable extends Error {}

const unavailable = (why) => new SnapshotUnavailable(why);
const HEX64 = /^[0-9a-f]{64}$/;

async function sha256Hex(bytes) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function kvBytes(env, key, ttl) {
  const buf = await env.SNAPSHOT.get(key, { type: "arrayBuffer", cacheTtl: ttl });
  if (buf === null || buf === undefined) throw unavailable(`missing ${key}`);
  return new Uint8Array(buf);
}

function parseJson(bytes, what) {
  try {
    return JSON.parse(dec.decode(bytes));
  } catch (_) {
    throw unavailable(`${what} is not valid JSON`);
  }
}

const dec = new TextDecoder();
let state = { checkedAt: 0, snap: null, chunks: new Map(), loading: null };

export function resetIndexCache() {
  state = { checkedAt: 0, snap: null, chunks: new Map(), loading: null };
}

async function loadVersion(env, id) {
  const manifest = parseJson(await kvBytes(env, manifestKey(id), EDGE_TTL_IMMUTABLE), "manifest");
  const nChunks = Math.ceil(manifest.packBytes / manifest.chunkSize);
  const okManifest =
    manifest.version === KV_LAYOUT_VERSION && manifest.id === id &&
    Number.isSafeInteger(manifest.packBytes) && manifest.packBytes > 0 &&
    Number.isSafeInteger(manifest.chunkSize) && manifest.chunkSize >= 4096 && manifest.chunkSize <= 8 * 1024 * 1024 &&
    HEX64.test(manifest.indexSha256 ?? "") && HEX64.test(manifest.packSha256 ?? "") &&
    Array.isArray(manifest.chunks) && manifest.chunks.length === nChunks && manifest.chunks.every((h) => HEX64.test(h));
  if (!okManifest) throw unavailable("manifest is malformed");
  const indexBytes = await kvBytes(env, indexKey(id), EDGE_TTL_IMMUTABLE);
  if ((await sha256Hex(indexBytes)) !== manifest.indexSha256 || manifest.indexSha256.slice(0, 16) !== id) throw unavailable("index hash mismatch");
  const index = parseJson(indexBytes, "index");
  if (index.version !== 1 || index.packSha256 !== manifest.packSha256 || index.packBytes !== manifest.packBytes ||
      typeof index.entries !== "object" || index.entries === null) throw unavailable("index does not match its manifest");
  return { id, chunkSize: manifest.chunkSize, packBytes: manifest.packBytes, chunkHashes: manifest.chunks, entries: index.entries };
}

async function loadSnapshot(env) {
  if (!env.SNAPSHOT || typeof env.SNAPSHOT.get !== "function") throw unavailable("no KV binding");
  const now = Date.now();
  if (state.snap && now - state.checkedAt < ACTIVE_TTL_MS) return state.snap;
  if (!state.loading) {
    state.loading = (async () => {
      const active = parseJson(await kvBytes(env, ACTIVE_KEY, EDGE_TTL_ACTIVE), "active pointer");
      if (active.version !== KV_LAYOUT_VERSION || !ID_PATTERN.test(active.id ?? "")) throw unavailable("active pointer is malformed");
      if (!state.snap || state.snap.id !== active.id) {
        const snap = await loadVersion(env, active.id);
        state.snap = snap;
        state.chunks = new Map();
      }
      state.checkedAt = Date.now();
      return state.snap;
    })().finally(() => { state.loading = null; });
  }
  return state.loading;
}

async function loadChunk(env, snap, n) {
  const cached = state.chunks.get(`${snap.id}/${n}`);
  if (cached) return cached;
  const bytes = await kvBytes(env, chunkKey(snap.id, n), EDGE_TTL_IMMUTABLE);
  const want = Math.min(snap.chunkSize, snap.packBytes - n * snap.chunkSize);
  if (bytes.length !== want || (await sha256Hex(bytes)) !== snap.chunkHashes[n]) throw unavailable(`chunk ${n} failed its integrity check`);
  if (state.snap?.id === snap.id) {
    if (state.chunks.size >= MAX_CHUNKS_CACHED) state.chunks.delete(state.chunks.keys().next().value);
    state.chunks.set(`${snap.id}/${n}`, bytes);
  }
  return bytes;
}

/** The text of one snapshot entry, or null when the key is not in the snapshot. Throws SnapshotUnavailable on damage. */
async function readEntry(env, snap, key) {
  if (!Object.hasOwn(snap.entries, key)) return null;
  const range = snap.entries[key];
  const [offset, length] = Array.isArray(range) ? range : [];
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length <= 0 || offset + length > snap.packBytes) {
    throw unavailable(`entry range is invalid`);
  }
  const first = Math.floor(offset / snap.chunkSize);
  const lastChunk = Math.floor((offset + length - 1) / snap.chunkSize);
  const parts = await Promise.all(Array.from({ length: lastChunk - first + 1 }, (_, i) => loadChunk(env, snap, first + i)));
  if (parts.length === 1) return dec.decode(parts[0].subarray(offset - first * snap.chunkSize, offset - first * snap.chunkSize + length));
  const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { joined.set(p, at); at += p.length; }
  const start = offset - first * snap.chunkSize;
  return dec.decode(joined.subarray(start, start + length));
}

// ---------------------------------------------------------------------------------------------
// API routing
// ---------------------------------------------------------------------------------------------

/** Turn an API request into a snapshot entry key, or a ready response (health, validation errors, replays). */
export function route(pathname, params) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/api/health") return { response: json({ ok: true }, 200, { "cache-control": "no-store" }) };
  if (path === "/api/snapshot") return { key: "snapshot" };
  if (path === "/api/leagues") return { key: "leagues" };
  if (path === "/api/maps") return { key: "maps" };
  if (path === "/api/mirror") return { key: "mirror" };
  if (path.startsWith("/api/replay/") || path === "/api/replay") {
    return { response: problem(404, { code: "replay_not_in_snapshot", message: REPLAY_MESSAGE }) };
  }
  if (path === "/api/teams") {
    let league = last(params, "league");
    if (league === "") league = undefined; // FastAPI treats an empty league as no filter
    const year = league === undefined ? undefined : last(params, "year");
    if (year === "") return { response: json([]) }; // no event year is the empty string
    return { key: entryKey("teams", [["map", last(params, "map")], ["league", league], ["year", year]]) };
  }
  if (path === "/api/scout") {
    const bad = required(params, "team", "map");
    if (bad) return { response: bad };
    const s = sideOf(params);
    if (s.error) return { response: s.error };
    return { key: entryKey("scout", [["team", last(params, "team")], ["map", last(params, "map")], ["side", s.side]]) };
  }
  if (path === "/api/patterns") {
    const bad = required(params, "map");
    if (bad) return { response: bad };
    const s = sideOf(params);
    if (s.error) return { response: s.error };
    // The snapshot has one team at most and no event or game choices.
    if (params.getAll("team").filter(Boolean).length > 1 || params.getAll("event").some(Boolean) || params.getAll("game_id").some(Boolean)) {
      return { response: miss("This combination of filters") };
    }
    const team = last(params, "team");
    return { key: entryKey("patterns", [["map", last(params, "map")], ["side", s.side], ["team", team === "" ? undefined : team]]) };
  }
  if (path === "/api/interpret") {
    const bad = required(params, "map");
    if (bad) return { response: bad };
    return { key: entryKey("interpret", [["map", last(params, "map")], ["team", last(params, "team")]]) };
  }
  if (path === "/api/windows") {
    const bad = required(params, "team");
    if (bad) return { response: bad };
    return { key: entryKey("windows", [["team", last(params, "team")], ["map", last(params, "map")]]) };
  }
  if (path === "/api/radar") {
    const bad = required(params, "team", "map", "ref", "cur");
    if (bad) return { response: bad };
    const s = sideOf(params);
    if (s.error) return { response: s.error };
    return {
      key: entryKey("radar", [
        ["team", last(params, "team")], ["map", last(params, "map")], ["side", s.side],
        ["ref", last(params, "ref")], ["cur", last(params, "cur")],
      ]),
    };
  }
  if (path === "/api/games") {
    let limit = GAMES_DEFAULT_LIMIT;
    const raw = last(params, "limit");
    if (raw !== undefined) {
      if (!/^\s*[+-]?\d+\s*$/.test(raw)) return { response: invalid("limit", "int_parsing", "Input should be a valid integer, unable to parse string as an integer") };
      limit = parseInt(raw, 10);
      if (limit < 1) return { response: invalid("limit", "greater_than_equal", "Input should be greater than or equal to 1") };
      if (limit > 200) return { response: invalid("limit", "less_than_equal", "Input should be less than or equal to 200") };
    }
    return { key: entryKey("games", [["map", last(params, "map")], ["team", last(params, "team")]]), limit };
  }
  if (path.startsWith("/api/games/")) {
    let id;
    try {
      id = decodeURIComponent(path.slice("/api/games/".length));
    } catch (_) {
      return { response: problem(404, "Not Found") };
    }
    if (!id || id.includes("/")) return { response: problem(404, "Not Found") };
    return { key: `game/${esc(id)}`, game: id };
  }
  return { response: problem(404, "Not Found") };
}

export async function handleApi(url, env) {
  const r = route(url.pathname, url.searchParams);
  if (r.response) return r.response;
  let text;
  try {
    text = await readEntry(env, await loadSnapshot(env), r.key);
  } catch (err) {
    // Fail closed: a missing, half-uploaded or damaged snapshot is a 503, never partial or invented data.
    if (!(err instanceof SnapshotUnavailable)) console.error("snapshot read failed:", err?.name);
    return problem(503, { code: "snapshot_unavailable", message: "The judges' snapshot is not available right now. Try again in a minute." });
  }
  if (text === null) return miss(r.game ? `Game ${r.game}` : "This view");
  if (r.limit !== undefined) {
    const rows = JSON.parse(text);
    return json(rows.slice(0, r.limit));
  }
  return json(text);
}
