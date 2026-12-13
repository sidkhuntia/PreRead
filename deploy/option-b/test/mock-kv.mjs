// Minimal in-memory stand-in for a Workers KV namespace binding: get(key, {type, cacheTtl}) -> null when absent.
import { createHash } from "node:crypto";
import { stage } from "../kv-pack.mjs";

export function mockKv(objects) {
  const calls = [];
  return {
    calls,
    objects,
    async get(key, opts = {}) {
      calls.push({ key, type: typeof opts === "string" ? opts : opts.type });
      const data = objects.get(key);
      if (!data) return null;
      const type = typeof opts === "string" ? opts : opts.type ?? "text";
      const copy = data.slice();
      if (type === "arrayBuffer") return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
      const text = new TextDecoder().decode(copy);
      return type === "json" ? JSON.parse(text) : text;
    },
  };
}

/**
 * Build the exporter's index.json and pack from {entryKey: jsonValue}, then lay them out in KV exactly as the uploader
 * does (kv-pack.mjs stage()). A small chunkSize makes entries span chunks in tests. Returns the Map of KV objects.
 */
export function buildSnapshot(entries, chunkSize = 4096) {
  const parts = [];
  const index = { version: 1, generatedAt: "2026-01-01T00:00:00Z", pack: "pack-test.bin", entries: {} };
  let offset = 0;
  for (const key of Object.keys(entries).sort()) {
    const bytes = new TextEncoder().encode(typeof entries[key] === "string" ? entries[key] : JSON.stringify(entries[key]));
    index.entries[key] = [offset, bytes.length];
    parts.push(bytes);
    offset += bytes.length;
  }
  const pack = Buffer.concat(parts);
  return kvFromExport(index, pack, chunkSize);
}

/** index may be the exporter's index.json bytes (used as is) or an object (packBytes and packSha256 are filled in). */
export function kvFromExport(index, pack, chunkSize) {
  let indexBytes;
  if (Buffer.isBuffer(index)) indexBytes = index;
  else indexBytes = Buffer.from(JSON.stringify({ ...index, packBytes: pack.length, packSha256: createHash("sha256").update(pack).digest("hex") }));
  const { id, files } = stage(indexBytes, pack, chunkSize);
  const objects = new Map(files.map((f) => [f.key, new Uint8Array(f.bytes)]));
  objects.snapshotId = id;
  return objects;
}
