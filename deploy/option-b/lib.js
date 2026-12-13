// Helpers for the judges' snapshot Worker (see worker.js). Kept apart because a Worker module may export
// only handlers; tests import these directly.
//
// What lives here: the password check, the mapping from an API request to a snapshot entry key, and the
// R2 range reads. Query handling mirrors the FastAPI app (same parameters, defaults and 422s). Anything outside
// the snapshot is 404 {"detail":{"code":"not_in_snapshot"}}; /api/replay/* is always 404 "replay_not_in_snapshot",
// the shape the web app already shows as an unavailable replay.
//
// Keep `esc` and `entryKey` in step with `esc` and `entry_key` in src/preread/service/snapshot.py.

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
// Snapshot access
// ---------------------------------------------------------------------------------------------

const INDEX_TTL_MS = 60_000;
let indexCache = { key: "", at: 0, value: null };

async function loadIndex(env) {
  const prefix = env.SNAPSHOT_PREFIX ?? "v1/";
  const key = `${prefix}index.json`;
  const now = Date.now();
  if (indexCache.value && indexCache.key === key && now - indexCache.at < INDEX_TTL_MS) return indexCache.value;
  const obj = await env.SNAPSHOT.get(key);
  if (!obj) return null;
  const index = await obj.json();
  if (index.version !== 1 || typeof index.pack !== "string" || typeof index.entries !== "object") return null;
  indexCache = { key, at: now, value: { ...index, packKey: `${prefix}${index.pack}` } };
  return indexCache.value;
}

export function resetIndexCache() {
  indexCache = { key: "", at: 0, value: null };
}

async function readEntry(env, index, key) {
  const range = index.entries[key];
  if (!range) return null;
  const [offset, length] = range;
  const obj = await env.SNAPSHOT.get(index.packKey, { range: { offset, length } });
  return obj ? obj.text() : null;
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
  const index = await loadIndex(env);
  if (!index) return problem(503, { code: "snapshot_unavailable", message: "The snapshot is not uploaded yet." });
  const text = await readEntry(env, index, r.key);
  if (text === null) return miss(r.game ? `Game ${r.game}` : "This view");
  if (r.limit !== undefined) {
    const rows = JSON.parse(text);
    return json(rows.slice(0, r.limit));
  }
  return json(text);
}
