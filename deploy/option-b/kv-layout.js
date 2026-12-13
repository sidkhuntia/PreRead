// How the judges' snapshot is laid out inside the private Workers KV namespace. Shared by the Worker
// (lib.js) and the uploader (kv-pack.mjs) so the two cannot drift apart.
//
// KV has no range reads, so the exporter's pack is cut into fixed-size chunks (lossless: concatenating the chunks
// gives back the exact pack bytes). Every key below is IMMUTABLE and named after the snapshot id, except `active`.
// KV is eventually consistent, so an update never overwrites a key: it writes a new id, checks every value,
// and only then moves the `active` pointer. A reader sees the old complete snapshot, the new complete snapshot,
// or an error, never a mix.
//
//   active                   {"version":1,"id":"<id>"}            written last, after verification
//   s/<id>/manifest          {"version":1,"id",...,"chunkSize","chunks":[sha256 hex per chunk],...}
//   s/<id>/index             the exporter's index.json (entry key -> [offset, length] in the pack)
//   s/<id>/c<n>              chunk n of the pack (binary)
//
// <id> is the first 16 hex characters of the SHA-256 of index.json, which itself carries the pack SHA-256.

export const KV_LAYOUT_VERSION = 1;
export const ACTIVE_KEY = "active";
export const CHUNK_SIZE = 256 * 1024;
export const ID_PATTERN = /^[0-9a-f]{16}$/;

export const manifestKey = (id) => `s/${id}/manifest`;
export const indexKey = (id) => `s/${id}/index`;
export const chunkKey = (id, n) => `s/${id}/c${n}`;
